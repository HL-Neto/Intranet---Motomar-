-- Grupos: comandos do painel do Supabase. Rode no SQL Editor (lá você é administrador).
-- Não fica em migrations porque depende de quem é quem na empresa.
-- As funções usadas aqui não podem ser chamadas pelo app, só pelo painel.

-- 1) Responsável pelo Avisos: a única pessoa que escreve lá.
--    Rodar de novo com outro email troca a responsável.
select public.definir_responsavel_do_avisos(
    (select id from public.perfis where lower(email) = lower('responsavel@motomar.com.br'))
);

-- 2) Criar um setor, com o supervisor como admin. Repita para cada setor.
--    Depois disso o supervisor adiciona as pessoas pelo app.
select public.criar_setor(
    'Financeiro',
    (select id from public.perfis where lower(email) = lower('supervisor@motomar.com.br'))
);

-- Para conferir:
--   select p.email from public.chat_membros m
--   join public.chats c on c.id = m.chat_id join public.perfis p on p.id = m.user_id
--   where c.tipo = 'avisos' and m.admin;                                    -- a responsável
--
--   select c.nome, count(*) as membros from public.chats c
--   join public.chat_membros m on m.chat_id = c.id
--   where c.tipo = 'setor' group by c.id, c.nome;                           -- os setores

-- Conta apagada (Authentication > Users > Delete user):
--   * as mensagens da pessoa continuam nos chats; o autor aparece como "Conta removida"
--   * grupo ou setor em que ela era a única admin ganha admin novo sozinho (o membro mais antigo)
--   * se ela era a responsável pelo Avisos, rode de novo o bloco 1 com o email da nova responsável
