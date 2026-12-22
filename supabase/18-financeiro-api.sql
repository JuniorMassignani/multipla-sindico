-- Setor Financeiro: sub-aba Controle API Sicredi (etapas da API de cada condomínio). Pode rodar mais de uma vez.
--   'fina' = Controle API Sicredi, liberada separada no perfil. Nenhum perfil ganha sozinho: quem decide é o Adm Master.

alter table public.perfis drop constraint if exists perfis_abas_check;
alter table public.perfis add constraint perfis_abas_check
  check (cardinality(abas) > 0 and abas <@ array['cad','man','relm','lei','rell','fin','finc','fina']);

create or replace function public.pode_fin_api() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.equipe e left join public.perfis p on p.id = e.perfil_id
    where e.user_id = auth.uid() and e.aprovado and (e.admin or 'fina' = any(p.abas)))
$$;
revoke all on function public.pode_fin_api() from public, anon;
grant execute on function public.pode_fin_api() to authenticated;

create table if not exists public.fin_api (
  id uuid primary key default gen_random_uuid(),
  grupo text not null,
  nome text not null,
  observacao text,
  dispensa boolean not null default false,    -- não precisa da API (conta pool, outro banco...)
  solicitado boolean not null default false,
  termo boolean not null default false,
  client_id boolean not null default false,   -- só se o Client ID já veio; o código em si não fica no app
  remessa boolean not null default false,
  qitech boolean not null default false,      -- QITECH cancelada
  ordem int,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

drop trigger if exists touch on public.fin_api;
create trigger touch before insert or update on public.fin_api for each row execute function public.touch_updated_at();
create index if not exists fin_api_updated_idx on public.fin_api (updated_at);
alter table public.fin_api enable row level security;
drop policy if exists financeiro on public.fin_api;
create policy financeiro on public.fin_api for all to authenticated using (public.pode_fin_api()) with check (public.pode_fin_api());
revoke all on public.fin_api from anon, authenticated;
grant select, insert, update on public.fin_api to authenticated;
