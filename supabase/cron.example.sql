-- Ative pg_cron e pg_net em Database > Extensions antes de executar.
-- Substitua PROJECT_REF e SERVICE_ROLE_KEY. A service-role deve ficar apenas no
-- ambiente seguro do banco/função, nunca em config.js.

select cron.schedule(
  'health365-streak-reminders',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://PROJECT_REF.supabase.co/functions/v1/send-streak-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer SERVICE_ROLE_KEY'
    ),
    body := '{}'::jsonb
  );
  $$
);

-- Para remover o agendamento:
-- select cron.unschedule('health365-streak-reminders');
