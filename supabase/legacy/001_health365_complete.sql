-- Health365: schema completo para Supabase/Postgres.
-- Execute no SQL Editor de um projeto novo ou existente.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    nome text not null default '',
    data_nascimento date,
    genero text check (genero is null or genero in ('masculino', 'feminino', 'outro', 'prefiro_nao_dizer')),
    altura smallint check (altura is null or altura between 100 and 250),
    peso numeric(5,2) check (peso is null or peso between 30 and 300),
    meta_sono numeric(3,1) not null default 8 check (meta_sono between 4 and 12),
    meta_alimentacao smallint not null default 90 check (meta_alimentacao between 1 and 100),
    meta_exercicio_minutos smallint not null default 30 check (meta_exercicio_minutos between 1 and 600),
    meta_social smallint not null default 3 check (meta_social between 0 and 50),
    tipo_sanguineo text check (tipo_sanguineo is null or tipo_sanguineo in ('a_plus','a_minus','b_plus','b_minus','ab_plus','ab_minus','o_plus','o_minus')),
    cidade text,
    bio text check (bio is null or length(bio) <= 1000),
    foto_url text,
    perfil_completo boolean not null default false,
    criado_em timestamptz not null default now(),
    atualizado_em timestamptz not null default now()
);

-- Compatibilidade com a versão original do projeto, que já podia ter as
-- tabelas profiles e metricas_diarias criadas manualmente.
alter table public.profiles add column if not exists meta_exercicio_minutos smallint not null default 30;
alter table public.profiles add column if not exists criado_em timestamptz not null default now();
alter table public.profiles add column if not exists atualizado_em timestamptz not null default now();

create table if not exists public.metricas_diarias (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    data date not null default current_date,
    horas_sono numeric(3,1) not null default 0 check (horas_sono between 0 and 24),
    qualidade_sono smallint not null default 0 check (qualidade_sono between 0 and 5),
    refeicoes_saudaveis smallint not null default 0 check (refeicoes_saudaveis between 0 and 20),
    refeicoes_total smallint not null default 0 check (refeicoes_total between 0 and 20),
    atividade_fisica_minutos integer not null default 0 check (atividade_fisica_minutos between 0 and 1440),
    interacoes_sociais smallint not null default 0 check (interacoes_sociais between 0 and 100),
    criado_em timestamptz not null default now(),
    atualizado_em timestamptz not null default now(),
    constraint metricas_refeicoes_validas check (refeicoes_saudaveis <= refeicoes_total),
    constraint metricas_usuario_data_unique unique (user_id, data)
);

alter table public.metricas_diarias add column if not exists id uuid default gen_random_uuid();
alter table public.metricas_diarias add column if not exists criado_em timestamptz not null default now();
alter table public.metricas_diarias add column if not exists atualizado_em timestamptz not null default now();

create unique index if not exists metricas_diarias_user_data_unique_idx
    on public.metricas_diarias (user_id, data);

create index if not exists metricas_diarias_user_data_idx
    on public.metricas_diarias (user_id, data desc);

create table if not exists public.streaks (
    user_id uuid primary key references auth.users(id) on delete cascade,
    current_streak integer not null default 0 check (current_streak >= 0),
    longest_streak integer not null default 0 check (longest_streak >= 0),
    last_success_date date,
    atualizado_em timestamptz not null default now()
);

create table if not exists public.streak_days (
    user_id uuid not null references auth.users(id) on delete cascade,
    data date not null,
    goals_met smallint not null default 0 check (goals_met between 0 and 4),
    success boolean not null default false,
    progress jsonb not null default '{}'::jsonb,
    atualizado_em timestamptz not null default now(),
    primary key (user_id, data)
);

create table if not exists public.push_subscriptions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    endpoint text not null unique,
    p256dh text not null,
    auth text not null,
    reminder_time time not null default '20:00',
    timezone text not null default 'America/Sao_Paulo',
    enabled boolean not null default true,
    last_notified_date date,
    criado_em timestamptz not null default now(),
    atualizado_em timestamptz not null default now()
);

create index if not exists push_subscriptions_due_idx
    on public.push_subscriptions (enabled, reminder_time);

create index if not exists push_subscriptions_user_id_idx
    on public.push_subscriptions (user_id);

create table if not exists public.atividades (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    tipo text not null check (tipo in ('caminhada', 'corrida')),
    inicio timestamptz not null,
    fim timestamptz,
    duracao_segundos integer not null default 0 check (duracao_segundos >= 0),
    distancia_metros numeric(10,2) not null default 0 check (distancia_metros >= 0),
    ritmo_medio_seg_km numeric(10,2) check (ritmo_medio_seg_km is null or ritmo_medio_seg_km >= 0),
    velocidade_media_kmh numeric(7,2) check (velocidade_media_kmh is null or velocidade_media_kmh >= 0),
    status text not null default 'em_andamento' check (status in ('em_andamento', 'concluida', 'cancelada')),
    criado_em timestamptz not null default now(),
    atualizado_em timestamptz not null default now()
);

create index if not exists atividades_user_inicio_idx
    on public.atividades (user_id, inicio desc);

create table if not exists public.atividade_pontos (
    id bigint generated by default as identity primary key,
    atividade_id uuid not null references public.atividades(id) on delete cascade,
    user_id uuid not null references auth.users(id) on delete cascade,
    registrado_em timestamptz not null,
    latitude double precision not null check (latitude between -90 and 90),
    longitude double precision not null check (longitude between -180 and 180),
    precisao_metros numeric(8,2) check (precisao_metros is null or precisao_metros >= 0),
    altitude_metros numeric(9,2),
    velocidade_ms numeric(8,3) check (velocidade_ms is null or velocidade_ms >= 0)
);

create index if not exists atividade_pontos_atividade_tempo_idx
    on public.atividade_pontos (atividade_id, registrado_em);

create index if not exists atividade_pontos_user_id_idx
    on public.atividade_pontos (user_id);

create table if not exists public.contact_messages (
    id uuid primary key default gen_random_uuid(),
    user_id uuid references auth.users(id) on delete set null,
    nome text not null check (length(trim(nome)) between 2 and 120),
    email text not null check (email ~* '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$'),
    mensagem text not null check (length(trim(mensagem)) between 10 and 5000),
    status text not null default 'novo' check (status in ('novo', 'lido', 'respondido', 'arquivado')),
    criado_em timestamptz not null default now()
);

create index if not exists contact_messages_user_id_idx
    on public.contact_messages (user_id)
    where user_id is not null;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.atualizado_em = now();
    return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists metricas_set_updated_at on public.metricas_diarias;
create trigger metricas_set_updated_at before update on public.metricas_diarias
for each row execute function public.set_updated_at();

drop trigger if exists atividades_set_updated_at on public.atividades;
create trigger atividades_set_updated_at before update on public.atividades
for each row execute function public.set_updated_at();

drop trigger if exists push_subscriptions_set_updated_at on public.push_subscriptions;
create trigger push_subscriptions_set_updated_at before update on public.push_subscriptions
for each row execute function public.set_updated_at();

revoke execute on function public.set_updated_at() from public, anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
    insert into public.profiles (id, nome)
    values (new.id, coalesce(new.raw_user_meta_data ->> 'nome', ''))
    on conflict (id) do nothing;

    insert into public.streaks (user_id)
    values (new.id)
    on conflict (user_id) do nothing;
    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Função usada apenas pelo trigger. Não deve ser um endpoint público da API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Migra usuários existentes com segurança.
insert into public.profiles (id, nome)
select id, coalesce(raw_user_meta_data ->> 'nome', '') from auth.users
on conflict (id) do nothing;

insert into public.streaks (user_id)
select id from auth.users
on conflict (user_id) do nothing;

create or replace function public.sync_my_streak(p_date date default current_date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_user_id uuid := auth.uid();
    v_profile public.profiles%rowtype;
    v_metric public.metricas_diarias%rowtype;
    v_streak public.streaks%rowtype;
    v_sleep numeric := 0;
    v_food numeric := 0;
    v_exercise numeric := 0;
    v_social numeric := 0;
    v_goals smallint := 0;
    v_success boolean := false;
    v_current integer := 0;
    v_longest integer := 0;
begin
    if v_user_id is null then raise exception 'not authenticated'; end if;

    select * into v_profile from public.profiles where id = v_user_id;
    select * into v_metric from public.metricas_diarias where user_id = v_user_id and data = p_date;
    select * into v_streak from public.streaks where user_id = v_user_id;

    if v_metric.id is not null then
        v_sleep := least(1, v_metric.horas_sono / greatest(v_profile.meta_sono, 1));
        v_food := case when v_metric.refeicoes_total > 0
            then least(1, (v_metric.refeicoes_saudaveis::numeric / v_metric.refeicoes_total) /
                greatest(v_profile.meta_alimentacao::numeric / 100, 0.01)) else 0 end;
        v_exercise := least(1, v_metric.atividade_fisica_minutos::numeric /
            greatest(v_profile.meta_exercicio_minutos, 1));
        -- A meta social é semanal; o progresso diário usa 1/7 da meta.
        v_social := case when v_profile.meta_social = 0 then 1 else
            least(1, v_metric.interacoes_sociais::numeric / greatest(v_profile.meta_social::numeric / 7, 1)) end;
    end if;

    v_goals := (v_sleep >= 0.7)::int + (v_food >= 0.7)::int +
               (v_exercise >= 0.7)::int + (v_social >= 0.7)::int;
    v_success := v_goals >= 2;

    insert into public.streak_days (user_id, data, goals_met, success, progress)
    values (v_user_id, p_date, v_goals, v_success,
        jsonb_build_object('sono', v_sleep, 'alimentacao', v_food, 'exercicio', v_exercise, 'social', v_social))
    on conflict (user_id, data) do update set
        goals_met = excluded.goals_met,
        success = excluded.success,
        progress = excluded.progress,
        atualizado_em = now();

    if v_success then
        if v_streak.last_success_date = p_date then
            v_current := v_streak.current_streak;
        elsif v_streak.last_success_date = p_date - 1 then
            v_current := v_streak.current_streak + 1;
        else
            v_current := 1;
        end if;
        v_longest := greatest(v_streak.longest_streak, v_current);

        insert into public.streaks (user_id, current_streak, longest_streak, last_success_date)
        values (v_user_id, v_current, v_longest, p_date)
        on conflict (user_id) do update set
            current_streak = excluded.current_streak,
            longest_streak = excluded.longest_streak,
            last_success_date = excluded.last_success_date,
            atualizado_em = now();
    else
        v_current := coalesce(v_streak.current_streak, 0);
        v_longest := coalesce(v_streak.longest_streak, 0);
    end if;

    return jsonb_build_object(
        'success', v_success,
        'goalsMet', v_goals,
        'currentStreak', v_current,
        'longestStreak', v_longest,
        'progress', jsonb_build_object('sono', v_sleep, 'alimentacao', v_food, 'exercicio', v_exercise, 'social', v_social)
    );
end;
$$;

revoke all on function public.sync_my_streak(date) from public, anon;
grant execute on function public.sync_my_streak(date) to authenticated, service_role;

alter table public.profiles enable row level security;
alter table public.metricas_diarias enable row level security;
alter table public.streaks enable row level security;
alter table public.streak_days enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.atividades enable row level security;
alter table public.atividade_pontos enable row level security;
alter table public.contact_messages enable row level security;

-- Exposição explícita e com privilégio mínimo para a Data API. RLS continua
-- sendo a camada que restringe cada usuário às próprias linhas.
grant usage on schema public to anon, authenticated, service_role;

revoke all on table public.profiles from anon, authenticated;
revoke all on table public.metricas_diarias from anon, authenticated;
revoke all on table public.streaks from anon, authenticated;
revoke all on table public.streak_days from anon, authenticated;
revoke all on table public.push_subscriptions from anon, authenticated;
revoke all on table public.atividades from anon, authenticated;
revoke all on table public.atividade_pontos from anon, authenticated;
revoke all on table public.contact_messages from anon, authenticated;

grant select, insert, update on table public.profiles to authenticated;
grant select, insert, update on table public.metricas_diarias to authenticated;
grant select on table public.streaks to authenticated;
grant select on table public.streak_days to authenticated;
grant select, insert, update, delete on table public.push_subscriptions to authenticated;
grant select, insert, update on table public.atividades to authenticated;
grant select, insert on table public.atividade_pontos to authenticated;
grant select, insert on table public.contact_messages to authenticated;
grant insert on table public.contact_messages to anon;

grant select, insert, update, delete on table
    public.profiles,
    public.metricas_diarias,
    public.streaks,
    public.streak_days,
    public.push_subscriptions,
    public.atividades,
    public.atividade_pontos,
    public.contact_messages
to service_role;

grant usage, select on sequence public.atividade_pontos_id_seq
to authenticated, service_role;

drop policy if exists profiles_own_all on public.profiles;
drop policy if exists profiles_own_select on public.profiles;
drop policy if exists profiles_own_insert on public.profiles;
drop policy if exists profiles_own_update on public.profiles;
create policy profiles_own_select on public.profiles for select to authenticated
using ((select auth.uid()) = id);
create policy profiles_own_insert on public.profiles for insert to authenticated
with check ((select auth.uid()) = id);
create policy profiles_own_update on public.profiles for update to authenticated
using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

drop policy if exists metrics_own_all on public.metricas_diarias;
create policy metrics_own_all on public.metricas_diarias for all to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists streaks_own_all on public.streaks;
drop policy if exists streaks_own_select on public.streaks;
create policy streaks_own_select on public.streaks for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists streak_days_own_all on public.streak_days;
drop policy if exists streak_days_own_select on public.streak_days;
create policy streak_days_own_select on public.streak_days for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists push_subscriptions_own_all on public.push_subscriptions;
create policy push_subscriptions_own_all on public.push_subscriptions for all to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists activities_own_all on public.atividades;
create policy activities_own_all on public.atividades for all to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists activity_points_own_all on public.atividade_pontos;
create policy activity_points_own_all on public.atividade_pontos for all to authenticated
using ((select auth.uid()) = user_id) with check (
    (select auth.uid()) = user_id and exists (
        select 1 from public.atividades a where a.id = atividade_id and a.user_id = (select auth.uid())
    )
);

drop policy if exists contact_insert_anyone on public.contact_messages;
create policy contact_insert_anyone on public.contact_messages for insert to anon, authenticated
with check (user_id is null or user_id = (select auth.uid()));

drop policy if exists contact_read_own on public.contact_messages;
create policy contact_read_own on public.contact_messages for select to authenticated
using (user_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
    public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists avatars_public_read on storage.objects;
create policy avatars_public_read on storage.objects for select to public
using (bucket_id = 'avatars');

drop policy if exists avatars_own_insert on storage.objects;
create policy avatars_own_insert on storage.objects for insert to authenticated
with check (bucket_id = 'avatars' and split_part(name, '/', 1) = (select auth.uid())::text);

drop policy if exists avatars_own_update on storage.objects;
create policy avatars_own_update on storage.objects for update to authenticated
using (bucket_id = 'avatars' and split_part(name, '/', 1) = (select auth.uid())::text)
with check (bucket_id = 'avatars' and split_part(name, '/', 1) = (select auth.uid())::text);

drop policy if exists avatars_own_delete on storage.objects;
create policy avatars_own_delete on storage.objects for delete to authenticated
using (bucket_id = 'avatars' and split_part(name, '/', 1) = (select auth.uid())::text);
