-- Emissões de NF: outras empresas que emitem nota, cada uma com a sua lista de quem recebe, serviço e valor.
-- Usa a mesma permissão 'finn' (public.pode_fin_nf). Pode rodar mais de uma vez.

create table if not exists public.fin_nf_empresas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  curto text,            -- nome no filtro e nos arquivos
  cnpj text,
  ordem int,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
drop trigger if exists touch on public.fin_nf_empresas;
create trigger touch before insert or update on public.fin_nf_empresas for each row execute function public.touch_updated_at();
create index if not exists fin_nf_empresas_updated_idx on public.fin_nf_empresas (updated_at);
alter table public.fin_nf_empresas enable row level security;
drop policy if exists financeiro on public.fin_nf_empresas;
create policy financeiro on public.fin_nf_empresas for all to authenticated using (public.pode_fin_nf()) with check (public.pode_fin_nf());
revoke all on public.fin_nf_empresas from anon, authenticated;
grant select, insert, update on public.fin_nf_empresas to authenticated;

-- empresa vazia = CC Langaro Seguros, que já existia; servico e valor só são usados pelas novas empresas (o valor repete todo mês)
alter table public.fin_nf_clientes add column if not exists empresa uuid references public.fin_nf_empresas(id);
alter table public.fin_nf_clientes add column if not exists servico text;
alter table public.fin_nf_clientes add column if not exists valor numeric(12,2) check (valor > 0);
