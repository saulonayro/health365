-- Extensão aditiva: um plano por usuário/dia da semana. Não credita minutos ou sequência.
-- Aplicar somente no projeto Health365 qvlrehdgsdlpgjyhllbc, após autorização.
begin;
create function public.health365_valid_workout(items jsonb, kind text, rest boolean)
returns boolean language plpgsql immutable security invoker set search_path = '' as $$
declare item jsonb; field text; amount numeric;
begin
  if items is null or jsonb_typeof(items) <> 'array' then return false; end if;
  if rest then return jsonb_array_length(items) = 0; end if;
  if jsonb_array_length(items) not between 1 and 30 then return false; end if;
  for item in select value from jsonb_array_elements(items) loop
    if jsonb_typeof(item) <> 'object' or not (item ?& array['nome','series','repeticoes'])
      or (item - 'nome' - 'series' - 'repeticoes') <> '{}'::jsonb
      or jsonb_typeof(item->'nome') <> 'string'
      or length(btrim(item->>'nome')) not between 2 and 120 then return false; end if;
    foreach field in array array['series','repeticoes'] loop
      if item->field = 'null'::jsonb and kind = 'outro' then continue; end if;
      if jsonb_typeof(item->field) <> 'number' then return false; end if;
      amount := (item->>field)::numeric;
      if amount <> trunc(amount) or amount < 1 or amount > (case when field = 'series' then 50 else 1000 end) then return false; end if;
    end loop;
  end loop;
  return true;
exception when others then return false;
end;
$$;
revoke all on function public.health365_valid_workout(jsonb,text,boolean) from public, anon;
grant execute on function public.health365_valid_workout(jsonb,text,boolean) to authenticated;

create table public.treinos_semanais (
  user_id uuid not null references auth.users(id) on delete cascade,
  dia_semana smallint not null check (dia_semana between 0 and 6),
  titulo text not null check (length(btrim(titulo)) between 2 and 80),
  tipo text not null check (tipo in ('academia','outro')),
  descanso boolean not null default false,
  exercicios jsonb not null default '[]'::jsonb,
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  primary key (user_id,dia_semana),
  constraint workout_fields_valid check (public.health365_valid_workout(exercicios,tipo,descanso))
);
create function public.health365_workout_stamp() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := clock_timestamp();
  return new;
end;
$$;
revoke all on function public.health365_workout_stamp() from public, anon, authenticated;
create trigger workout_stamp before update on public.treinos_semanais
for each row execute function public.health365_workout_stamp();
alter table public.treinos_semanais enable row level security;
revoke all on public.treinos_semanais from public, anon, authenticated;
grant select on public.treinos_semanais to authenticated;
grant insert (user_id,dia_semana,titulo,tipo,descanso,exercicios) on public.treinos_semanais to authenticated;
grant update (titulo,tipo,descanso,exercicios) on public.treinos_semanais to authenticated;
create policy workout_read on public.treinos_semanais for select to authenticated
using ((select auth.uid()) = user_id);
create policy workout_insert on public.treinos_semanais for insert to authenticated
with check ((select auth.uid()) = user_id);
create policy workout_update on public.treinos_semanais for update to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
commit;
