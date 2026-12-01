alter table public.profiles
  drop constraint if exists profiles_complete;

alter table public.profiles
  add constraint profiles_complete check (
    not perfil_completo or (
      length(nome) >= 2
      and data_nascimento is not null
      and genero is not null
    )
  );
