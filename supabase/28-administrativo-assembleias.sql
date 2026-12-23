-- Setor Administrativo: sub-aba Controle de Assembleias. Pode rodar mais de uma vez.
--   'adma' = Controle de Assembleias, liberada no perfil. Nenhum perfil ganha sozinho: quem decide é o Adm Master.
-- Os dados não ficam neste arquivo (o repositório é público).

alter table public.perfis drop constraint if exists perfis_abas_check;
alter table public.perfis add constraint perfis_abas_check
  check (cardinality(abas) > 0 and abas <@ array['cad','man','relm','lei','rell','fin','finc','fina','finn','fine','adma']);

create or replace function public.pode_adm_assembleias() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.equipe e left join public.perfis p on p.id = e.perfil_id
    where e.user_id = auth.uid() and e.aprovado and (e.admin or 'adma' = any(p.abas)))
$$;
revoke all on function public.pode_adm_assembleias() from public, anon;
grant execute on function public.pode_adm_assembleias() to authenticated;

create table if not exists public.adm_assembleias (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  grupo text not null check (grupo in ('Alfa','Beta')),
  data date,                                   -- vazia = ainda sem data
  hora text check (hora ~ '^\d{2}:\d{2}$'),
  tipo text not null default 'AGO' check (tipo in ('AGO','AGE')),
  modalidade text,
  local text,
  dupla text,                                  -- quem faz a assembleia
  mandato text,
  cert_venc date,                              -- vencimento do certificado digital
  cert_nota text,
  eleicao text,
  link text,                                   -- link da Múltipla ou do Jr/Financeiro
  elevadores int,
  aprovado boolean not null default false,     -- síndico aprovou a data
  minuta boolean not null default false,
  edital boolean not null default false,
  env_elevador boolean not null default false,
  env_conselho boolean not null default false,
  env_demonst boolean not null default false,
  env_lembrete boolean not null default false,
  antec_ago text,                              -- antecedência do edital na convenção
  antec_age text,
  observacao text,
  realizada boolean not null default false,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

-- quem da equipe cuida de cada condomínio nas assembleias
create table if not exists public.adm_designacoes (
  id uuid primary key default gen_random_uuid(),
  grupo text not null,
  nome text not null,
  sindico text,
  ordem int,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

do $$ declare t text; begin
  foreach t in array array['adm_assembleias','adm_designacoes'] loop
    execute format('drop trigger if exists touch on public.%I', t);
    execute format('create trigger touch before insert or update on public.%I for each row execute function public.touch_updated_at()', t);
    execute format('create index if not exists %I on public.%I (updated_at)', t || '_updated_idx', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists administrativo on public.%I', t);
    execute format('create policy administrativo on public.%I for all to authenticated using (public.pode_adm_assembleias()) with check (public.pode_adm_assembleias())', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
  end loop;
end $$;
