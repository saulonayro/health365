-- Verificação somente leitura para executar depois de 001_health365_complete.sql.

select
  c.relname as table_name,
  c.relrowsecurity as rowsecurity
from pg_catalog.pg_class c
join pg_catalog.pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in (
    'profiles', 'metricas_diarias', 'streaks', 'streak_days',
    'push_subscriptions', 'atividades', 'atividade_pontos', 'contact_messages'
  )
order by c.relname;

select
  schemaname,
  tablename,
  policyname,
  roles,
  cmd
from pg_catalog.pg_policies
where schemaname in ('public', 'storage')
  and (
    tablename in (
      'profiles', 'metricas_diarias', 'streaks', 'streak_days',
      'push_subscriptions', 'atividades', 'atividade_pontos', 'contact_messages'
    )
    or (schemaname = 'storage' and tablename = 'objects')
  )
order by schemaname, tablename, policyname;

select
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
from storage.buckets
where id = 'avatars';

select
  has_function_privilege('anon', 'public.sync_my_streak(date)', 'execute')
    as anon_can_sync_streak,
  has_function_privilege('authenticated', 'public.sync_my_streak(date)', 'execute')
    as authenticated_can_sync_streak,
  has_function_privilege('anon', 'public.set_updated_at()', 'execute')
    as anon_can_call_trigger_function,
  has_function_privilege('anon', 'public.handle_new_user()', 'execute')
    as anon_can_call_signup_trigger;
