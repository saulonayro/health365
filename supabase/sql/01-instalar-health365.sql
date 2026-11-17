-- Health365 — SQL FINAL para instalação LIMPA, manual, no SQL Editor do Supabase.
-- Destino: qvlrehdgsdlpgjyhllbc. Leia README.md e rode 00-preflight.sql antes.
-- NÃO executar junto com ../legacy/001_health365_complete.sql.
-- Streak: duas áreas a 70%; hidratação diária; metas preservadas por dia.
-- Fuso inicial: America/Sao_Paulo. Nenhum serviço Auth/Storage/Push fica homologado só com este SQL.
-- Uma transação: qualquer erro desfaz toda esta instalação; não apagar tabelas para contorná-lo.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '120s';
set local search_path = '';

do $$
begin
  if to_regclass('auth.users') is null or to_regclass('storage.objects') is null
     or to_regclass('storage.buckets') is null or to_regprocedure('auth.uid()') is null then
    raise exception 'Health365: ambiente Supabase incompleto. Não criar auth/storage manualmente no projeto hospedado.';
  end if;
  if exists (select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
             where n.nspname='public' and c.relkind in ('r','p'))
     or exists (select 1 from pg_catalog.pg_namespace where nspname='health365_private')
     or exists (select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
                where n.nspname='public' and p.proname in ('sync_my_streak','finish_activity')) then
    raise exception 'Health365: banco não está limpo. Interrompido sem sobrescrever dados; revisar uma migração incremental.';
  end if;
  if exists (select 1 from storage.buckets where id='avatars')
     or exists (select 1 from pg_catalog.pg_policies where schemaname='storage' and tablename='objects') then
    raise exception 'Health365: bucket/policies de Storage preexistentes. Revisar permissões antes da instalação.';
  end if;
  if not (select relrowsecurity from pg_catalog.pg_class where oid='storage.objects'::regclass) then
    raise exception 'Health365: RLS de storage.objects está desligado. Revisar a plataforma antes de instalar.';
  end if;
  if exists (
    select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.prosecdef
      and (has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE'))
      and not exists (select 1 from pg_catalog.pg_depend d where d.classid='pg_proc'::regclass
                       and d.objid=p.oid and d.deptype='e')
  ) then
    raise exception 'Health365: SECURITY DEFINER público preexistente executável pelo cliente. Inspecionar 00-preflight.sql; não remover por nome.';
  end if;
end;
$$;

create schema health365_private;
revoke all on schema health365_private from public, anon, authenticated, service_role;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null default '' check (length(nome)<=120 and nome=btrim(nome)),
  data_nascimento date check (data_nascimento is null or isfinite(data_nascimento)),
  genero text check (genero in ('masculino','feminino','outro','prefiro_nao_dizer')),
  altura smallint check (altura between 100 and 250),
  peso numeric(4,1) check (peso between 30 and 300),
  meta_sono numeric(3,1) not null default 8 check (meta_sono between 4 and 12),
  meta_alimentacao smallint not null default 90 check (meta_alimentacao between 1 and 100),
  meta_exercicio_minutos smallint not null default 30 check (meta_exercicio_minutos between 1 and 600),
  meta_agua_ml integer not null default 2450 check (meta_agua_ml between 500 and 15000),
  tipo_sanguineo text check (tipo_sanguineo in ('a_plus','a_minus','b_plus','b_minus','ab_plus','ab_minus','o_plus','o_minus')),
  cidade text check (length(cidade)<=120),
  bio text check (length(bio)<=1000),
  foto_url text check (length(foto_url)<=2048),
  timezone text not null default 'America/Sao_Paulo',
  perfil_completo boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint profiles_complete check (not perfil_completo or (
    length(nome)>=2 and data_nascimento is not null and genero is not null and altura is not null and peso is not null))
);

create table public.metricas_diarias (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  data date not null check (isfinite(data)),
  horas_sono numeric(3,1) not null default 0 check (horas_sono between 0 and 24),
  qualidade_sono smallint not null default 0 check (qualidade_sono between 0 and 5),
  refeicoes_saudaveis smallint not null default 0 check (refeicoes_saudaveis between 0 and 20),
  refeicoes_total smallint not null default 0 check (refeicoes_total between 0 and 20),
  atividade_fisica_minutos integer not null default 0 check (atividade_fisica_minutos between 0 and 1440),
  agua_ml integer not null default 0 check (agua_ml between 0 and 15000),
  -- Snapshot no primeiro registro do dia; não editável pelo cliente.
  meta_sono_dia numeric(3,1) not null check (meta_sono_dia between 4 and 12),
  meta_alimentacao_dia smallint not null check (meta_alimentacao_dia between 1 and 100),
  meta_exercicio_dia smallint not null check (meta_exercicio_dia between 1 and 600),
  meta_agua_ml_dia integer not null check (meta_agua_ml_dia between 500 and 15000),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint metricas_usuario_data_unique unique(user_id,data),
  constraint metricas_refeicoes_validas check (refeicoes_saudaveis<=refeicoes_total)
);

create table public.streaks (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  current_streak integer not null default 0 check (current_streak>=0),
  longest_streak integer not null default 0 check (longest_streak>=current_streak),
  last_success_date date,
  atualizado_em timestamptz not null default now()
);
create table public.streak_days (
  user_id uuid not null references public.profiles(id) on delete cascade,
  data date not null check (isfinite(data)),
  goals_met smallint not null check (goals_met between 0 and 4),
  success boolean not null,
  progress jsonb not null,
  atualizado_em timestamptz not null default now(),
  primary key(user_id,data),
  check (success=(goals_met>=2))
);

create table public.atividades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  tipo text not null check (tipo in ('caminhada','corrida')),
  inicio timestamptz not null check (isfinite(inicio)),
  fim timestamptz check (isfinite(fim)),
  duracao_segundos integer not null default 0 check (duracao_segundos between 0 and 86400),
  distancia_metros numeric(12,2) not null default 0 check (distancia_metros between 0 and 1000000),
  ritmo_medio_seg_km numeric check (ritmo_medio_seg_km between 0 and 8640000000),
  velocidade_media_kmh numeric check (velocidade_media_kmh between 0 and 3600000000),
  status text not null default 'em_andamento' check (status in ('em_andamento','concluida','cancelada')),
  credito_data date,
  credito_minutos integer not null default 0 check (credito_minutos between 0 and 1440),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique(id,user_id),
  constraint atividades_conclusao_consistente check (
    (status='concluida' and fim is not null and fim>=inicio and credito_data is not null and isfinite(credito_data))
    or (status in ('em_andamento','cancelada') and fim is null and credito_data is null and credito_minutos=0))
);
create index atividades_user_inicio_idx on public.atividades(user_id,inicio desc);

create table public.atividade_pontos (
  id bigint generated always as identity primary key,
  atividade_id uuid not null,
  user_id uuid not null,
  registrado_em timestamptz not null check (isfinite(registrado_em)),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  precisao_metros numeric check (precisao_metros between 0 and 1000000),
  altitude_metros numeric check (altitude_metros between -20000 and 100000),
  velocidade_ms numeric check (velocidade_ms between 0 and 1000000),
  constraint atividade_pontos_parent_owner foreign key(atividade_id,user_id)
    references public.atividades(id,user_id) on delete cascade,
  constraint atividade_pontos_retry unique(atividade_id,registrado_em)
);
create index atividade_pontos_user_idx on public.atividade_pontos(user_id);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique check (length(endpoint) between 12 and 4096 and endpoint ~ '^https://[^[:space:]@#]+$'),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}=?$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}(==)?$'),
  reminder_time time not null default '20:00' check (reminder_time<'24:00'),
  timezone text not null default 'America/Sao_Paulo',
  enabled boolean not null default true,
  -- Compatibilidade com a Edge Function: RESERVA de tentativa, NÃO prova de entrega.
  last_notified_date date check (isfinite(last_notified_date)),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions(user_id);
create index push_subscriptions_enabled_page_idx on public.push_subscriptions(id) where enabled;

create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  nome text not null check (nome=btrim(nome) and length(nome) between 2 and 120),
  email text not null check (length(email)<=254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
  mensagem text not null check (mensagem=btrim(mensagem) and length(mensagem) between 10 and 5000),
  status text not null default 'novo' check (status in ('novo','lido','respondido','arquivado')),
  criado_em timestamptz not null default now()
);
create index contact_messages_user_idx on public.contact_messages(user_id) where user_id is not null;

-- Não usa informações de user_metadata para autorização.
create function health365_private.handle_new_user() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.profiles(id,nome) values(new.id,btrim(left(btrim(coalesce(new.raw_user_meta_data->>'nome','')),120)));
  insert into public.streaks(user_id) values(new.id);
  return new;
end;
$$;
create trigger health365_auth_created after insert on auth.users
for each row execute function health365_private.handle_new_user();
insert into public.profiles(id,nome)
select id,btrim(left(btrim(coalesce(raw_user_meta_data->>'nome','')),120)) from auth.users;
insert into public.streaks(user_id) select id from public.profiles;

-- Serializa escritas do mesmo usuário ANTES de adquirir locks de linhas.
-- Colisões do hash apenas serializam usuários extras; não concedem acesso.
create function health365_private.serialize_user_write() returns trigger
language plpgsql set search_path='' as $$
begin
  if auth.uid() is not null then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text,365));
  end if;
  return null;
end;
$$;
create trigger health365_serialize before insert or update or delete on public.profiles
for each statement execute function health365_private.serialize_user_write();
create trigger health365_serialize before insert or update or delete on public.metricas_diarias
for each statement execute function health365_private.serialize_user_write();
create trigger health365_serialize before insert or update or delete on public.atividades
for each statement execute function health365_private.serialize_user_write();
create trigger health365_serialize before insert or update or delete on public.atividade_pontos
for each statement execute function health365_private.serialize_user_write();

create function health365_private.validate_profile() returns trigger
language plpgsql set search_path='' as $$
begin
  if tg_op='UPDATE' and new.id<>old.id then raise exception 'O identificador do perfil é imutável.' using errcode='23514'; end if;
  if not exists(select 1 from pg_catalog.pg_timezone_names where name=new.timezone) then
    raise exception 'Fuso horário inválido.' using errcode='23514';
  end if;
  if new.data_nascimento>(now() at time zone new.timezone)::date then
    raise exception 'Data de nascimento futura.' using errcode='23514';
  end if;
  if new.foto_url is not null and new.foto_url !~ (
    '^https://qvlrehdgsdlpgjyhllbc[.]supabase[.]co/storage/v1/object/public/avatars/'||new.id::text||'/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|jpeg|png|webp)$') then
    raise exception 'Avatar deve pertencer à pasta do usuário no Storage deste projeto.' using errcode='23514';
  end if;
  new.atualizado_em:=now();
  return new;
end;
$$;
create trigger health365_profile_valid before insert or update on public.profiles
for each row execute function health365_private.validate_profile();

create function health365_private.prepare_metrics() returns trigger
language plpgsql set search_path='' as $$
declare v_profile public.profiles%rowtype;
begin
  if tg_op='UPDATE' and (new.user_id<>old.user_id or new.data<>old.data) then
    raise exception 'Dono e data da métrica são imutáveis.' using errcode='23514';
  end if;
  select * into v_profile from public.profiles where id=new.user_id;
  if not found or not v_profile.perfil_completo then raise exception 'Conclua o perfil antes de registrar métricas.' using errcode='23514'; end if;
  if new.data>(now() at time zone v_profile.timezone)::date then raise exception 'Métrica futura não permitida.' using errcode='23514'; end if;
  if tg_op='INSERT' then
    new.meta_sono_dia:=v_profile.meta_sono;
    new.meta_alimentacao_dia:=v_profile.meta_alimentacao;
    new.meta_exercicio_dia:=v_profile.meta_exercicio_minutos;
    new.meta_agua_ml_dia:=v_profile.meta_agua_ml;
  end if;
  new.atualizado_em:=now();
  return new;
end;
$$;
create trigger health365_metrics_valid before insert or update on public.metricas_diarias
for each row execute function health365_private.prepare_metrics();

create function health365_private.validate_activity() returns trigger
language plpgsql set search_path='' as $$
begin
  if tg_op='INSERT' and not exists(select 1 from public.profiles where id=new.user_id and perfil_completo) then
    raise exception 'Conclua o perfil antes de iniciar uma atividade.' using errcode='23514';
  end if;
  if new.inicio>now()+interval '5 minutes' then raise exception 'Início da atividade no futuro.' using errcode='23514'; end if;
  new.atualizado_em:=now();
  return new;
end;
$$;
create trigger health365_activity_valid before insert or update on public.atividades
for each row execute function health365_private.validate_activity();

create function health365_private.validate_point() returns trigger
language plpgsql set search_path='' as $$
declare v_activity public.atividades%rowtype;
begin
  select * into v_activity from public.atividades where id=new.atividade_id and user_id=new.user_id;
  if not found or v_activity.status<>'em_andamento' then
    raise exception 'Ponto exige atividade própria em andamento.' using errcode='23514';
  end if;
  -- O navegador aceita GPS em cache por até 3 segundos.
  if new.registrado_em<v_activity.inicio-interval '5 seconds' or new.registrado_em>now()+interval '5 minutes' then
    raise exception 'Horário do ponto fora do intervalo permitido.' using errcode='23514';
  end if;
  return new;
end;
$$;
create trigger health365_point_valid before insert on public.atividade_pontos
for each row execute function health365_private.validate_point();

create function health365_private.validate_push() returns trigger
language plpgsql set search_path='' as $$
begin
  if not exists(select 1 from pg_catalog.pg_timezone_names where name=new.timezone) then
    raise exception 'Fuso de notificação inválido.' using errcode='23514';
  end if;
  if tg_op='UPDATE' and (new.user_id<>old.user_id or new.endpoint<>old.endpoint) then
    raise exception 'Dono e endpoint da inscrição são imutáveis.' using errcode='23514';
  end if;
  new.atualizado_em:=now();
  return new;
end;
$$;
create trigger health365_push_valid before insert or update on public.push_subscriptions
for each row execute function health365_private.validate_push();

create function health365_private.finish_activity(p_atividade_id uuid,p_fim timestamptz,p_distancia_metros numeric,p_data date)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_uid uuid:=auth.uid(); v_activity public.atividades%rowtype;
  v_zone text; v_seconds integer; v_minutes integer;
begin
  if v_uid is null then raise exception 'Autenticação obrigatória.' using errcode='42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text,365));
  select * into v_activity from public.atividades where id=p_atividade_id and user_id=v_uid for update;
  if not found then raise exception 'Atividade não encontrada para esta conta.' using errcode='42501'; end if;
  if v_activity.status='concluida' then
    return jsonb_build_object('activityId',v_activity.id,'alreadyCompleted',true,
      'exerciseMinutesAdded',v_activity.credito_minutos,'creditedDate',v_activity.credito_data);
  end if;
  if v_activity.status<>'em_andamento' then raise exception 'Atividade não pode ser concluída neste estado.' using errcode='23514'; end if;
  select timezone into v_zone from public.profiles where id=v_uid and perfil_completo;
  if v_zone is null then raise exception 'Perfil completo obrigatório.' using errcode='23514'; end if;
  if p_fim is null or not isfinite(p_fim) or p_fim<v_activity.inicio or p_fim>now()+interval '5 minutes'
     or p_fim-v_activity.inicio>interval '24 hours' then
    raise exception 'Duração inválida: permitido de zero a 24 horas; confira o relógio do dispositivo.' using errcode='23514';
  end if;
  if p_distancia_metros is null or not(p_distancia_metros between 0 and 1000000) then
    raise exception 'Distância inválida.' using errcode='23514';
  end if;
  if p_data is null or not isfinite(p_data) or p_data<>(v_activity.inicio at time zone v_zone)::date
     or p_data>(now() at time zone v_zone)::date then
    raise exception 'Dia da atividade difere do início no fuso do perfil.' using errcode='23514';
  end if;
  v_seconds:=floor(extract(epoch from p_fim-v_activity.inicio))::integer;
  v_minutes:=floor(v_seconds::numeric/60)::integer;
  if v_seconds=0 and p_distancia_metros>0 then raise exception 'Distância com duração zero.' using errcode='23514'; end if;
  -- UPSERT atômico. Se o total ultrapassar 1440, a constraint desfaz TUDO.
  insert into public.metricas_diarias(user_id,data,atividade_fisica_minutos)
    values(v_uid,p_data,v_minutes)
    on conflict(user_id,data) do update set
      atividade_fisica_minutos=public.metricas_diarias.atividade_fisica_minutos+excluded.atividade_fisica_minutos;
  update public.atividades set fim=p_fim, status='concluida',duracao_segundos=v_seconds,
    distancia_metros=round(p_distancia_metros,2),credito_data=p_data,credito_minutos=v_minutes,
    ritmo_medio_seg_km=case when p_distancia_metros>0 then round(v_seconds*1000/p_distancia_metros,2) end,
    velocidade_media_kmh=case when v_seconds>0 then round(p_distancia_metros*3.6/v_seconds,2) else 0 end
    where id=v_activity.id;
  return jsonb_build_object('activityId',v_activity.id,'alreadyCompleted',false,
    'exerciseMinutesAdded',v_minutes,'creditedDate',p_data);
end;
$$;

create function health365_private.sync_my_streak(p_date date) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_uid uuid:=auth.uid(); v_today date; v_current integer; v_longest integer; v_last date;
  v_day public.streak_days%rowtype;
begin
  if v_uid is null then raise exception 'Autenticação obrigatória.' using errcode='42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text,365));
  select (now() at time zone timezone)::date into v_today from public.profiles where id=v_uid and perfil_completo;
  if v_today is null then raise exception 'Perfil completo obrigatório.' using errcode='23514'; end if;
  if p_date is null or not isfinite(p_date) or p_date>v_today then raise exception 'Dia inválido para streak.' using errcode='23514'; end if;

  -- Recalcula a fonte inteira do usuário. Nunca incrementa contadores às cegas.
  with progress as (
    select m.data,
      least(1,m.horas_sono/m.meta_sono_dia) as sono,
      case when m.refeicoes_total>0 then least(1,100*m.refeicoes_saudaveis::numeric/m.refeicoes_total/m.meta_alimentacao_dia) else 0 end as alimentacao,
      least(1,m.atividade_fisica_minutos::numeric/m.meta_exercicio_dia) as exercicio,
      least(1,m.agua_ml::numeric/m.meta_agua_ml_dia) as agua
    from public.metricas_diarias m where m.user_id=v_uid and m.data<=v_today
  ), scored as (
    select *, (sono>=0.7)::int+(alimentacao>=0.7)::int+(exercicio>=0.7)::int+(agua>=0.7)::int as goals from progress
  )
  insert into public.streak_days(user_id,data,goals_met,success,progress)
    select v_uid,data,goals,goals>=2,jsonb_build_object('sono',sono,'alimentacao',alimentacao,'exercicio',exercicio,'agua',agua) from scored
    on conflict(user_id,data) do update set goals_met=excluded.goals_met,success=excluded.success,
      progress=excluded.progress,atualizado_em=now();

  update public.streak_days d set goals_met=0,success=false,
    progress='{"sono":0,"alimentacao":0,"exercicio":0,"agua":0}',atualizado_em=now()
    where d.user_id=v_uid and not exists(select 1 from public.metricas_diarias m where m.user_id=v_uid and m.data=d.data);
  insert into public.streak_days(user_id,data,goals_met,success,progress)
    values(v_uid,p_date,0,false,'{"sono":0,"alimentacao":0,"exercicio":0,"agua":0}')
    on conflict(user_id,data) do nothing;

  with numbered as (
    select data, data-row_number() over(order by data)::integer as island
    from public.streak_days where user_id=v_uid and success and data<=v_today
  ), runs as (select count(*)::integer as days,max(data) as last_day from numbered group by island)
  select coalesce(max(days) filter(where last_day>=v_today-1),0),coalesce(max(days),0),max(last_day)
    into v_current,v_longest,v_last from runs;
  update public.streaks set current_streak=v_current,longest_streak=v_longest,
    last_success_date=v_last,atualizado_em=now() where user_id=v_uid;
  select * into v_day from public.streak_days where user_id=v_uid and data=p_date;
  return jsonb_build_object('success',v_day.success,'goalsMet',v_day.goals_met,'currentStreak',v_current,
    'longestStreak',v_longest,'progress',v_day.progress);
end;
$$;

-- Somente estas duas fachadas invoker são expostas pela Data API.
create function public.finish_activity(p_atividade_id uuid,p_fim timestamptz,p_distancia_metros numeric,p_data date)
returns jsonb language sql security invoker set search_path='' as $$
  select health365_private.finish_activity(p_atividade_id,p_fim,p_distancia_metros,p_data);
$$;
create function public.sync_my_streak(p_date date) returns jsonb
language sql security invoker set search_path='' as $$ select health365_private.sync_my_streak(p_date); $$;

alter table public.profiles enable row level security;
alter table public.metricas_diarias enable row level security;
alter table public.streaks enable row level security;
alter table public.streak_days enable row level security;
alter table public.atividades enable row level security;
alter table public.atividade_pontos enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.contact_messages enable row level security;

-- Grants explícitos; não depender da configuração de autoexposição do Supabase.
grant usage on schema public to anon,authenticated,service_role;
revoke all on public.profiles,public.metricas_diarias,public.streaks,public.streak_days,
  public.atividades,public.atividade_pontos,public.push_subscriptions,public.contact_messages from public,anon,authenticated;
grant select on public.profiles,public.metricas_diarias,public.streaks,public.streak_days,
  public.atividades,public.atividade_pontos,public.push_subscriptions to authenticated;
grant insert(id,nome,data_nascimento,genero,altura,peso,meta_sono,meta_alimentacao,meta_exercicio_minutos,
  meta_agua_ml,tipo_sanguineo,cidade,bio,foto_url,perfil_completo),
  update(id,nome,data_nascimento,genero,altura,peso,meta_sono,meta_alimentacao,meta_exercicio_minutos,
  meta_agua_ml,tipo_sanguineo,cidade,bio,foto_url,perfil_completo) on public.profiles to authenticated;
-- timezone fica administrado nesta fase; não há seletor de fuso no frontend atual.
grant insert(user_id,data,horas_sono,qualidade_sono,refeicoes_saudaveis,refeicoes_total,atividade_fisica_minutos,agua_ml),
  update(user_id,data,horas_sono,qualidade_sono,refeicoes_saudaveis,refeicoes_total,atividade_fisica_minutos,agua_ml)
  on public.metricas_diarias to authenticated;
grant insert(user_id,tipo,inicio) on public.atividades to authenticated;
grant insert(atividade_id,user_id,registrado_em,latitude,longitude,precisao_metros,altitude_metros,velocidade_ms)
  on public.atividade_pontos to authenticated;
revoke all on sequence public.atividade_pontos_id_seq from public,anon,authenticated;
grant usage on sequence public.atividade_pontos_id_seq to authenticated,service_role;
grant insert(user_id,endpoint,p256dh,auth,reminder_time,timezone,enabled),
  update(user_id,endpoint,p256dh,auth,reminder_time,timezone,enabled),delete on public.push_subscriptions to authenticated;
-- Contato público passa exclusivamente pelo endpoint com verificação humana.
-- Não conceder INSERT nem em colunas: isso contornaria o controle de abuso.
grant select,insert,update,delete on public.profiles,public.metricas_diarias,public.streaks,public.streak_days,
  public.atividades,public.atividade_pontos,public.push_subscriptions,public.contact_messages to service_role;

create policy health365_profiles_select on public.profiles for select to authenticated using(id=(select auth.uid()));
create policy health365_profiles_insert on public.profiles for insert to authenticated with check(id=(select auth.uid()));
create policy health365_profiles_update on public.profiles for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));
create policy health365_metrics_select on public.metricas_diarias for select to authenticated using(user_id=(select auth.uid()));
create policy health365_metrics_insert on public.metricas_diarias for insert to authenticated with check(user_id=(select auth.uid()));
create policy health365_metrics_update on public.metricas_diarias for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy health365_streaks_select on public.streaks for select to authenticated using(user_id=(select auth.uid()));
create policy health365_streak_days_select on public.streak_days for select to authenticated using(user_id=(select auth.uid()));
create policy health365_activities_select on public.atividades for select to authenticated using(user_id=(select auth.uid()));
create policy health365_activities_insert on public.atividades for insert to authenticated with check(user_id=(select auth.uid()));
create policy health365_points_select on public.atividade_pontos for select to authenticated using(user_id=(select auth.uid()));
create policy health365_points_insert on public.atividade_pontos for insert to authenticated with check(user_id=(select auth.uid()));
create policy health365_push_select on public.push_subscriptions for select to authenticated using(user_id=(select auth.uid()));
create policy health365_push_insert on public.push_subscriptions for insert to authenticated with check(user_id=(select auth.uid()));
create policy health365_push_update on public.push_subscriptions for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy health365_push_delete on public.push_subscriptions for delete to authenticated using(user_id=(select auth.uid()));
-- contact_messages: sem políticas de cliente; somente backend autorizado.

-- O schema interno NÃO deve ser adicionado aos schemas expostos na Data API.
revoke all on all functions in schema health365_private from public,anon,authenticated,service_role;
grant usage on schema health365_private to authenticated;
grant execute on function health365_private.finish_activity(uuid,timestamptz,numeric,date),
  health365_private.sync_my_streak(date) to authenticated;
revoke all on function public.finish_activity(uuid,timestamptz,numeric,date),public.sync_my_streak(date)
  from public,anon,authenticated,service_role;
grant execute on function public.finish_activity(uuid,timestamptz,numeric,date),public.sync_my_streak(date) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('avatars','avatars',true,5242880,array['image/jpeg','image/png','image/webp']);
-- Público por URL; metadados/escritas exigem pasta própria E perfil ainda existente.
-- Tokens já emitidos podem sobreviver à exclusão do usuário até expirarem.
create policy health365_avatars_select on storage.objects for select to authenticated
  using(bucket_id='avatars' and split_part(name,'/',1)=(select auth.uid())::text
    and exists(select 1 from public.profiles where id=(select auth.uid())));
create policy health365_avatars_insert on storage.objects for insert to authenticated
  with check(bucket_id='avatars' and name ~ ('^'||(select auth.uid())::text||'/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|jpeg|png|webp)$')
    and exists(select 1 from public.profiles where id=(select auth.uid())));
create policy health365_avatars_update on storage.objects for update to authenticated
  using(bucket_id='avatars' and split_part(name,'/',1)=(select auth.uid())::text
    and exists(select 1 from public.profiles where id=(select auth.uid())))
  with check(bucket_id='avatars' and name ~ ('^'||(select auth.uid())::text||'/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|jpeg|png|webp)$')
    and exists(select 1 from public.profiles where id=(select auth.uid())));
create policy health365_avatars_delete on storage.objects for delete to authenticated
  using(bucket_id='avatars' and split_part(name,'/',1)=(select auth.uid())::text
    and exists(select 1 from public.profiles where id=(select auth.uid())));

notify pgrst,'reload schema';

-- Resumo da instalação no SQL Editor. Esperado: 8 e true; COMMIT ao final confirma.
select 'Health365: estrutura instalada; executar conferência e testes de integração' as resultado,
  count(*)::integer as tabelas,bool_and(c.relrowsecurity) as rls_ativo_em_todas,
  array_agg(c.relname::text order by c.relname) as nomes
from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r'
  and c.relname in ('profiles','metricas_diarias','streaks','streak_days',
    'atividades','atividade_pontos','push_subscriptions','contact_messages');
commit;
