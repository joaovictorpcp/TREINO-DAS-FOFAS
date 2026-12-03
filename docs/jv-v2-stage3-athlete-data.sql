-- Stage 3: additive optional sports data; no automatic consent or invented measurements.
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='60s';

create table public.jv_athlete_access (
  athlete_id uuid not null references auth.users(id) on delete cascade,
  coach_id uuid not null references auth.users(id) on delete cascade,
  primary key (athlete_id, coach_id),
  check (athlete_id <> coach_id)
);
create table public.jv_athlete_profile (
  athlete_id uuid primary key references auth.users(id) on delete cascade,
  training_profile jsonb not null default '{}'::jsonb check (jsonb_typeof(training_profile)='object' and octet_length(training_profile::text)<=8192),
  updated_at timestamptz not null default now()
);
create table public.jv_recovery_daily (
  athlete_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  sleep_hours numeric check (sleep_hours between 0 and 24),
  fatigue smallint check (fatigue between 0 and 10),
  discomfort smallint check (discomfort between 0 and 10),
  resting_hr smallint check (resting_hr between 20 and 250),
  updated_at timestamptz not null default now(),
  primary key (athlete_id, day)
);
alter table public.jv_athlete_access enable row level security;
alter table public.jv_athlete_profile enable row level security;
alter table public.jv_recovery_daily enable row level security;
revoke all on public.jv_athlete_access, public.jv_athlete_profile, public.jv_recovery_daily from public, anon, authenticated;
grant select,insert,delete on public.jv_athlete_access to authenticated;
grant select, insert, update, delete on public.jv_athlete_profile, public.jv_recovery_daily to authenticated;
grant all on public.jv_athlete_access, public.jv_athlete_profile, public.jv_recovery_daily to service_role;
create policy jv_access_read on public.jv_athlete_access for select to authenticated
using (auth.uid() = athlete_id or auth.uid() = coach_id AND public.is_professor());
create policy jv_profile_read on public.jv_athlete_profile for select to authenticated
using (auth.uid() = athlete_id or exists (
  select 1 from public.jv_athlete_access a where a.athlete_id = jv_athlete_profile.athlete_id and a.coach_id = auth.uid() AND public.is_professor()
));
create policy jv_profile_insert on public.jv_athlete_profile for insert to authenticated
with check (auth.uid() = athlete_id);
create policy jv_profile_update on public.jv_athlete_profile for update to authenticated
using (auth.uid() = athlete_id) with check (auth.uid() = athlete_id);
create policy jv_profile_delete on public.jv_athlete_profile for delete to authenticated
using (auth.uid() = athlete_id);
create policy jv_recovery_read on public.jv_recovery_daily for select to authenticated
using (auth.uid() = athlete_id or exists (
  select 1 from public.jv_athlete_access a where a.athlete_id = jv_recovery_daily.athlete_id and a.coach_id = auth.uid() AND public.is_professor()
));
create policy jv_recovery_insert on public.jv_recovery_daily for insert to authenticated with check (auth.uid() = athlete_id AND day<=current_date);
create policy jv_recovery_update on public.jv_recovery_daily for update to authenticated using (auth.uid() = athlete_id) with check (auth.uid() = athlete_id AND day<=current_date);
create policy jv_recovery_delete on public.jv_recovery_daily for delete to authenticated using (auth.uid() = athlete_id);


create table public.jv_sport_assessments (
 id uuid primary key default gen_random_uuid(),
 athlete_id uuid not null references auth.users(id) on delete cascade,
 day date not null,
 test_type text not null check (test_type in ('cooper','vdot','runThreshold','ftp','ftp20','power','css','swim','strength','symmetry')),
 inputs jsonb not null check (jsonb_typeof(inputs)='object' and octet_length(inputs::text)<=4096),
 protocol text not null check (length(trim(protocol)) between 1 and 160),
 created_at timestamptz not null default now()
);
create index jv_assessments_athlete_day on public.jv_sport_assessments(athlete_id,day desc);
alter table public.jv_sport_assessments enable row level security;
revoke all on public.jv_sport_assessments from public,anon,authenticated;
grant select,insert,delete on public.jv_sport_assessments to authenticated;
grant all on public.jv_sport_assessments to service_role;
create policy jv_assess_read on public.jv_sport_assessments for select to authenticated using (
 auth.uid()=athlete_id or exists(select 1 from public.jv_athlete_access a where a.athlete_id=jv_sport_assessments.athlete_id and a.coach_id = auth.uid() AND public.is_professor()));
create policy jv_assess_insert on public.jv_sport_assessments for insert to authenticated with check (auth.uid()=athlete_id and day<=current_date);
create policy jv_assess_delete on public.jv_sport_assessments for delete to authenticated using (auth.uid()=athlete_id);

-- Athletes may grant access only to an author of their own existing sessions.
-- Stage 2A prevents students from forging such a cross-athlete author relationship.
-- All coach reads also require the current professor role.
CREATE POLICY jv_access_consent ON public.jv_athlete_access FOR INSERT TO authenticated
WITH CHECK (athlete_id=(SELECT auth.uid()) AND EXISTS (
 SELECT 1 FROM public.workouts w WHERE w.student_id=jv_athlete_access.athlete_id AND w.user_id=jv_athlete_access.coach_id
));
CREATE POLICY jv_access_revoke ON public.jv_athlete_access FOR DELETE TO authenticated
USING (athlete_id=(SELECT auth.uid()));
CREATE INDEX jv_access_coach_idx ON public.jv_athlete_access(coach_id,athlete_id);

DO $test$
DECLARE t uuid; a uuid; b uuid; testid uuid:=gen_random_uuid(); wid uuid:=gen_random_uuid(); n integer;
BEGIN
 SELECT id INTO STRICT t FROM public.profiles WHERE role='professor';
 SELECT id INTO a FROM public.profiles WHERE role='aluno' ORDER BY id LIMIT 1;
 SELECT id INTO b FROM public.profiles WHERE role='aluno' AND id<>a ORDER BY id LIMIT 1;
 IF a IS NULL OR b IS NULL THEN RAISE EXCEPTION 'Need two athlete identities'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(ARRAY['jv_athlete_access','jv_athlete_profile','jv_recovery_daily','jv_sport_assessments']) AS x(name) WHERE
  has_any_column_privilege('anon','public.'||x.name,'SELECT') OR has_any_column_privilege('anon','public.'||x.name,'INSERT') OR has_any_column_privilege('anon','public.'||x.name,'UPDATE') OR has_table_privilege('anon','public.'||x.name,'DELETE'))
 THEN RAISE EXCEPTION 'Anon grants remain'; END IF;
 BEGIN
  -- Synthetic assignment only, rolled back along with all test rows.
  INSERT INTO public.workouts(id,user_id,student_id,date,status) VALUES(wid,t,a,now(),'planned');
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  INSERT INTO public.jv_athlete_profile(athlete_id,training_profile) VALUES(a,'{"bikeFtp":"200"}');
  UPDATE public.jv_athlete_profile SET training_profile='{"bikeFtp":"210"}' WHERE athlete_id=a;
  INSERT INTO public.jv_recovery_daily(athlete_id,day,sleep_hours,fatigue) VALUES(a,current_date,7,3);
  INSERT INTO public.jv_sport_assessments(id,athlete_id,day,test_type,inputs,protocol) VALUES(testid,a,current_date,'ftp','{"watts":"210","kg":"75"}','Synthetic');
  IF NOT EXISTS(SELECT 1 FROM public.jv_athlete_profile WHERE athlete_id=a AND training_profile->>'bikeFtp'='210') THEN RAISE EXCEPTION 'Own profile failed'; END IF;
  BEGIN
   INSERT INTO public.jv_athlete_profile(athlete_id) VALUES(b);
   RAISE EXCEPTION 'Cross athlete write allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
   INSERT INTO public.jv_athlete_access(athlete_id,coach_id) VALUES(b,t);
   RAISE EXCEPTION 'Consent spoof allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claim.sub',t::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',t,'role','authenticated')::text,true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  IF EXISTS(SELECT 1 FROM public.jv_athlete_profile WHERE athlete_id=a) OR EXISTS(SELECT 1 FROM public.jv_recovery_daily WHERE athlete_id=a) OR EXISTS(SELECT 1 FROM public.jv_sport_assessments WHERE athlete_id=a) THEN RAISE EXCEPTION 'Coach read without consent'; END IF;
  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  INSERT INTO public.jv_athlete_access(athlete_id,coach_id) VALUES(a,t);
  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claim.sub',t::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',t,'role','authenticated')::text,true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  IF NOT EXISTS(SELECT 1 FROM public.jv_athlete_profile WHERE athlete_id=a) OR NOT EXISTS(SELECT 1 FROM public.jv_recovery_daily WHERE athlete_id=a) OR NOT EXISTS(SELECT 1 FROM public.jv_sport_assessments WHERE athlete_id=a) THEN RAISE EXCEPTION 'Coach granted read failed'; END IF;
  UPDATE public.jv_athlete_profile SET training_profile='{}' WHERE athlete_id=a;
  GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'Coach unauthorized write'; END IF;
  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claim.sub',b::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated')::text,true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  IF EXISTS(SELECT 1 FROM public.jv_athlete_profile WHERE athlete_id=a) OR EXISTS(SELECT 1 FROM public.jv_recovery_daily WHERE athlete_id=a) OR EXISTS(SELECT 1 FROM public.jv_sport_assessments WHERE athlete_id=a) THEN RAISE EXCEPTION 'Other athlete read allowed'; END IF;
  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  DELETE FROM public.jv_athlete_access WHERE athlete_id=a AND coach_id=t;
  GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Revoke failed'; END IF;
  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claim.sub',t::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',t,'role','authenticated')::text,true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  IF EXISTS(SELECT 1 FROM public.jv_athlete_profile WHERE athlete_id=a) THEN RAISE EXCEPTION 'Revoked access still works'; END IF;
  EXECUTE 'RESET ROLE';
  RAISE EXCEPTION 'Rollback fixtures' USING ERRCODE='JV003';
 EXCEPTION WHEN SQLSTATE 'JV003' THEN NULL;
 END;
 IF EXISTS(SELECT 1 FROM public.jv_athlete_profile) OR EXISTS(SELECT 1 FROM public.jv_athlete_access) OR EXISTS(SELECT 1 FROM public.jv_recovery_daily) OR EXISTS(SELECT 1 FROM public.jv_sport_assessments) OR EXISTS(SELECT 1 FROM public.workouts WHERE id=wid) THEN RAISE EXCEPTION 'Synthetic data persisted'; END IF;
END;
$test$;
