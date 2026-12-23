-- Setor Financeiro: sub-aba Emissões de NF (valor da nota de cada condomínio e as notas de cada mês). Pode rodar mais de uma vez.
--   'finn' = Emissões de NF, liberada separada no perfil. Nenhum perfil ganha sozinho: quem decide é o Adm Master.
-- Senha e certificado do emissor NÃO ficam aqui nem no app.

alter table public.perfis drop constraint if exists perfis_abas_check;
alter table public.perfis add constraint perfis_abas_check
  check (cardinality(abas) > 0 and abas <@ array['cad','man','relm','lei','rell','fin','finc','fina','finn']);

create or replace function public.pode_fin_nf() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.equipe e left join public.perfis p on p.id = e.perfil_id
    where e.user_id = auth.uid() and e.aprovado and (e.admin or 'finn' = any(p.abas)))
$$;
revoke all on function public.pode_fin_nf() from public, anon;
grant execute on function public.pode_fin_nf() to authenticated;

-- Quem recebe nota todo mês e o valor atual. O id é o do próprio condomínio.
create table if not exists public.fin_nf_condominios (
  id uuid primary key references public.condominios(id),
  valor numeric(12,2) check (valor > 0),
  observacao text,
  inicio text not null check (inicio ~ '^\d{4}-\d{2}$'),
  fim text check (fim ~ '^\d{4}-\d{2}$'),
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

-- A nota de cada mês. O app calcula o id a partir de condomínio + mês, para não existirem duas do mesmo mês.
create table if not exists public.fin_nf (
  id uuid primary key,
  condominio_id uuid not null references public.condominios(id),
  referencia text not null check (referencia ~ '^\d{4}-\d{2}$'),
  emitida boolean not null default false,
  emitida_em timestamptz,
  emitida_por text,
  valor numeric(12,2),   -- cópia do valor no momento da emissão
  numero text,
  pdf text,              -- caminho no bucket 'notas'
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (condominio_id, referencia)
);

do $$
declare t text; regra text;
begin
  foreach t in array array['fin_nf_condominios','fin_nf'] loop
    regra := 'public.pode_fin_nf() and public.pode_condo(' || case t when 'fin_nf' then 'condominio_id' else 'id' end || ')';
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

-- PDFs das notas: pasta privada, separada das fotos. Caminho: <condomínio>/<mês>/<arquivo>.pdf
insert into storage.buckets (id, name, public) values ('notas', 'notas', false) on conflict (id) do nothing;
create or replace function public.pode_nota(caminho text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.pode_fin_nf() and exists (select 1 from public.condominios c
    where c.id::text = split_part(caminho, '/', 1) and public.pode_condo(c.id))
$$;
revoke all on function public.pode_nota(text) from public, anon;
grant execute on function public.pode_nota(text) to authenticated;
drop policy if exists "notas ler" on storage.objects;
drop policy if exists "notas enviar" on storage.objects;
create policy "notas ler" on storage.objects for select to authenticated using (bucket_id = 'notas' and public.pode_nota(name));
create policy "notas enviar" on storage.objects for insert to authenticated with check (bucket_id = 'notas' and public.pode_nota(name));
