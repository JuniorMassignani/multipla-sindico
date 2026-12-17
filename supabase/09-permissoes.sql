-- Permissões por pessoa da equipe: quais abas aparecem e quais condomínios ela vê.
-- abas  = null -> todas;  ex.: {cad,man,lei,rel}
-- condos = null -> todos os condomínios (inclusive os cadastrados depois)
alter table public.equipe add column if not exists abas text[];
alter table public.equipe add column if not exists condos uuid[];
grant update (abas, condos) on public.equipe to authenticated;

create or replace function public.pode_condo(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.equipe
    where user_id = auth.uid() and aprovado and (admin or condos is null or cid = any(condos)))
$$;

drop policy if exists equipe on public.condominios;
create policy equipe on public.condominios for all to authenticated
  using (public.pode_condo(id)) with check (public.pode_condo(id));
do $$
declare t text;
begin
  foreach t in array array['apartamentos','manutencoes','leituras'] loop
    execute format('drop policy if exists equipe on public.%I', t);
    execute format('create policy equipe on public.%I for all to authenticated using (public.pode_condo(condominio_id)) with check (public.pode_condo(condominio_id))', t);
  end loop;
end $$;
