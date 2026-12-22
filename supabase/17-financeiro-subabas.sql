-- Setor Financeiro: cada sub-aba é liberada separada no perfil. Pode rodar mais de uma vez.
--   'fin'  = Controle mensal
--   'finc' = Contas Pool/Acerto

do $$
begin
  -- só na primeira vez: quem já via as contas (perfil com o Financeiro e todos os condomínios) continua vendo
  if not exists (select 1 from pg_constraint where conrelid = 'public.perfis'::regclass
      and conname = 'perfis_abas_check' and pg_get_constraintdef(oid) like '%finc%') then
    alter table public.perfis drop constraint if exists perfis_abas_check;
    alter table public.perfis add constraint perfis_abas_check
      check (cardinality(abas) > 0 and abas <@ array['cad','man','relm','lei','rell','fin','finc']);
    update public.perfis set abas = array_append(abas, 'finc') where 'fin' = any(abas) and condos_modo = 'todos';
  end if;
end $$;

-- Antes as contas exigiam acesso a todos os condomínios; agora quem decide é o perfil
create or replace function public.pode_fin_contas() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.equipe e left join public.perfis p on p.id = e.perfil_id
    where e.user_id = auth.uid() and e.aprovado and (e.admin or 'finc' = any(p.abas)))
$$;
revoke all on function public.pode_fin_contas() from public, anon;
grant execute on function public.pode_fin_contas() to authenticated;
