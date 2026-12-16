-- Múltipla Síndico: banco de dados (rode uma vez no SQL Editor do Supabase)

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;

create table if not exists public.condominios (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  cnpj text, endereco text, cidade text, cep text,
  tel_portaria text, email text,
  sindico_nome text, sindico_contato text,
  zelador_nome text, zelador_contato text,
  administradora text, obs text,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

create table if not exists public.apartamentos (
  id uuid primary key default gen_random_uuid(),
  condominio_id uuid not null references public.condominios(id),
  bloco text, unidade text not null, morador text, obs text,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

create table if not exists public.manutencoes (
  id uuid primary key default gen_random_uuid(),
  condominio_id uuid not null references public.condominios(id),
  data date not null default current_date,
  titulo text not null,
  descricao text,
  status text not null default 'feita' check (status in ('feita','a_fazer')),
  fotos jsonb not null default '[]',
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

create table if not exists public.leituras (
  id uuid primary key default gen_random_uuid(),
  condominio_id uuid not null references public.condominios(id),
  apartamento_id uuid not null references public.apartamentos(id),
  referencia text not null,           -- mês da leitura, ex: 2026-12
  data date not null default current_date,
  gas numeric, agua numeric,
  foto_gas text, foto_agua text,      -- caminho da foto no Storage
  obs text,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

do $$
declare t text;
begin
  foreach t in array array['condominios','apartamentos','manutencoes','leituras'] loop
    execute format('drop trigger if exists touch on public.%I', t);
    execute format('create trigger touch before insert or update on public.%I for each row execute function public.touch_updated_at()', t);
    execute format('create index if not exists %I on public.%I (updated_at)', t||'_updated_idx', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists equipe on public.%I', t);
    execute format('create policy equipe on public.%I for all to authenticated using (true) with check (true)', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
  end loop;
end $$;

-- Fotos (privadas: só quem tem login vê)
insert into storage.buckets (id, name, public)
values ('fotos', 'fotos', false)
on conflict (id) do nothing;

drop policy if exists "equipe fotos ler" on storage.objects;
drop policy if exists "equipe fotos enviar" on storage.objects;
create policy "equipe fotos ler" on storage.objects for select to authenticated using (bucket_id = 'fotos');
create policy "equipe fotos enviar" on storage.objects for insert to authenticated with check (bucket_id = 'fotos');
