-- Stage 2B: server-maintained prescription snapshot; compatible with legacy execution writes.
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='60s';
ALTER TABLE public.workouts ADD COLUMN prescription_snapshot jsonb;
CREATE FUNCTION public.jv_capture_prescription(w public.workouts)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $body$
 SELECT jsonb_build_object('duration',w.duration_minutes,'distance',w.distance_km,
 'distanceUnit',case when w.activity_type='swimming' then 'm' else 'km' end,
 'effort',w.session_rpe,'drills',coalesce(w.drills_description,''),
 'mainSet',coalesce(w.main_set_description,''),'subtitle',coalesce(w.meta->>'subtitle',''),
 'pace',coalesce(w.average_pace,''),'heartRate',w.average_heart_rate)
 || case when jsonb_typeof(w.meta->'prescription')='object' then w.meta->'prescription' else '{}'::jsonb end
 || jsonb_build_object('scheduledDate',w.date,'activityType',w.activity_type,
 'category',w.category,'exercises',coalesce(w.exercises,'[]'::jsonb),
 'source',case when jsonb_typeof(w.meta->'prescription')='object' then 'structured' else 'legacy_planned' end,
 'capturedAt',statement_timestamp());
$body$;
-- Only existing planned records contain verifiable planned fields.
UPDATE public.workouts w SET prescription_snapshot=public.jv_capture_prescription(w)
WHERE status='planned';
CREATE FUNCTION public.jv_guard_prescription_snapshot()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $body$
BEGIN
 IF TG_OP='INSERT' THEN
   NEW.prescription_snapshot:=case when NEW.status='planned' then public.jv_capture_prescription(NEW) else null end;
   RETURN NEW;
 END IF;
 -- Preserve snapshot after completion, including coach edits to actual results.
 NEW.prescription_snapshot:=OLD.prescription_snapshot;
 IF OLD.status='planned' AND NEW.status='planned' AND
    ((SELECT auth.uid())=OLD.user_id OR current_user NOT IN ('authenticated','anon')) THEN
   NEW.prescription_snapshot:=public.jv_capture_prescription(NEW);
 ELSIF OLD.status='planned' AND OLD.prescription_snapshot IS NULL THEN
   NEW.prescription_snapshot:=public.jv_capture_prescription(OLD);
 END IF;
 -- Recipient may report execution, not replace coach's prescription metadata.
 -- V1 sends only mesocycle/week; keep original program fields.
 IF current_user IN ('authenticated','anon') AND (SELECT auth.uid())=OLD.student_id AND OLD.student_id<>OLD.user_id THEN
   NEW.meta:=(case when jsonb_typeof(OLD.meta)='object' then OLD.meta else '{}'::jsonb end)
     || (case when jsonb_typeof(NEW.meta->'powerMetrics')='object' then jsonb_build_object('powerMetrics',NEW.meta->'powerMetrics') else '{}'::jsonb end)
     || (case when jsonb_typeof(NEW.meta->'activityImport')='object' then jsonb_build_object('activityImport',NEW.meta->'activityImport') else '{}'::jsonb end);
   NEW.activity_type:=OLD.activity_type;
   NEW.drills_description:=OLD.drills_description;
   NEW.main_set_description:=OLD.main_set_description;
 END IF;
 RETURN NEW;
END;
$body$;
CREATE TRIGGER jv_guard_prescription_snapshot BEFORE INSERT OR UPDATE ON public.workouts
FOR EACH ROW EXECUTE FUNCTION public.jv_guard_prescription_snapshot();
REVOKE EXECUTE ON FUNCTION public.jv_guard_prescription_snapshot() FROM PUBLIC,anon,authenticated;
-- The invoker trigger needs the helper; it accepts only caller-supplied row values and reads no tables.
REVOKE EXECUTE ON FUNCTION public.jv_capture_prescription(public.workouts) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.jv_capture_prescription(public.workouts) TO authenticated,service_role;

DO $test$
DECLARE coach uuid; a uuid; wid uuid:=gen_random_uuid(); actual uuid:=gen_random_uuid(); saved jsonb; n integer;
BEGIN
 IF EXISTS(SELECT 1 FROM public.workouts WHERE status='planned' AND prescription_snapshot IS NULL)
 OR EXISTS(SELECT 1 FROM public.workouts WHERE status='completed' AND prescription_snapshot IS NOT NULL)
 THEN RAISE EXCEPTION 'Unexpected backfill'; END IF;
 SELECT id INTO STRICT coach FROM public.profiles WHERE role='professor';
 SELECT id INTO a FROM public.profiles WHERE role='aluno' ORDER BY id LIMIT 1;
 IF a IS NULL THEN RAISE EXCEPTION 'Missing test identity'; END IF;
 BEGIN
  PERFORM set_config('request.jwt.claim.sub',coach::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',coach,'role','authenticated')::text,true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  INSERT INTO public.workouts(id,user_id,student_id,date,status,activity_type,duration_minutes,session_rpe,meta)
  VALUES(wid,coach,a,now(),'planned','cycling',45,3,'{"programId":"test","prescription":{"duration":45,"effort":3}}');
  IF (SELECT prescription_snapshot->>'duration' FROM public.workouts WHERE id=wid) IS DISTINCT FROM '45' THEN RAISE EXCEPTION 'Capture failed'; END IF;
  UPDATE public.workouts SET duration_minutes=50,meta='{"programId":"test","prescription":{"duration":50,"effort":3}}' WHERE id=wid;
  SELECT prescription_snapshot INTO saved FROM public.workouts WHERE id=wid;
  IF saved->>'duration' IS DISTINCT FROM '50' THEN RAISE EXCEPTION 'Revision failed'; END IF;
  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  UPDATE public.workouts SET student_id=a,status='completed',duration_minutes=55,session_rpe=5,
  meta='{"mesocycle":"legacy","prescription":{"duration":999},"powerMetrics":{"np":150}}',
  prescription_snapshot='{"duration":999}' WHERE id=wid;
  GET DIAGNOSTICS n=ROW_COUNT;
  IF n<>1 OR NOT EXISTS(SELECT 1 FROM public.workouts WHERE id=wid AND prescription_snapshot=saved AND duration_minutes=55 AND meta->>'programId'='test' AND meta->'prescription'->>'duration'='50' AND meta->'powerMetrics'->>'np'='150')
  THEN RAISE EXCEPTION 'Legacy completion or snapshot guard failed'; END IF;
  UPDATE public.workouts SET prescription_snapshot=NULL WHERE id=wid;
  IF (SELECT prescription_snapshot FROM public.workouts WHERE id=wid) IS DISTINCT FROM saved THEN RAISE EXCEPTION 'Snapshot changed'; END IF;
  INSERT INTO public.workouts(id,user_id,student_id,date,status,activity_type,prescription_snapshot)
  VALUES(actual,a,a,now(),'completed','running','{"distance":99}');
  IF EXISTS(SELECT 1 FROM public.workouts WHERE id=actual AND prescription_snapshot IS NOT NULL) THEN RAISE EXCEPTION 'False historical prescription'; END IF;
  EXECUTE 'RESET ROLE';
  RAISE EXCEPTION 'Rollback fixtures' USING ERRCODE='JV002';
 EXCEPTION WHEN SQLSTATE 'JV002' THEN NULL;
 END;
 IF EXISTS(SELECT 1 FROM public.workouts WHERE id IN(wid,actual)) THEN RAISE EXCEPTION 'Fixture persisted'; END IF;
END;
$test$;
