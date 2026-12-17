-- e-mail do síndico separado do telefone
alter table public.condominios add column if not exists sindico_email text;
