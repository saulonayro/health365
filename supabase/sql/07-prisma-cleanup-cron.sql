-- PREPARADO, NÃO ATIVADO: exige confirmação para apagar conversas vencidas.
-- PRÉ-REQUISITO: aplicar 13-prisma-memoria-revisavel.sql primeiro.
-- A opção sem prazo e o resumo revisável nunca são expirados por esta rotina.
-- Executar como administrador exclusivamente no projeto Health365.
-- Não seleciona perfis/metas nem altera escolhas de retenção existentes.
begin;
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('health365-prisma-retention','17 3 * * *','select public.prisma_cleanup_expired();');
commit;
-- Conferência: select jobname,schedule,active from cron.job where jobname='health365-prisma-retention';
-- Pausa reversível: update cron.job set active=false where jobname='health365-prisma-retention';
