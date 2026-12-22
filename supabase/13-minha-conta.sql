-- Minha conta: a própria pessoa informa nome completo e função. A função é só informativa e não dá permissão nenhuma.
-- Pode rodar mais de uma vez.
alter table public.equipe add column if not exists funcao text;
alter table public.equipe drop constraint if exists equipe_funcao;
alter table public.equipe add constraint equipe_funcao check (funcao in ('sindico','administrador','colaborador'));

-- Só altera o registro de quem está logado, e só estes dois campos.
create or replace function public.salvar_meus_dados(p_nome text, p_funcao text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sem login'; end if;
  if length(trim(coalesce(p_nome, ''))) not between 3 and 120 then raise exception 'nome invalido'; end if;
  update public.equipe set nome = trim(p_nome), funcao = p_funcao where user_id = auth.uid();
end $$;
revoke all on function public.salvar_meus_dados(text, text) from public, anon;
grant execute on function public.salvar_meus_dados(text, text) to authenticated;
