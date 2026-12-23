-- Emissões de NF da segunda empresa (seguros): notas de comissão para as seguradoras, com valor que muda todo mês.
-- Usa a mesma permissão 'finn' (public.pode_fin_nf). Pode rodar mais de uma vez.

-- Quem recebe nota (seguradoras): repete todo mês, sem valor fixo
create table if not exists public.fin_nf_clientes (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  cnpj text,
  observacao text,
  ordem int,
  inicio text not null check (inicio ~ '^\d{4}-\d{2}$'),
  fim text check (fim ~ '^\d{4}-\d{2}$'),
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

-- As notas de cada mês. A mesma seguradora pode ter mais de uma (seq). O app calcula o id a partir de cliente + mês + seq.
create table if not exists public.fin_nf_seguros (
  id uuid primary key,
  cliente_id uuid not null references public.fin_nf_clientes(id),
  referencia text not null check (referencia ~ '^\d{4}-\d{2}$'),
  seq int not null default 1 check (seq > 0),
  valor numeric(12,2) check (valor > 0),
  emitida boolean not null default false,
  emitida_em timestamptz,
  emitida_por text,
  numero text,
  pdf text,              -- caminho no bucket 'notas': seguros/<cliente>/<mês>/<arquivo>.pdf
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (cliente_id, referencia, seq)
);

do $$
declare t text;
begin
  foreach t in array array['fin_nf_clientes','fin_nf_seguros'] loop
    execute format('drop trigger if exists touch on public.%I', t);
    execute format('create trigger touch before insert or update on public.%I for each row execute function public.touch_updated_at()', t);
    execute format('create index if not exists %I on public.%I (updated_at)', t||'_updated_idx', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists financeiro on public.%I', t);
    execute format('create policy financeiro on public.%I for all to authenticated using (public.pode_fin_nf()) with check (public.pode_fin_nf())', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
  end loop;
end $$;

create or replace function public.pode_nota(caminho text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.pode_fin_nf() and (split_part(caminho, '/', 1) = 'seguros' or exists (select 1 from public.condominios c
    where c.id::text = split_part(caminho, '/', 1) and public.pode_condo(c.id)))
$$;
