-- medidores lidos em cada condomínio (Editar > Medidores)
alter table public.condominios add column if not exists leitura_gas boolean not null default true;
alter table public.condominios add column if not exists leitura_agua boolean not null default true;
