-- Múltipla Síndico: aba Leituras (gás e água por apartamento, no formato do sistema da administradora)

alter table public.condominios add column if not exists leitura boolean not null default false;

alter table public.apartamentos add column if not exists id_gas text;    -- "Identificador" do sistema para o medidor de gás
alter table public.apartamentos add column if not exists id_agua text;   -- "Identificador" do sistema para o medidor de água
alter table public.apartamentos add column if not exists ordem int;

alter table public.leituras add column if not exists gas_anterior numeric;
alter table public.leituras add column if not exists agua_anterior numeric;
