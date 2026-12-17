-- número de unidades no condomínio (antes ficava nas observações) e dados do proprietário
alter table public.condominios add column if not exists num_unidades int;
alter table public.apartamentos add column if not exists proprietario text;
alter table public.apartamentos add column if not exists prop_contato text;
alter table public.apartamentos add column if not exists prop_email text;
update public.condominios set num_unidades = (regexp_match(obs, '(\d+)'))[1]::int, obs = null
where obs ~* '^\s*\d+\s*unidades?\s*$';
