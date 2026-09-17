-- Contrato mínimo da instalação Health365 anterior, usado apenas em PostgreSQL descartável.
create schema health365_private;
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null default '', data_nascimento date, genero text, altura smallint, peso numeric(4,1),
  meta_sono numeric(3,1) not null default 8, meta_alimentacao smallint not null default 90,
  meta_exercicio_minutos smallint not null default 30, meta_social smallint not null default 3,
  tipo_sanguineo text, cidade text, bio text, foto_url text,
  timezone text not null default 'America/Sao_Paulo', perfil_completo boolean not null default false,
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now()
);
create table public.metricas_diarias (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
  data date not null, horas_sono numeric(3,1) not null default 0, qualidade_sono smallint not null default 0,
  refeicoes_saudaveis smallint not null default 0, refeicoes_total smallint not null default 0,
  atividade_fisica_minutos integer not null default 0, interacoes_sociais smallint not null default 0,
  meta_sono_dia numeric(3,1) not null, meta_alimentacao_dia smallint not null,
  meta_exercicio_dia smallint not null, meta_social_dia smallint not null,
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now(),
  unique(user_id,data)
);
create table public.streaks (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  current_streak integer not null default 0, longest_streak integer not null default 0,
  last_success_date date, atualizado_em timestamptz not null default now()
);
create table public.streak_days (
  user_id uuid not null references public.profiles(id) on delete cascade, data date not null,
  goals_met smallint not null, success boolean not null, progress jsonb not null,
  atualizado_em timestamptz not null default now(), primary key(user_id,data)
);
create function health365_private.prepare_metrics() returns trigger language plpgsql set search_path='' as $$
begin return new; end;
$$;
create function health365_private.sync_my_streak(date) returns jsonb language sql security definer set search_path=''
as $$ select '{}'::jsonb; $$;

-- Reproduz o endurecimento de privilégios feito pelo instalador anterior.
-- O fixture da plataforma concede ALL por padrão apenas para verificar se o
-- instalador realmente consegue sair de um ambiente permissivo.
revoke all on public.profiles,public.metricas_diarias,public.streaks,public.streak_days
  from public,anon,authenticated;
grant usage on schema public to authenticated;
grant select on public.profiles,public.metricas_diarias,public.streaks,public.streak_days to authenticated;
grant insert(meta_social),update(meta_social) on public.profiles to authenticated;
grant insert(interacoes_sociais),update(interacoes_sociais) on public.metricas_diarias to authenticated;
revoke all on schema health365_private from public,anon,authenticated;
revoke all on all functions in schema health365_private from public,anon,authenticated;
grant usage on schema health365_private to authenticated;
grant execute on function health365_private.sync_my_streak(date) to authenticated;
