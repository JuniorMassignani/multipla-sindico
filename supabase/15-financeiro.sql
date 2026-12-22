-- Aba Setor Financeiro: controle mensal dos balancetes e consulta de contas (Pool/Acerto).
-- Pode rodar mais de uma vez. O repositório é público: os dados de verdade (contas, valores) nunca entram aqui.
--
-- Só vê quem é Adm Master ou tem um perfil com a aba 'fin'. Quem ainda está sem perfil (acesso antigo) não vê.

alter table public.perfis drop constraint if exists perfis_abas_check;
alter table public.perfis add constraint perfis_abas_check
  check (cardinality(abas) > 0 and abas <@ array['cad','man','relm','lei','rell','fin']);
insert into public.perfis (nome, abas, condos_modo) values ('Financeiro', '{cad,man,relm,lei,rell,fin}', 'todos')
on conflict do nothing;

create or replace function public.pode_fin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.equipe e left join public.perfis p on p.id = e.perfil_id
    where e.user_id = auth.uid() and e.aprovado and (e.admin or 'fin' = any(p.abas)))
$$;
revoke all on function public.pode_fin() from public, anon;
grant execute on function public.pode_fin() to authenticated;
-- As contas não são de um condomínio só: quem tem acesso limitado a alguns condomínios não vê
create or replace function public.pode_fin_contas() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.pode_fin() and public.condos_de(auth.uid()) is null
$$;
revoke all on function public.pode_fin_contas() from public, anon;
grant execute on function public.pode_fin_contas() to authenticated;

-- Condomínios do controle: o que se repete todo mês. O id é o do próprio condomínio.
create table if not exists public.fin_condominios (
  id uuid primary key references public.condominios(id),
  responsavel text not null,
  observacao text,
  ordem int,
  inicio text not null check (inicio ~ '^\d{4}-\d{2}$'),  -- primeiro mês em que aparece
  fim text check (fim ~ '^\d{4}-\d{2}$'),                 -- mês em que deixou de aparecer
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

-- Situação de cada condomínio em cada mês. O app calcula o id a partir de condomínio + mês,
-- para dois aparelhos sem internet não criarem duas linhas do mesmo mês.
create table if not exists public.fin_mensal (
  id uuid primary key,
  condominio_id uuid not null references public.condominios(id),
  referencia text not null check (referencia ~ '^\d{4}-\d{2}$'),
  ok boolean not null default false,
  ok_em timestamptz,
  ok_por text,
  observacao text,   -- cópia da observação no momento do OK
  pendencia text,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (condominio_id, referencia)
);

-- Contas Pool/Acerto: tabelas de consulta
create table if not exists public.fin_contas (
  id uuid primary key default gen_random_uuid(),
  grupo text not null,
  tipo text not null default 'conta' check (tipo in ('conta','despesa')),
  nome text not null,
  conta text,
  valor numeric,
  periodicidade text,
  ordem int,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

do $$
declare t text; regra text;
begin
  foreach t in array array['fin_condominios','fin_mensal','fin_contas'] loop
    regra := case t when 'fin_condominios' then 'public.pode_fin() and public.pode_condo(id)'
      when 'fin_mensal' then 'public.pode_fin() and public.pode_condo(condominio_id)' else 'public.pode_fin_contas()' end;
    execute format('drop trigger if exists touch on public.%I', t);
    execute format('create trigger touch before insert or update on public.%I for each row execute function public.touch_updated_at()', t);
    execute format('create index if not exists %I on public.%I (updated_at)', t||'_updated_idx', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists financeiro on public.%I', t);
    execute format('create policy financeiro on public.%I for all to authenticated using (%s) with check (%s)', t, regra, regra);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
  end loop;
end $$;
