-- Múltipla Síndico: aba Manutenções (manutenções e aquisições com fotos por etapa)

alter table public.condominios add column if not exists manutencao boolean not null default false;

alter table public.manutencoes add column if not exists tipo text not null default 'manutencao';
alter table public.manutencoes add column if not exists prestador text;
alter table public.manutencoes add column if not exists materiais text;
alter table public.manutencoes add column if not exists valor numeric;
alter table public.manutencoes add column if not exists quantidade text;
alter table public.manutencoes drop constraint if exists manutencoes_tipo_check;
alter table public.manutencoes add constraint manutencoes_tipo_check check (tipo in ('manutencao','aquisicao'));
-- fotos: [{ "path": "...", "etapa": "antes" | "durante" | "depois" | "nota" | "item" }]

-- Começa pelo Cartier (os outros são marcados no Editar do condomínio)
update public.condominios set manutencao = true where nome ilike '%CARTIER%';

select nome, manutencao from public.condominios where manutencao;
