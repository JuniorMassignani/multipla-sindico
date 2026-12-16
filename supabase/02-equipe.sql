-- Múltipla Síndico: equipe com aprovação (contas novas só veem dados depois de aprovadas)

create table if not exists public.equipe (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  nome text,
  aprovado boolean not null default false,
  admin boolean not null default false,
  created_at timestamptz not null default now()
);

-- Toda conta criada entra na equipe como "aguardando". A primeira conta vira admin aprovada.
create or replace function public.nova_conta() returns trigger
language plpgsql security definer set search_path = public as $$
declare primeiro boolean;
begin
  select not exists (select 1 from public.equipe) into primeiro;
  insert into public.equipe (user_id, email, aprovado, admin)
  values (new.id, new.email, primeiro, primeiro)
  on conflict (user_id) do nothing;
  return new;
end $$;

drop trigger if exists nova_conta on auth.users;
create trigger nova_conta after insert on auth.users
for each row execute function public.nova_conta();

-- Contas que já existiam antes deste script
insert into public.equipe (user_id, email, aprovado, admin)
select id, email, false, false from auth.users
on conflict (user_id) do nothing;

create or replace function public.aprovado() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.equipe where user_id = auth.uid() and aprovado)
$$;

create or replace function public.sou_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.equipe where user_id = auth.uid() and aprovado and admin)
$$;

alter table public.equipe enable row level security;
drop policy if exists ver on public.equipe;
drop policy if exists admin_altera on public.equipe;
create policy ver on public.equipe for select to authenticated using (user_id = auth.uid() or public.sou_admin());
create policy admin_altera on public.equipe for update to authenticated using (public.sou_admin()) with check (public.sou_admin());
revoke all on public.equipe from anon;
grant select, update (aprovado, admin, nome) on public.equipe to authenticated;

-- Dados e fotos: só equipe aprovada
do $$
declare t text;
begin
  foreach t in array array['condominios','apartamentos','manutencoes','leituras'] loop
    execute format('drop policy if exists equipe on public.%I', t);
    execute format('create policy equipe on public.%I for all to authenticated using (public.aprovado()) with check (public.aprovado())', t);
  end loop;
end $$;

drop policy if exists "equipe fotos ler" on storage.objects;
drop policy if exists "equipe fotos enviar" on storage.objects;
create policy "equipe fotos ler" on storage.objects for select to authenticated using (bucket_id = 'fotos' and public.aprovado());
create policy "equipe fotos enviar" on storage.objects for insert to authenticated with check (bucket_id = 'fotos' and public.aprovado());
