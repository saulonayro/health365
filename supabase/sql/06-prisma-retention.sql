-- Health365: padrão autorizado de 90 dias, sem alterar a escolha de contas existentes.
begin;
alter table public.prisma_preferences alter column retention_days set default 90;
commit;
