-- Controle de Assembleias: coluna Responsável, preenchida a partir da designação da equipe. Pode rodar mais de uma vez.
alter table public.adm_assembleias add column if not exists responsavel text;
