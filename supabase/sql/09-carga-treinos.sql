-- Extensão aditiva; somente Health365 qvlrehdgsdlpgjyhllbc.
-- Carga é anotação do usuário. Registros/modelos antigos sem carga permanecem válidos.
begin;
create or replace function public.health365_valid_workout(items jsonb, kind text, rest boolean)
returns boolean language plpgsql immutable security invoker set search_path = '' as $$
declare item jsonb; field text; amount numeric;
begin
  if items is null or jsonb_typeof(items) <> 'array' then return false; end if;
  if rest then return jsonb_array_length(items) = 0; end if;
  if jsonb_array_length(items) not between 1 and 30 then return false; end if;
  for item in select value from jsonb_array_elements(items) loop
    if jsonb_typeof(item) <> 'object' or not (item ?& array['nome','series','repeticoes'])
      or (item - 'nome' - 'series' - 'repeticoes' - 'carga_kg') <> '{}'::jsonb
      or jsonb_typeof(item->'nome') <> 'string'
      or length(btrim(item->>'nome')) not between 2 and 120 then return false; end if;
    foreach field in array array['series','repeticoes'] loop
      if item->field = 'null'::jsonb and kind = 'outro' then continue; end if;
      if jsonb_typeof(item->field) <> 'number' then return false; end if;
      amount := (item->>field)::numeric;
      if amount <> trunc(amount) or amount < 1 or amount > (case when field = 'series' then 50 else 1000 end) then return false; end if;
    end loop;
    if item ? 'carga_kg' and item->'carga_kg' <> 'null'::jsonb then
      if jsonb_typeof(item->'carga_kg') <> 'number' then return false; end if;
      amount := (item->>'carga_kg')::numeric;
      if amount < 0 or amount > 1000 or amount <> round(amount,2) then return false; end if;
    end if;
  end loop;
  return true;
exception when others then return false;
end;
$$;
create or replace function public.health365_workout_stamp() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  -- Clientes antigos removem campos desconhecidos ao editar. Não perder cargas silenciosamente.
  if not new.descanso and exists(select 1 from jsonb_array_elements(old.exercicios) e where e->'carga_kg' is not null and e->'carga_kg' <> 'null'::jsonb)
    and exists(select 1 from jsonb_array_elements(new.exercicios) e where not (e ? 'carga_kg')) then
    raise exception 'Atualize o aplicativo para editar um treino com cargas.' using errcode = 'P0001';
  end if;
  new.revision := old.revision + 1;
  new.updated_at := clock_timestamp();
  return new;
end;
$$;
commit;
