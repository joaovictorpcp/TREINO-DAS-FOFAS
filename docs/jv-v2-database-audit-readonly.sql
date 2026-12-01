-- JV V2: diagnóstico SOMENTE LEITURA. Não retorna registros pessoais.
-- Executar no SQL Editor administrativo. Revisar resultados antes de qualquer migração.
begin transaction read only;
select n.nspname as schema_name,c.relname as table_name,c.relrowsecurity as rls_enabled,c.relforcerowsecurity as force_rls
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind in ('r','p')
order by c.relname;

select schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check
from pg_policies where schemaname='public' order by tablename,policyname;

select table_schema,table_name,column_name,data_type,is_nullable
from information_schema.columns where table_schema='public'
and table_name in ('profiles','students','workouts','jv_athlete_access','jv_athlete_profile','jv_recovery_daily','jv_sport_assessments')
order by table_name,ordinal_position;

select table_schema,table_name,grantee,privilege_type
from information_schema.table_privileges where table_schema='public'
and grantee in ('PUBLIC','anon','authenticated') order by table_name,grantee,privilege_type;

select table_name,column_name,grantee,privilege_type
from information_schema.column_privileges where table_schema='public'
and grantee in ('PUBLIC','anon','authenticated') and table_name in ('profiles','workouts')
order by table_name,column_name,grantee,privilege_type;

select n.nspname as schema_name,c.relname as table_name,t.tgname as trigger_name,t.tgenabled,
pn.nspname as function_schema,p.proname as function_name,pg_get_triggerdef(t.oid,true) as definition
from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
join pg_proc p on p.oid=t.tgfoid join pg_namespace pn on pn.oid=p.pronamespace
where not t.tgisinternal and ((n.nspname='public' and c.relname in ('profiles','students','workouts')) or (n.nspname='auth' and c.relname='users'))
order by n.nspname,c.relname,t.tgname;

-- Exibe apenas funções relevantes; não compartilhe definições que contenham credenciais.
select n.nspname as schema_name,p.proname,pg_get_function_identity_arguments(p.oid) as args,
p.prosecdef as security_definer,p.proconfig as config,
has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,
has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_execute,
pg_get_functiondef(p.oid) as definition
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.prokind='f' and p.proname in ('handle_new_user','auto_create_student_profile','is_professor');

select conrelid::regclass::text as table_name,conname,pg_get_constraintdef(oid,true) as definition
from pg_constraint where conrelid in (select c.oid from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('profiles','students','workouts'))
order by table_name,conname;
rollback;
