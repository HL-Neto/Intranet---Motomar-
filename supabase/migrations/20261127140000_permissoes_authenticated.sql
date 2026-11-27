-- Este projeto do Supabase não dá permissão automática nas tabelas novas.
-- Usuários logados (authenticated) precisam dela; as regras de RLS continuam limitando cada um ao que é dele.
-- Visitantes não logados (anon) continuam sem acesso nenhum.

grant select, insert, update, delete on public.contatos to authenticated;

-- chat só é lido pelo app: ele nasce pelo trigger e some junto com o contato
grant select on public.chat to authenticated;

grant select, insert, update, delete on public.pic, public.vid, public.aud, public.img, public.msg to authenticated;
