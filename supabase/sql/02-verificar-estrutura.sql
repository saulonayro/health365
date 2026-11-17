-- SOMENTE LEITURA; depois de 01-instalar-health365.sql. Todos os checks devem ser true.
-- Não equivale a teste real de login, REST, upload, entrega de push ou UI.
begin read only;

select c.relname as tabela,c.relrowsecurity as rls
from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname in ('profiles','metricas_diarias','streaks','streak_days',
  'atividades','atividade_pontos','push_subscriptions','contact_messages') and c.relkind='r' order by c.relname;

select schemaname,tablename,policyname,roles,cmd,qual,with_check
from pg_catalog.pg_policies where policyname like 'health365_%' order by schemaname,tablename,policyname;
select conrelid::regclass::text as tabela,conname,pg_get_constraintdef(oid) as definition
from pg_catalog.pg_constraint where connamespace='public'::regnamespace order by conrelid::regclass::text,conname;

with checks as (
 select 'eight_tables_rls' as check_name,count(*)=8 and bool_and(c.relrowsecurity) as pass
 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and c.relkind='r' and c.relname in ('profiles','metricas_diarias','streaks','streak_days',
  'atividades','atividade_pontos','push_subscriptions','contact_messages')
 union all select 'twenty_policies',count(*)=20 from pg_catalog.pg_policies where policyname like 'health365_%'
 union all select 'unique_daily_metrics',exists(select 1 from pg_catalog.pg_constraint
  where conrelid=to_regclass('public.metricas_diarias') and conname='metricas_usuario_data_unique' and contype='u')
 union all select 'hydration_contract',
  (select count(*)=1 from information_schema.columns where table_schema='public' and table_name='profiles'
    and column_name='meta_agua_ml' and data_type='integer' and is_nullable='NO')
  and (select count(*)=2 from information_schema.columns where table_schema='public' and table_name='metricas_diarias'
    and column_name in ('agua_ml','meta_agua_ml_dia') and data_type='integer' and is_nullable='NO')
  and has_column_privilege('authenticated','public.profiles','meta_agua_ml','INSERT,UPDATE')
  and has_column_privilege('authenticated','public.metricas_diarias','agua_ml','INSERT,UPDATE')
  and not has_column_privilege('authenticated','public.metricas_diarias','meta_agua_ml_dia','UPDATE')
 union all select 'unique_gps_retry',exists(select 1 from pg_catalog.pg_constraint
  where conrelid=to_regclass('public.atividade_pontos') and conname='atividade_pontos_retry' and contype='u')
 union all select 'gps_parent_owner_fk',exists(select 1 from pg_catalog.pg_constraint
  where conrelid=to_regclass('public.atividade_pontos') and conname='atividade_pontos_parent_owner' and contype='f' and cardinality(conkey)=2)
 union all select 'rpc_exists_invoker_fixed_path',count(*)=2 and bool_and(not p.prosecdef and p.proconfig @> array['search_path=""'])
  from pg_catalog.pg_proc p where p.oid in (to_regprocedure('public.sync_my_streak(date)'),to_regprocedure('public.finish_activity(uuid,timestamptz,numeric,date)'))
 union all select 'rpc_authenticated_only',bool_and(
  has_function_privilege('authenticated',p.oid,'EXECUTE') and not has_function_privilege('anon',p.oid,'EXECUTE'))
  from pg_catalog.pg_proc p where p.oid in (to_regprocedure('public.sync_my_streak(date)'),to_regprocedure('public.finish_activity(uuid,timestamptz,numeric,date)'))
 union all select 'internal_triggers_not_callable',not exists(
  select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
  where n.nspname='health365_private' and p.prorettype='trigger'::regtype
  and (has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE')))
 union all select 'signup_trigger_enabled',exists(select 1 from pg_catalog.pg_trigger
  where tgrelid=to_regclass('auth.users') and tgname='health365_auth_created' and tgenabled in ('O','A'))
 union all select 'avatar_public_with_limits',exists(select 1 from storage.buckets where id='avatars' and public
  and file_size_limit=5242880 and allowed_mime_types=array['image/jpeg','image/png','image/webp'])
 union all select 'storage_rls',coalesce((select relrowsecurity from pg_catalog.pg_class where oid=to_regclass('storage.objects')),false)
 union all select 'client_cannot_change_push_reservation',not has_column_privilege('authenticated','public.push_subscriptions','last_notified_date','UPDATE')
  and not has_column_privilege('authenticated','public.push_subscriptions','last_notified_date','INSERT')
 union all select 'client_cannot_complete_activity_directly',not has_column_privilege('authenticated','public.atividades','status','UPDATE')
  and not has_column_privilege('authenticated','public.atividades','credito_minutos','INSERT')
 union all select 'client_cannot_forge_streak',not has_table_privilege('authenticated','public.streaks','INSERT,UPDATE,DELETE')
  and not has_table_privilege('authenticated','public.streak_days','INSERT,UPDATE,DELETE')
 union all select 'contact_backend_only',not has_any_column_privilege('anon','public.contact_messages','INSERT')
  and not has_any_column_privilege('authenticated','public.contact_messages','INSERT')
  and not has_table_privilege('anon','public.contact_messages','SELECT')
  and not has_column_privilege('authenticated','public.contact_messages','status','INSERT')
 union all select 'private_reads_denied_to_anon',not exists(
  select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relkind='r' and has_table_privilege('anon',c.oid,'SELECT'))
)
select check_name,coalesce(pass,false) as pass from checks order by check_name;
commit;
