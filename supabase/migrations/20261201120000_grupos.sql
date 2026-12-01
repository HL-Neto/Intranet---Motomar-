-- Grupos, setores e o chat Avisos, além do chat a dois.
--
-- Ideia central: todo chat passa a ter uma lista de membros (chat_membros). Quem pode ver
-- e escrever num chat é decidido por essa lista, seja o chat a dois, um grupo, um setor
-- ou o Avisos. Assim existe uma regra só, no banco, para todos os tipos de chat.
--
-- Regras:
--   * tipo do chat: 'direto' (dois usuários), 'grupo', 'setor' ou 'avisos' (só existe um)
--   * grupo e setor: quem entra depois só vê as mensagens a partir de quando entrou
--   * chat a dois e Avisos: mostram tudo desde o começo
--   * chat com so_admins_enviam: só os admins escrevem (o Avisos usa isto)
--   * arquivo em grupo espera todos os destinatários baixarem (mensagens.destinatarios/baixados,
--     e a tabela downloads diz quem já baixou)
--
-- Esta migração é escrita por seções; a seção 1 faz todo chat ter membros.


-- =====================================================================
-- 1) TODO CHAT TEM MEMBROS
-- =====================================================================

-- chats deixam de ser só "user_a + user_b": grupo, setor e Avisos não têm par.
-- A regra nova garante que cada tipo venha com os campos certos (par sem nome, ou nome sem par)
alter table public.chats
    add column tipo text not null default 'direto' check (tipo in ('direto', 'grupo', 'setor', 'avisos')),
    add column nome text,
    add column so_admins_enviam boolean not null default false,
    alter column user_a drop not null,
    alter column user_b drop not null,
    drop constraint chats_par_em_ordem,
    add constraint chats_par_ou_nome check (
        (tipo = 'direto' and user_a is not null and user_b is not null and user_a < user_b and nome is null)
        or (tipo <> 'direto' and user_a is null and user_b is null and nome is not null and length(trim(nome)) > 0 and char_length(nome) <= 60)
    );

-- só pode haver um chat Avisos
create unique index chats_um_so_avisos on public.chats (tipo) where tipo = 'avisos';

-- quem está em cada chat; entrou_em marca desde quando a pessoa lê o histórico (grupo e setor)
create table public.chat_membros (
    chat_id uuid not null references public.chats (id) on delete cascade,
    user_id uuid not null references auth.users (id) on delete cascade,
    admin boolean not null default false,
    entrou_em timestamptz not null default now(),
    primary key (chat_id, user_id)
);

-- "em quais chats estou?" (a chave primária já cobre o caminho contrário)
create index chat_membros_user_id_idx on public.chat_membros (user_id);


-- ===== mensagens: mensagem de sistema e contagem de quem baixou =====
-- 'sistema' é o aviso automático do grupo ("Fulano entrou"); nunca tem arquivo
-- destinatarios: quantos precisam baixar o arquivo (fica nulo no texto); baixados: quantos já baixaram

alter table public.mensagens
    drop constraint mensagens_tipo_check,
    add constraint mensagens_tipo_check check (tipo in ('texto', 'imagem', 'video', 'audio', 'sistema')),
    drop constraint mensagens_texto_preenchido,
    add constraint mensagens_texto_preenchido check (tipo not in ('texto', 'sistema') or length(trim(texto)) > 0),
    drop constraint mensagens_arquivo_com_nome,
    add constraint mensagens_arquivo_com_nome check (tipo in ('texto', 'sistema') or arquivo_nome is not null),
    add constraint mensagens_sistema_sem_arquivo check (tipo <> 'sistema' or arquivo_path is null),
    add column destinatarios int,
    add column baixados int not null default 0;

-- quem já baixou cada arquivo (em chat a dois é uma linha só; em grupo, uma por pessoa)
create table public.downloads (
    mensagem_id uuid not null references public.mensagens (id) on delete cascade,
    user_id uuid not null references auth.users (id) on delete cascade,
    baixado_em timestamptz not null default now(),
    primary key (mensagem_id, user_id)
);

alter table public.chat_membros enable row level security;
alter table public.downloads enable row level security;


-- ===== funções que as regras usam =====
-- security definer para ler chat_membros sem cair na própria regra dela (evita recursão)

-- sou membro deste chat?
create function public.sou_membro(id_chat uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1 from public.chat_membros m
        where m.chat_id = id_chat and m.user_id = (select auth.uid())
    );
$$;

-- a partir de quando posso ler as mensagens deste chat?
-- grupo/setor: desde que entrei. Chat a dois e Avisos: desde sempre.
-- Quem não é membro recebe nulo, e nenhuma comparação com nulo passa.
create function public.leitura_desde(id_chat uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
    select case when c.tipo in ('grupo', 'setor') then m.entrou_em else '-infinity'::timestamptz end
    from public.chat_membros m
    join public.chats c on c.id = m.chat_id
    where m.chat_id = id_chat and m.user_id = (select auth.uid());
$$;

-- posso escrever neste chat? (membro, e admin quando o chat é só dos admins)
create function public.posso_enviar(id_chat uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.chat_membros m
        join public.chats c on c.id = m.chat_id
        where m.chat_id = id_chat
          and m.user_id = (select auth.uid())
          and (not c.so_admins_enviam or m.admin)
    );
$$;

revoke execute on function public.sou_membro(uuid) from public, anon;
revoke execute on function public.leitura_desde(uuid) from public, anon;
revoke execute on function public.posso_enviar(uuid) from public, anon;
grant execute on function public.sou_membro(uuid) to authenticated;
grant execute on function public.leitura_desde(uuid) to authenticated;
grant execute on function public.posso_enviar(uuid) to authenticated;


-- ===== segurança: agora quem vale é a lista de membros =====

drop policy "membros veem o chat" on public.chats;
drop policy "membros veem as mensagens" on public.mensagens;
drop policy "membros mandam mensagens" on public.mensagens;

create policy "membros veem o chat" on public.chats
for select to authenticated using (public.sou_membro(id));

create policy "membros veem quem está no chat" on public.chat_membros
for select to authenticated using (public.sou_membro(chat_id));

-- quem entrou depois não lê o que veio antes (grupo e setor)
create policy "membros veem as mensagens desde que entraram" on public.mensagens
for select to authenticated using (created_at >= public.leitura_desde(chat_id));

-- ninguém escreve mensagem de sistema pelo app, nem marca arquivo como baixado
create policy "membros mandam mensagens onde podem escrever" on public.mensagens
for insert to authenticated
with check (
    autor_id = (select auth.uid())
    and tipo <> 'sistema'
    and baixado_em is null
    and baixados = 0
    and public.posso_enviar(chat_id)
);

-- cada um vê só os próprios downloads
create policy "cada um vê os próprios downloads" on public.downloads
for select to authenticated using (user_id = (select auth.uid()));

-- membros e downloads só mudam por funções do banco; o app só lê
grant select on public.chat_membros to authenticated;
grant select on public.downloads to authenticated;


-- ===== dados que já existem =====
-- até aqui todos os chats são a dois: os dois entram desde a criação do chat

insert into public.chat_membros (chat_id, user_id, entrou_em)
select id, user_a, created_at from public.chats
union all
select id, user_b, created_at from public.chats;

-- arquivos antigos: o único destinatário é o outro do chat
update public.mensagens
set destinatarios = 1,
    baixados = case when baixado_em is not null then 1 else 0 end
where tipo in ('imagem', 'video', 'audio');

-- quem baixou foi o outro do chat (quem não enviou)
insert into public.downloads (mensagem_id, user_id, baixado_em)
select m.id, case when c.user_a = m.autor_id then c.user_b else c.user_a end, m.baixado_em
from public.mensagens m join public.chats c on c.id = m.chat_id
where m.baixado_em is not null;


-- ===== funções do chat a dois, agora com membros =====

-- igual à anterior; a diferença é que o chat nasce com os dois como membros
create or replace function public.abrir_chat(id_contato uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    eu uuid := auth.uid();
    outro uuid;
    primeiro uuid;
    segundo uuid;
    id_chat uuid;
begin
    if eu is null then
        raise exception 'nao_logado';
    end if;

    select contato_user_id into outro
    from public.contatos
    where id = id_contato and user_id = eu;

    if outro is null then
        raise exception 'contato_nao_encontrado';
    end if;

    primeiro := least(eu, outro);
    segundo := greatest(eu, outro);

    insert into public.chats (user_a, user_b)
    values (primeiro, segundo)
    on conflict (user_a, user_b) do nothing;

    select id into id_chat
    from public.chats
    where user_a = primeiro and user_b = segundo;

    -- os dois são membros desde a criação do chat (on conflict: abrir de novo não duplica)
    insert into public.chat_membros (chat_id, user_id, entrou_em)
    select c.id, u.id, c.created_at
    from public.chats c, unnest(array[primeiro, segundo]) as u (id)
    where c.id = id_chat
    on conflict do nothing;

    return id_chat;
end;
$$;

-- a outra pessoa é o outro membro de um chat a dois do qual eu faço parte
create or replace function public.info_chat(id_chat uuid)
returns table (outro_id uuid, email text, login text, e_contato boolean)
language sql
stable
security definer
set search_path = ''
as $$
    select p.id,
           p.email,
           p.login,
           exists (
               select 1 from public.contatos ct
               where ct.user_id = (select auth.uid()) and ct.contato_user_id = p.id
           )
    from public.chats c
    join public.chat_membros eu on eu.chat_id = c.id and eu.user_id = (select auth.uid())
    join public.chat_membros o on o.chat_id = c.id and o.user_id <> eu.user_id
    join public.perfis p on p.id = o.user_id
    where c.id = id_chat
      and c.tipo = 'direto';
$$;

-- minhas conversas de todos os tipos: Avisos primeiro, depois pela mensagem mais recente.
-- outro_id/email/login/e_contato só têm valor no chat a dois; no resto vêm nulos.
-- A conversa nova (sem mensagem) aparece pela data em que entrei.
drop function public.listar_conversas();

create function public.listar_conversas()
returns table (chat_id uuid, tipo text, nome text, outro_id uuid, email text, login text, e_contato boolean, ultima_em timestamptz)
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
           coalesce(ultima.em, eu.entrou_em)
    from public.chat_membros eu
    join public.chats c on c.id = eu.chat_id
    left join public.chat_membros o on c.tipo = 'direto' and o.chat_id = c.id and o.user_id <> eu.user_id
    left join public.perfis p on p.id = o.user_id
    left join lateral (
        select max(m.created_at) as em from public.mensagens m
        where m.chat_id = c.id and (c.tipo not in ('grupo', 'setor') or m.created_at >= eu.entrou_em)
    ) ultima on true
    where eu.user_id = (select auth.uid())
      and (c.tipo <> 'direto' or ultima.em is not null)   -- só o chat a dois espera a primeira mensagem
    order by c.tipo = 'avisos' desc, coalesce(ultima.em, eu.entrou_em) desc;
$$;

-- drop function apaga os grants: refaz
revoke execute on function public.listar_conversas() from public, anon;
grant execute on function public.listar_conversas() to authenticated;


-- =====================================================================
-- 2) AVISOS E MENSAGENS DE SISTEMA
-- =====================================================================

-- o chat Avisos: um só, com todo mundo dentro. Só os admins escrevem (a responsável é
-- definida pelo painel, em definir_responsavel_do_avisos)
insert into public.chats (tipo, nome, so_admins_enviam) values ('avisos', 'Avisos', true);

-- quem já estava cadastrado entra como membro comum
insert into public.chat_membros (chat_id, user_id)
select c.id, u.id
from public.chats c, auth.users u
where c.tipo = 'avisos';


-- ===== quem se cadastra depois também entra no Avisos =====
-- O cadastro nunca pode travar por causa daqui (spec 7.1): se o Avisos não existir, o select
-- não acha nada; se qualquer outra coisa falhar, só registramos um aviso e o cadastro segue.
create function public.entrar_no_avisos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    begin
        insert into public.chat_membros (chat_id, user_id)
        select c.id, new.id from public.chats c where c.tipo = 'avisos'
        on conflict do nothing;
    exception when others then
        raise warning 'não foi possível colocar % no Avisos: %', new.id, sqlerrm;
    end;
    return new;
end;
$$;

create trigger avisos_entrar_no_cadastro
after insert on auth.users
for each row execute function public.entrar_no_avisos();

-- função interna: só o gatilho chama
revoke execute on function public.entrar_no_avisos() from public, anon, authenticated;


-- ===== a responsável pelo Avisos =====
-- Chamada só pelo painel (SQL Editor). A pessoa vira a única admin do Avisos.
create function public.definir_responsavel_do_avisos(responsavel uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    id_avisos uuid;
begin
    if responsavel is null or not exists (select 1 from public.perfis where id = responsavel) then
        raise exception 'usuario_nao_encontrado';
    end if;

    select id into id_avisos from public.chats where tipo = 'avisos';
    if id_avisos is null then
        raise exception 'avisos_nao_existe';
    end if;

    insert into public.chat_membros (chat_id, user_id, admin)
    values (id_avisos, responsavel, true)
    on conflict (chat_id, user_id) do update set admin = true;

    -- só uma responsável: tira o admin de todos os outros
    update public.chat_membros set admin = false
    where chat_id = id_avisos and user_id <> responsavel and admin;
end;
$$;

-- função interna: o app não chama
revoke execute on function public.definir_responsavel_do_avisos(uuid) from public, anon, authenticated;


-- ===== regras de toda mensagem nova, aplicadas antes de gravar =====
-- * mensagem de sistema passa direto (só as funções do banco criam; a RLS barra o app)
-- * chat só dos admins: quem não é admin recebe so_admins_enviam. Quem não é membro não
--   recebe erro aqui; a RLS recusa logo depois
-- * arquivo fora do Avisos: o app não escolhe quantos precisam baixar, o banco conta os
--   membros menos o autor. No Avisos e no texto, não há contagem (nulo)
create function public.antes_de_inserir_mensagem()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    chat_so_admins boolean;
    e_admin boolean;
    e_membro boolean;
    tipo_do_chat text;
begin
    if new.tipo = 'sistema' then
        return new;
    end if;

    select c.so_admins_enviam, c.tipo into chat_so_admins, tipo_do_chat
    from public.chats c where c.id = new.chat_id;

    select true, m.admin into e_membro, e_admin
    from public.chat_membros m
    where m.chat_id = new.chat_id and m.user_id = new.autor_id;

    if coalesce(e_membro, false) and coalesce(chat_so_admins, false) and not coalesce(e_admin, false) then
        raise exception 'so_admins_enviam';
    end if;

    if new.tipo in ('imagem', 'video', 'audio') and tipo_do_chat is distinct from 'avisos' then
        new.destinatarios := (
            select count(*)::int from public.chat_membros m
            where m.chat_id = new.chat_id and m.user_id <> new.autor_id
        );
    else
        new.destinatarios := null;
    end if;

    return new;
end;
$$;

create trigger mensagens_antes_de_inserir
before insert on public.mensagens
for each row execute function public.antes_de_inserir_mensagem();

-- função interna: só o gatilho chama
revoke execute on function public.antes_de_inserir_mensagem() from public, anon, authenticated;
