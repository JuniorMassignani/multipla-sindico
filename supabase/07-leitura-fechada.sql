alter table public.condominios add column if not exists leituras_fechadas jsonb not null default '{}'::jsonb; -- {"2027-01": "data em que foi finalizada"}
