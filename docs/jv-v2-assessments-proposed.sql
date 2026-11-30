-- PROPOSTA: aplicar apenas em ambiente de teste após jv-v2-athlete-profile-proposed.sql.
begin;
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
 auth.uid()=athlete_id or exists(select 1 from public.jv_athlete_access a where a.athlete_id=jv_sport_assessments.athlete_id and a.coach_id=auth.uid()));
create policy jv_assess_insert on public.jv_sport_assessments for insert to authenticated with check (auth.uid()=athlete_id and day<=current_date);
create policy jv_assess_delete on public.jv_sport_assessments for delete to authenticated using (auth.uid()=athlete_id);
commit;
