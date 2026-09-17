-- SOMENTE LEITURA. Rodar antes do instalador, no projeto qvlrehdgsdlpgjyhllbc.
-- O ID do projeto deve ser conferido na URL do Dashboard; não é inferido destes SELECTs.
begin read only;

select current_database() as database_name,current_user as executor,
  current_setting('server_version') as postgres_version,current_setting('TimeZone') as session_timezone;

-- Esperado: nenhuma tabela de aplicação em public nesta instalação limpa.
select n.nspname as schema_name,c.relname,c.relkind,c.relrowsecurity
from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind in ('r','p') order by c.relname;

select id,name,public,file_size_limit,allowed_mime_types from storage.buckets where id='avatars';
select policyname,cmd,roles,qual,with_check from pg_catalog.pg_policies
where schemaname='storage' and tablename='objects' order by policyname;

-- Investigar a função relatada, sem executá-la, revogá-la ou apagá-la.
select p.oid::regprocedure::text as signature,pg_get_userbyid(p.proowner) as owner,
  p.prosecdef,p.proconfig,p.proacl,has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,
  has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_execute,
  pg_get_functiondef(p.oid) as definition
from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname='rls_auto_enable';

select e.evtname,e.evtevent,e.evtenabled,e.evtfoid::regprocedure::text as function_name
from pg_catalog.pg_event_trigger e order by e.evtname;

select p.oid::regprocedure::text as signature,pg_get_userbyid(p.proowner) as owner,p.proconfig,
  has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,
  has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_execute
from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.prosecdef
  and not exists(select 1 from pg_catalog.pg_depend d where d.classid='pg_proc'::regclass and d.objid=p.oid and d.deptype='e');

-- Resumo: todos devem ser true. Uma função desconhecida precisa de revisão humana
-- mesmo depois de grants corrigidos; estes checks não auditam seu comportamento.
select 'auth_storage_present' as check_name,
  to_regclass('auth.users') is not null and to_regclass('storage.objects') is not null
  and to_regclass('storage.buckets') is not null and to_regprocedure('auth.uid()') is not null as pass
union all select 'public_without_application_tables',not exists(
  select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relkind in ('r','p'))
union all select 'no_previous_health365_private_schema',to_regnamespace('health365_private') is null
union all select 'no_previous_rpc',not exists(
  select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname in ('sync_my_streak','finish_activity'))
union all select 'no_previous_avatar_bucket',not exists(select 1 from storage.buckets where id='avatars')
union all select 'no_previous_storage_policies',not exists(
  select 1 from pg_catalog.pg_policies where schemaname='storage' and tablename='objects')
union all select 'storage_rls_enabled',coalesce((select relrowsecurity from pg_catalog.pg_class where oid=to_regclass('storage.objects')),false)
union all select 'no_callable_unknown_public_definer',not exists(
  select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.prosecdef
  and (has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE'))
  and not exists(select 1 from pg_catalog.pg_depend d where d.classid='pg_proc'::regclass and d.objid=p.oid and d.deptype='e'));
commit;
