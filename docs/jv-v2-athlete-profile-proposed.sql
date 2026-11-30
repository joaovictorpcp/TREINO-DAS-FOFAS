-- JV V2: PROPOSTA DE MIGRAÇÃO. Aplicar somente em Supabase de testes após revisão.
-- Não altera profiles, workouts ou as políticas atuais.
begin;
create table public.jv_athlete_access (
  athlete_id uuid not null references auth.users(id) on delete cascade,
  coach_id uuid not null references auth.users(id) on delete cascade,
  primary key (athlete_id, coach_id),
  check (athlete_id <> coach_id)
);
create table public.jv_athlete_profile (
  athlete_id uuid primary key references auth.users(id) on delete cascade,
  training_profile jsonb not null default '{}'::jsonb check (jsonb_typeof(training_profile)='object'),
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
grant select on public.jv_athlete_access to authenticated;
grant select, insert, update, delete on public.jv_athlete_profile, public.jv_recovery_daily to authenticated;
grant all on public.jv_athlete_access, public.jv_athlete_profile, public.jv_recovery_daily to service_role;
-- Vinculações explícitas: somente administração confiável (service_role / SQL administrativo).
-- Não inferir autorização a partir de user_metadata.role, nem da seleção no frontend.
create policy jv_access_read on public.jv_athlete_access for select to authenticated
using (auth.uid() = athlete_id or auth.uid() = coach_id);
create policy jv_profile_read on public.jv_athlete_profile for select to authenticated
using (auth.uid() = athlete_id or exists (
  select 1 from public.jv_athlete_access a where a.athlete_id = jv_athlete_profile.athlete_id and a.coach_id = auth.uid()
));
create policy jv_profile_insert on public.jv_athlete_profile for insert to authenticated
with check (auth.uid() = athlete_id);
create policy jv_profile_update on public.jv_athlete_profile for update to authenticated
using (auth.uid() = athlete_id) with check (auth.uid() = athlete_id);
create policy jv_profile_delete on public.jv_athlete_profile for delete to authenticated
using (auth.uid() = athlete_id);
create policy jv_recovery_read on public.jv_recovery_daily for select to authenticated
using (auth.uid() = athlete_id or exists (
  select 1 from public.jv_athlete_access a where a.athlete_id = jv_recovery_daily.athlete_id and a.coach_id = auth.uid()
));
create policy jv_recovery_insert on public.jv_recovery_daily for insert to authenticated with check (auth.uid() = athlete_id);
create policy jv_recovery_update on public.jv_recovery_daily for update to authenticated using (auth.uid() = athlete_id) with check (auth.uid() = athlete_id);
create policy jv_recovery_delete on public.jv_recovery_daily for delete to authenticated using (auth.uid() = athlete_id);
commit;
