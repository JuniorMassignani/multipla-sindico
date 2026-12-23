-- Setor Financeiro: sub-aba Acesso Manut Elevador (onde e como buscar os boletos de manutenção). Pode rodar mais de uma vez.
--   'fine' = Acesso Manut Elevador, liberada separada no perfil. Nenhum perfil ganha sozinho: quem decide é o Adm Master.
-- Os acessos NÃO ficam neste arquivo: entram pelo botão "Importar planilha" do app.

alter table public.perfis drop constraint if exists perfis_abas_check;
alter table public.perfis add constraint perfis_abas_check
  check (cardinality(abas) > 0 and abas <@ array['cad','man','relm','lei','rell','fin','finc','fina','finn','fine']);

create or replace function public.pode_fin_acessos() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.equipe e left join public.perfis p on p.id = e.perfil_id
    where e.user_id = auth.uid() and e.aprovado and (e.admin or 'fine' = any(p.abas)))
$$;
revoke all on function public.pode_fin_acessos() from public, anon;
grant execute on function public.pode_fin_acessos() to authenticated;

create table if not exists public.fin_acessos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null default 'condo' check (tipo in ('condo','portal')), -- condo = boleto de um condomínio; portal = site e acesso geral da empresa
  grupo text,                 -- só do condo: Grupo Alfa, Grupo Beta...
  nome text,                  -- condomínio
  empresa text not null,
  vencimento int check (vencimento between 1 and 31),
  valor text,                 -- texto: alguns condomínios têm dois valores
  dados text,                 -- CNPJ, ID, contrato ou para qual e-mail o boleto vai
  site text,
  login text,
  senha text,
  observacao text,
  ordem int,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  check (deleted or tipo = 'portal' or (grupo is not null and nome is not null))
);

drop trigger if exists touch on public.fin_acessos;
create trigger touch before insert or update on public.fin_acessos for each row execute function public.touch_updated_at();
create index if not exists fin_acessos_updated_idx on public.fin_acessos (updated_at);
alter table public.fin_acessos enable row level security;
drop policy if exists financeiro on public.fin_acessos;
create policy financeiro on public.fin_acessos for all to authenticated using (public.pode_fin_acessos()) with check (public.pode_fin_acessos());
revoke all on public.fin_acessos from anon, authenticated;
grant select, insert, update on public.fin_acessos to authenticated;
