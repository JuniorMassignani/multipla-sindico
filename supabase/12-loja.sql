-- Preparação para a Google Play: exclusão da própria conta e fotos limitadas aos condomínios de cada pessoa.
-- Pode rodar mais de uma vez.

-- 1. A pessoa apaga a própria conta (o Google exige). Sai o login e o registro na equipe;
--    manutenções e leituras continuam, porque pertencem ao condomínio.
create or replace function public.excluir_minha_conta() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sem login'; end if;
  -- sem nenhum administrador, ninguém mais conseguiria aprovar contas
  if exists (select 1 from public.equipe where user_id = auth.uid() and aprovado and admin)
     and not exists (select 1 from public.equipe where user_id <> auth.uid() and aprovado and admin) then
    raise exception 'ultimo_admin';
  end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.excluir_minha_conta() from public, anon;
grant execute on function public.excluir_minha_conta() to authenticated;

-- 2. Fotos: antes, qualquer pessoa aprovada podia abrir as fotos de todos os condomínios.
--    Caminhos: manutencoes/<id da manutenção>/<foto>.jpg e leituras/<mês>/<id da unidade>/<foto>.jpg
create or replace function public.foto_condo(caminho text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare p text[] := string_to_array(caminho, '/');
begin
  if p[1] = 'manutencoes' then return (select condominio_id from public.manutencoes where id = p[2]::uuid); end if;
  if p[1] = 'leituras' then return (select condominio_id from public.apartamentos where id = p[3]::uuid); end if;
  return null;
exception when invalid_text_representation then return null;
end $$;
revoke all on function public.foto_condo(text) from public, anon;
grant execute on function public.foto_condo(text) to authenticated;

drop policy if exists "equipe fotos ler" on storage.objects;
drop policy if exists "equipe fotos enviar" on storage.objects;
create policy "equipe fotos ler" on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and public.aprovado()
    and (public.pode_condo(public.foto_condo(name)) or owner_id = (select auth.uid())::text));
-- a foto sobe antes do registro dela: quando ele ainda não existe no banco, o envio é aceito
create policy "equipe fotos enviar" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and public.aprovado()
    and (public.foto_condo(name) is null or public.pode_condo(public.foto_condo(name))));
