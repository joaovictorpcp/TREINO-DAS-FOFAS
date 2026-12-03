-- Stage 2A: compatibility-first workout ownership and row authorization.
-- Apply atomically via Supabase migration runner. No existing row is rewritten.
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='45s';

DO $preflight$
BEGIN
 IF (SELECT count(*) FROM public.profiles WHERE role='professor')<>1
 OR (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename='workouts')<>10
 OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.workouts'::regclass)
 OR EXISTS(SELECT 1 FROM public.workouts w LEFT JOIN public.profiles p ON p.id=w.user_id WHERE w.user_id<>w.student_id AND p.role IS DISTINCT FROM 'professor')
 THEN RAISE EXCEPTION 'Unexpected existing authorization model; abort migration'; END IF;
END;
$preflight$;

DROP POLICY "Users can view their own workouts" ON public.workouts;
DROP POLICY "Users can insert their own workouts" ON public.workouts;
DROP POLICY "Users can update their own workouts" ON public.workouts;
DROP POLICY "Users can delete their own workouts" ON public.workouts;
DROP POLICY "Professor gerencia treinos" ON public.workouts;
DROP POLICY "Aluno vê seus treinos" ON public.workouts;
DROP POLICY "Professor pode gerenciar todos os treinos" ON public.workouts;
DROP POLICY "Alunos gerenciam seus proprios treinos" ON public.workouts;
DROP POLICY "Students can update their own workouts" ON public.workouts;
DROP POLICY "Students can insert their own workouts" ON public.workouts;

CREATE POLICY "JV workout read own" ON public.workouts FOR SELECT TO authenticated
USING ((SELECT auth.uid())=user_id OR (SELECT auth.uid())=student_id);
CREATE POLICY "JV workout insert own or coach" ON public.workouts FOR INSERT TO authenticated
WITH CHECK ((SELECT auth.uid())=user_id AND
 (student_id=(SELECT auth.uid()) OR ((SELECT public.is_professor()) AND EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=student_id AND p.role='aluno'))));
CREATE POLICY "JV workout update own or recipient" ON public.workouts FOR UPDATE TO authenticated
USING ((SELECT auth.uid())=user_id OR (SELECT auth.uid())=student_id)
WITH CHECK ((SELECT auth.uid())=user_id OR (SELECT auth.uid())=student_id);
CREATE POLICY "JV workout delete author only" ON public.workouts FOR DELETE TO authenticated
USING ((SELECT auth.uid())=user_id);

-- Legacy clients submit unchanged student_id along with execution fields.
-- Use a trigger instead of revoking UPDATE on student_id, to keep those saves compatible.
CREATE FUNCTION public.jv_workout_immutable_identity()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $guard$
BEGIN
 IF current_user IN ('authenticated','anon') AND
  (NEW.id IS DISTINCT FROM OLD.id OR NEW.user_id IS DISTINCT FROM OLD.user_id OR
   NEW.student_id IS DISTINCT FROM OLD.student_id OR NEW.created_at IS DISTINCT FROM OLD.created_at)
 THEN RAISE EXCEPTION 'Identidade e autoria do treino nao podem ser alteradas' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END;
$guard$;
CREATE TRIGGER jv_workout_immutable_identity BEFORE UPDATE ON public.workouts
FOR EACH ROW EXECUTE FUNCTION public.jv_workout_immutable_identity();
REVOKE EXECUTE ON FUNCTION public.jv_workout_immutable_identity() FROM PUBLIC,anon,authenticated;
REVOKE ALL PRIVILEGES ON TABLE public.workouts FROM PUBLIC,anon;
REVOKE TRUNCATE,REFERENCES,TRIGGER ON TABLE public.workouts FROM authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public.workouts TO authenticated;

-- All test inserts/updates/deletes are on synthetic records only, within a subtransaction.
-- Expected custom exception rolls them all back; unexpected failure aborts the entire migration.
DO $test$
DECLARE
 coach uuid; a uuid; b uuid; wa uuid:=gen_random_uuid(); wb uuid:=gen_random_uuid(); selfw uuid:=gen_random_uuid(); n integer;
BEGIN
 SELECT id INTO STRICT coach FROM public.profiles WHERE role='professor';
 SELECT id INTO a FROM public.profiles WHERE role='aluno' ORDER BY id LIMIT 1;
 SELECT id INTO b FROM public.profiles WHERE role='aluno' AND id<>a ORDER BY id LIMIT 1;
 IF a IS NULL OR b IS NULL THEN RAISE EXCEPTION 'Need two student identities for isolated SQL policy tests'; END IF;
 IF has_any_column_privilege('anon','public.workouts','SELECT') OR has_any_column_privilege('anon','public.workouts','INSERT') OR has_any_column_privilege('anon','public.workouts','UPDATE') OR has_table_privilege('anon','public.workouts','DELETE') OR has_table_privilege('authenticated','public.workouts','TRUNCATE')
 THEN RAISE EXCEPTION 'Excessive effective privileges remain'; END IF;
 BEGIN
  PERFORM set_config('request.jwt.claim.sub',coach::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',coach,'role','authenticated')::text,true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  INSERT INTO public.workouts(id,user_id,student_id,date,status,activity_type) VALUES
   (wa,coach,a,now(),'planned','cycling'),(wb,coach,b,now(),'planned','running');
  IF (SELECT count(*) FROM public.workouts WHERE id IN(wa,wb))<>2 THEN RAISE EXCEPTION 'Coach prescription read failed'; END IF;
  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  IF (SELECT count(*) FROM public.workouts WHERE id IN(wa,wb))<>1 OR NOT EXISTS(SELECT 1 FROM public.workouts WHERE id=wa) THEN RAISE EXCEPTION 'Student isolation failed'; END IF;
  UPDATE public.workouts SET student_id=a,status='completed',duration_minutes=30,session_rpe=4,meta='{"test":true}'::jsonb WHERE id=wa;
  GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Legacy completion failed'; END IF;
  UPDATE public.workouts SET duration_minutes=20 WHERE id=wb;
  GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'Cross student update allowed'; END IF;
  BEGIN
   UPDATE public.workouts SET user_id=a WHERE id=wa;
   RAISE EXCEPTION 'Author mutation was allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
   UPDATE public.workouts SET student_id=b WHERE id=wa;
   RAISE EXCEPTION 'Recipient mutation was allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  DELETE FROM public.workouts WHERE id=wa;
  GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'Assigned workout deletion was allowed'; END IF;
  BEGIN
   INSERT INTO public.workouts(user_id,student_id,date) VALUES (coach,a,now());
   RAISE EXCEPTION 'Author spoof was allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
   INSERT INTO public.workouts(user_id,student_id,date) VALUES (a,b,now());
   RAISE EXCEPTION 'Cross student insert allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  INSERT INTO public.workouts(id,user_id,student_id,date,status) VALUES (selfw,a,a,now(),'completed');
  IF NOT EXISTS(SELECT 1 FROM public.workouts WHERE id=selfw) THEN RAISE EXCEPTION 'Own workout insert failed'; END IF;
  DELETE FROM public.workouts WHERE id=selfw;
  GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Own workout delete failed'; END IF;
  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claim.sub',coach::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',coach,'role','authenticated')::text,true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  UPDATE public.workouts SET duration_minutes=45 WHERE id=wb;
  GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Coach edit failed'; END IF;
  DELETE FROM public.workouts WHERE id=wb;
  GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Coach delete failed'; END IF;
  EXECUTE 'RESET ROLE';
  RAISE EXCEPTION 'Revert synthetic fixtures' USING ERRCODE='JV001';
 EXCEPTION WHEN SQLSTATE 'JV001' THEN NULL;
 END;
 IF EXISTS(SELECT 1 FROM public.workouts WHERE id IN(wa,wb,selfw)) THEN RAISE EXCEPTION 'Synthetic test rows persisted'; END IF;
END;
$test$;

-- Stage 2B will preserve original prescriptions separately from execution data.
-- Current JSON and legacy execution fields remain writable for the recipient.
