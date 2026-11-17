-- NÃO publicar junto do SQL 14. Executar somente depois de distribuir e
-- homologar web/APK que resolvem fotos com createSignedUrl (data-utils.js).
-- A aprovação operacional é explícita por sessão SQL, não um flag do cliente.
begin;
do $$ begin
  if current_setting('health365.compatible_avatar_clients_ready',true) is distinct from 'yes' then
    raise exception 'Confirme a distribuição dos clientes compatíveis antes de ativar fotos privadas.';
  end if;
  if not exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='health365_avatars_mfa') then
    raise exception 'Instale e verifique o SQL 14 primeiro.';
  end if;
end $$;
update storage.buckets set public=false where id='avatars';
commit;
