-- Perfis de acesso, Empresa/condomínio de cada pessoa e permissão para delegar.
-- Pode rodar mais de uma vez. Quem já estava aprovado continua com o acesso que tinha até receber um perfil.
--
-- Adm Master   = equipe.admin: vê tudo, cria perfis e escolhe outros Adm Master.
-- Perfil       = abas + condomínios (todos, só o local da pessoa, ou uma lista).
-- equipe.condos = escolha feita só para a pessoa; quando preenchida, vale no lugar da do perfil.
-- equipe.gestor = "Permitir que dê permissões": cuida do acesso de quem é do mesmo local, sem passar do próprio.

create table if not exists public.perfis (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 60),
  fixo text unique check (fixo in ('administrador','sindico','colaborador')),
  abas text[] not null check (cardinality(abas) > 0 and abas <@ array['cad','man','relm','lei','rell']),
  condos_modo text not null default 'local' check (condos_modo in ('todos','local','lista')),
  condos uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  check (condos_modo <> 'lista' or cardinality(condos) > 0)
);
create unique index if not exists perfis_nome on public.perfis (lower(trim(nome)));
insert into public.perfis (nome, fixo, abas) values
  ('Administrador', 'administrador', '{cad,man,relm,lei,rell}'),
  ('Síndico', 'sindico', '{man,relm,rell}'),
  ('Colaborador', 'colaborador', '{man,lei}')
on conflict do nothing;

alter table public.equipe add column if not exists perfil_id uuid references public.perfis(id);
alter table public.equipe add column if not exists local_id uuid references public.condominios(id);
alter table public.equipe add column if not exists gestor boolean not null default false;

-- Condomínios que a pessoa vê: null = todos
create or replace function public.condos_de(u uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select case
    when e.admin then null
    when e.condos is not null or e.perfil_id is null then e.condos
    when p.condos_modo = 'todos' then null
    when p.condos_modo = 'lista' then p.condos
    else array_remove(array[e.local_id], null) end
  from public.equipe e left join public.perfis p on p.id = e.perfil_id where e.user_id = u
$$;
revoke all on function public.condos_de(uuid) from public, anon, authenticated;

create or replace function public.pode_condo(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.equipe e cross join lateral (select public.condos_de(e.user_id) as c offset 0) v
    where e.user_id = auth.uid() and e.aprovado and (v.c is null or cid = any(v.c)))
$$;

-- A pessoa logada pode dar permissões a quem é deste local?
create or replace function public.gestor_de(l uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.equipe
    where user_id = auth.uid() and aprovado and gestor and perfil_id is not null and local_id = l)
$$;
create or replace function public.sou_gestor() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.equipe where user_id = auth.uid() and aprovado and gestor and perfil_id is not null)
$$;
revoke all on function public.gestor_de(uuid), public.sou_gestor() from public, anon;
grant execute on function public.gestor_de(uuid), public.sou_gestor() to authenticated;

drop policy if exists ver on public.equipe;
create policy ver on public.equipe for select to authenticated
  using (user_id = auth.uid() or public.sou_admin() or public.gestor_de(local_id));

alter table public.perfis enable row level security;
revoke all on public.perfis from anon, authenticated;
grant select, delete on public.perfis to authenticated;
grant insert (nome, abas, condos_modo, condos), update (nome, abas, condos_modo, condos) on public.perfis to authenticated;
drop policy if exists ver on public.perfis;
drop policy if exists criar on public.perfis;
drop policy if exists alterar on public.perfis;
drop policy if exists apagar on public.perfis;
create policy ver on public.perfis for select to authenticated using (public.sou_admin() or public.sou_gestor());
create policy criar on public.perfis for insert to authenticated with check (public.sou_admin());
create policy alterar on public.perfis for update to authenticated using (public.sou_admin()) with check (public.sou_admin());
create policy apagar on public.perfis for delete to authenticated using (public.sou_admin() and fixo is null);

-- O que o app precisa saber de quem está logado, já com o perfil aplicado
create or replace function public.meu_acesso() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('aprovado', e.aprovado, 'admin', e.admin, 'nome', e.nome, 'funcao', e.funcao,
    'gestor', e.gestor and e.perfil_id is not null, 'perfil', p.nome, 'local_id', e.local_id, 'local', c.nome,
    'abas', case when e.admin then null when e.perfil_id is null then e.abas else p.abas end,
    'condos', public.condos_de(e.user_id))
  from public.equipe e left join public.perfis p on p.id = e.perfil_id left join public.condominios c on c.id = e.local_id
  where e.user_id = auth.uid()
$$;
revoke all on function public.meu_acesso() from public, anon;
grant execute on function public.meu_acesso() to authenticated;

-- Lista para o campo Empresa/condomínio: só o nome, e só para quem já tem login
create or replace function public.locais() returns table (id uuid, nome text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.nome from public.condominios c where not c.deleted and auth.uid() is not null order by c.nome
$$;
revoke all on function public.locais() from public, anon;
grant execute on function public.locais() to authenticated;

-- A própria pessoa: nome sempre; função e local só enquanto não tem perfil (depois disso eles valem acesso)
create or replace function public.salvar_meus_dados(p_nome text, p_funcao text, p_local uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sem login'; end if;
  if length(trim(coalesce(p_nome, ''))) not between 3 and 120 then raise exception 'nome invalido'; end if;
  if p_local is not null and not exists (select 1 from public.condominios where id = p_local and not deleted) then
    raise exception 'local invalido'; end if;
  update public.equipe set nome = trim(p_nome),
    funcao = case when admin or perfil_id is null then coalesce(p_funcao, funcao) else funcao end,
    local_id = case when admin or perfil_id is null then coalesce(p_local, local_id) else local_id end
  where user_id = auth.uid();
end $$;
revoke all on function public.salvar_meus_dados(text, text, uuid) from public, anon;
grant execute on function public.salvar_meus_dados(text, text, uuid) to authenticated;

-- Aprovar, bloquear ou mudar o acesso de outra pessoa
create or replace function public.definir_acesso(p_user uuid, p_aprovado boolean, p_perfil uuid, p_condos uuid[],
  p_local uuid, p_master boolean, p_gestor boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  eu public.equipe; ela public.equipe; p public.perfis; meus uuid[]; novos uuid[];
begin
  select * into eu from public.equipe where user_id = auth.uid() and aprovado;
  if not found then raise exception 'sem permissao'; end if;
  if p_user = eu.user_id then raise exception 'proprio acesso'; end if;
  select * into ela from public.equipe where user_id = p_user for update;
  if not found then raise exception 'pessoa nao existe'; end if;

  if not eu.admin then
    if not public.gestor_de(ela.local_id) or ela.admin or ela.gestor then raise exception 'sem permissao'; end if;
    if p_master or p_gestor or p_local is distinct from ela.local_id then raise exception 'sem permissao'; end if;
  end if;

  if p_aprovado is not true then
    update public.equipe set aprovado = false where user_id = p_user;
    return;
  end if;
  if p_local is not null and not exists (select 1 from public.condominios where id = p_local and not deleted) then
    raise exception 'local invalido'; end if;
  if p_master then
    update public.equipe set aprovado = true, admin = true, local_id = p_local where user_id = p_user;
    return;
  end if;

  select * into p from public.perfis where id = p_perfil;
  if not found then raise exception 'escolha o perfil'; end if;
  if p_condos is not null and cardinality(p_condos) = 0 then raise exception 'escolha os condominios'; end if;
  if p_local is null and (p_gestor or (p_condos is null and p.condos_modo = 'local')) then raise exception 'escolha o local'; end if;

  -- quem delega não dá mais do que tem
  if not eu.admin then
    if not p.abas <@ (select abas from public.perfis where id = eu.perfil_id) then raise exception 'acima do seu acesso'; end if;
    meus := public.condos_de(eu.user_id);
    novos := case when p_condos is not null then p_condos when p.condos_modo = 'todos' then null
      when p.condos_modo = 'lista' then p.condos else array[p_local] end;
    if meus is not null and (novos is null or not novos <@ meus) then raise exception 'acima do seu acesso'; end if;
  end if;

  update public.equipe set aprovado = true, admin = false, perfil_id = p.id, condos = p_condos, abas = null,
    local_id = p_local, gestor = coalesce(p_gestor, false) where user_id = p_user;
end $$;
revoke all on function public.definir_acesso(uuid, boolean, uuid, uuid[], uuid, boolean, boolean) from public, anon;
grant execute on function public.definir_acesso(uuid, boolean, uuid, uuid[], uuid, boolean, boolean) to authenticated;
