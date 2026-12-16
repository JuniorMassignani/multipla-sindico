-- Múltipla Síndico: leitura do número pela foto (Claude)
alter table public.leituras add column if not exists ler_gas boolean not null default false;   -- foto salva sem número, ler quando tiver internet
alter table public.leituras add column if not exists ler_agua boolean not null default false;
alter table public.leituras add column if not exists conf_gas boolean not null default false;  -- número lido pela foto, falta conferir
alter table public.leituras add column if not exists conf_agua boolean not null default false;
