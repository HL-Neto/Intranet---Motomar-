-- Prévia da última mensagem e não lidas na lista de conversas.
--
-- * leituras guarda até onde cada pessoa leu cada conversa. Ninguém a lê pelo app, nem a própria
--   linha: só as funções abaixo. Assim ninguém descobre quando um colega leu (em chat_membros,
--   que todo membro do chat consegue ler, isso ficaria exposto).
-- * sem linha, vale a data de entrada no chat: quem entra depois só conta o que chegou depois.
-- * listar_conversas passa a entregar a última mensagem que a pessoa pode ler e quantas
--   ela ainda não leu, sempre com a mesma regra de leitura das mensagens.


-- =====================================================================
-- 1) ATÉ ONDE LI
-- =====================================================================

-- quem sai do chat perde a linha (cascata): se voltar, começa a contar da nova entrada
create table public.leituras (
    chat_id uuid not null,
    user_id uuid not null,
    lida_ate timestamptz not null,
    primary key (chat_id, user_id),
    foreign key (chat_id, user_id) references public.chat_membros (chat_id, user_id) on delete cascade
);

-- RLS ligado e nenhuma permissão: só as funções security definer mexem aqui
alter table public.leituras enable row level security;
revoke all on public.leituras from public, anon, authenticated;

-- quem já é membro começa com tudo lido: ninguém abre a home com uma pilha de mensagens antigas
insert into public.leituras (chat_id, user_id, lida_ate)
select chat_id, user_id, now() from public.chat_membros;


-- marca a conversa como lida até "ate": a data da mensagem mais nova que a tela mostrou
-- (não now(), para não marcar uma mensagem que chegou depois e ainda não apareceu).
-- Nunca volta atrás nem passa de agora. Ler o Avisos é permitido (não é alterar o Avisos).
create function public.marcar_como_lida(id_chat uuid, ate timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    eu uuid := auth.uid();
    entrada timestamptz;
begin
    if eu is null then
        raise exception 'nao_logado';
    end if;

    select m.entrou_em into entrada
    from public.chat_membros m
    where m.chat_id = id_chat and m.user_id = eu;

    if not found then
        raise exception 'nao_e_membro';
    end if;

    -- sem linha, a leitura valia a entrada: o greatest mantém isso
    insert into public.leituras as l (chat_id, user_id, lida_ate)
    values (id_chat, eu, greatest(entrada, least(ate, now())))
    on conflict (chat_id, user_id)
    do update set lida_ate = greatest(l.lida_ate, excluded.lida_ate);
end;
$$;

revoke execute on function public.marcar_como_lida(uuid, timestamptz) from public, anon;
grant execute on function public.marcar_como_lida(uuid, timestamptz) to authenticated;


-- =====================================================================
-- 2) LISTA DE CONVERSAS COM PRÉVIA E NÃO LIDAS
-- =====================================================================

-- minhas conversas de todos os tipos: Avisos primeiro, depois pela mensagem mais recente.
-- outro_id/email/login/e_contato só têm valor no chat a dois; no resto vêm nulos.
-- A conversa nova (sem mensagem) aparece pela data em que entrei.
-- ultima_*: a última mensagem que eu posso ler (grupo/setor: desde a minha entrada; chat a dois
--   e Avisos: todas). ultima_autor é nulo nas minhas e nas de sistema.
-- nao_lidas: as que eu posso ler, depois de onde li, sem as de sistema e sem as minhas.
drop function public.listar_conversas();

create function public.listar_conversas()
returns table (
    chat_id uuid, tipo text, nome text, outro_id uuid, email text, login text, e_contato boolean, ultima_em timestamptz,
    ultima_tipo text, ultima_texto text, ultima_minha boolean, ultima_autor text, nao_lidas int
)
language sql
stable
security definer
set search_path = ''
as $$
    select c.id, c.tipo, c.nome, p.id, p.email, p.login,
           p.id is not null and exists (
               select 1 from public.contatos ct
               where ct.user_id = eu.user_id and ct.contato_user_id = p.id
           ),
           coalesce(u.created_at, eu.entrou_em),
           u.tipo,
           case when u.tipo in ('texto', 'sistema') then left(u.texto, 200) end,
           coalesce(u.autor_id = eu.user_id, false),
           case when u.id is null or u.tipo = 'sistema' or u.autor_id = eu.user_id then null
                when u.autor_id is null then 'Conta removida'
                else public.nome_de(u.autor_id) end,
           (select count(*)::int from public.mensagens m
             where m.chat_id = c.id
               and m.created_at >= v.desde
               and m.created_at > coalesce(l.lida_ate, eu.entrou_em)
               and m.tipo <> 'sistema'
               and m.autor_id is distinct from eu.user_id)
    from public.chat_membros eu
    join public.chats c on c.id = eu.chat_id
    -- a partir de quando posso ler (a mesma regra de leitura_desde)
    cross join lateral (
        select case when c.tipo in ('grupo', 'setor') then eu.entrou_em else '-infinity'::timestamptz end as desde
    ) v
    left join public.leituras l on l.chat_id = eu.chat_id and l.user_id = eu.user_id
    left join public.chat_membros o on c.tipo = 'direto' and o.chat_id = c.id and o.user_id <> eu.user_id
    left join public.perfis p on p.id = o.user_id
    left join lateral (
        select m.id, m.tipo, m.texto, m.autor_id, m.created_at
        from public.mensagens m
        where m.chat_id = c.id and m.created_at >= v.desde
        order by m.created_at desc, m.id desc
        limit 1
    ) u on true
    where eu.user_id = (select auth.uid())
      and (c.tipo <> 'direto' or u.id is not null)   -- só o chat a dois espera a primeira mensagem
    order by c.tipo = 'avisos' desc, coalesce(u.created_at, eu.entrou_em) desc;
$$;

-- drop function apaga os grants: refaz
revoke execute on function public.listar_conversas() from public, anon;
grant execute on function public.listar_conversas() to authenticated;
