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
-- * a data é sempre a do banco (vale até para a mensagem de sistema): uma data escolhida pelo
--   app poderia pôr um arquivo no futuro, e ele nunca venceria nem sairia do servidor
-- * o arquivo da mensagem fica em "<chat>/<id desta mensagem>", nunca em outro caminho: sem
--   isso, quem voltou ao grupo poderia criar uma mensagem nova apontando para um arquivo
--   enviado antes de ele entrar, e assim baixá-lo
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
    new.created_at := now();

    -- o id já vem preenchido aqui (o valor padrão entra antes deste gatilho)
    if new.arquivo_path is distinct from null
       and new.arquivo_path <> new.chat_id::text || '/' || new.id::text then
        raise exception 'arquivo_invalido';
    end if;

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

    -- "is distinct from": sem autor (só o painel grava assim), todos os membros contam
    if new.tipo in ('imagem', 'video', 'audio') and tipo_do_chat is distinct from 'avisos' then
        new.destinatarios := (
            select count(*)::int from public.chat_membros m
            where m.chat_id = new.chat_id and m.user_id is distinct from new.autor_id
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


-- =====================================================================
-- 3) GRUPOS LIVRES E SETORES
-- =====================================================================
-- Funcionam como os grupos do WhatsApp: qualquer um cria um grupo e vira o admin; os admins
-- cuidam dos membros e do nome. O setor é um grupo criado pelo painel, com um supervisor admin.
-- Toda mudança deixa uma mensagem de sistema no chat ("ana adicionou carla").
-- Erros: nao_logado, nao_e_membro, nao_e_admin, nao_e_grupo, operacao_no_avisos, nome_vazio,
-- nome_longo, grupo_sem_membros, remover_voce, ultimo_admin, usuario_nao_encontrado.


-- ===== funções internas =====

-- o nome que aparece para os outros: login, senão e-mail, senão "Sem nome" (igual ao app)
create function public.nome_de(usuario uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
    select coalesce(
        (select coalesce(nullif(p.login, ''), nullif(p.email, '')) from public.perfis p where p.id = usuario),
        'Sem nome'
    );
$$;

-- a regra do nome de grupo e de setor, num lugar só: sem espaços nas pontas, não vazio, até 60
-- caracteres (o mesmo limite da tabela chats). Devolve o nome já limpo.
create function public.limpar_nome_de_grupo(texto_bruto text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
    limpo text := trim(texto_bruto);
begin
    if limpo is null or limpo = '' then
        raise exception 'nome_vazio';
    end if;
    if char_length(limpo) > 60 then
        raise exception 'nome_longo';
    end if;
    return limpo;
end;
$$;

-- grava o aviso automático no chat; o autor é quem fez a ação
create function public.registrar_no_grupo(id_chat uuid, autor uuid, texto text)
returns void
language sql
security definer
set search_path = ''
as $$
    insert into public.mensagens (chat_id, autor_id, tipo, texto)
    values (id_chat, autor, 'sistema', texto);
$$;

-- confere que sou membro de um grupo ou setor e devolve a minha linha de chat_membros.
-- Trava a linha do chat: duas saídas ao mesmo tempo esperam uma pela outra e o grupo nunca
-- fica sem admin.
create function public.exigir_membro_de_grupo(id_chat uuid)
returns public.chat_membros
language plpgsql
security definer
set search_path = ''
as $$
declare
    eu uuid := auth.uid();
    tipo_do_chat text;
    minha public.chat_membros;
begin
    if eu is null then
        raise exception 'nao_logado';
    end if;

    select c.tipo into tipo_do_chat from public.chats c where c.id = id_chat for update;

    select * into minha from public.chat_membros m where m.chat_id = id_chat and m.user_id = eu;
    -- chat que não existe e chat de que não faço parte têm a mesma resposta: não revela nada
    if not found then
        raise exception 'nao_e_membro';
    end if;

    -- o Avisos e o chat a dois têm regras próprias: estas funções não valem para eles
    if tipo_do_chat = 'avisos' then
        raise exception 'operacao_no_avisos';
    end if;
    if tipo_do_chat = 'direto' then
        raise exception 'nao_e_grupo';
    end if;

    return minha;
end;
$$;

-- o mesmo, e ainda exige que eu seja admin
create function public.exigir_admin_de_grupo(id_chat uuid)
returns public.chat_membros
language plpgsql
security definer
set search_path = ''
as $$
declare
    minha public.chat_membros;
begin
    minha := public.exigir_membro_de_grupo(id_chat);
    if not minha.admin then
        raise exception 'nao_e_admin';
    end if;
    return minha;
end;
$$;

revoke execute on function public.nome_de(uuid) from public, anon, authenticated;
revoke execute on function public.limpar_nome_de_grupo(text) from public, anon, authenticated;
revoke execute on function public.registrar_no_grupo(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function public.exigir_membro_de_grupo(uuid) from public, anon, authenticated;
revoke execute on function public.exigir_admin_de_grupo(uuid) from public, anon, authenticated;


-- ===== criar =====

create function public.criar_grupo(nome_do_grupo text, membros uuid[])
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    eu uuid := auth.uid();
    nome_limpo text;
    outros uuid[];
    id_novo uuid;
begin
    if eu is null then
        raise exception 'nao_logado';
    end if;
    nome_limpo := public.limpar_nome_de_grupo(nome_do_grupo);

    -- só entra quem existe, sem repetir e sem contar a mim mesmo
    select array_agg(p.id) into outros
    from public.perfis p
    where p.id = any(membros) and p.id <> eu;
    if outros is null then
        raise exception 'grupo_sem_membros';
    end if;

    insert into public.chats (tipo, nome) values ('grupo', nome_limpo) returning id into id_novo;

    insert into public.chat_membros (chat_id, user_id, admin) values (id_novo, eu, true);
    insert into public.chat_membros (chat_id, user_id)
    select id_novo, u from unnest(outros) as u;

    perform public.registrar_no_grupo(id_novo, eu, public.nome_de(eu) || ' criou o grupo "' || nome_limpo || '"');
    return id_novo;
end;
$$;


-- ===== administrar =====

create function public.adicionar_membros(id_chat uuid, membros uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    eu uuid := auth.uid();
    nomes text;
begin
    perform public.exigir_admin_de_grupo(id_chat);

    -- quem já é membro fica de fora (on conflict); quem saiu antes entra de novo com data nova
    with novos as (
        insert into public.chat_membros (chat_id, user_id)
        select id_chat, p.id from public.perfis p where p.id = any(membros)
        on conflict do nothing
        returning user_id
    )
    select string_agg(public.nome_de(n.user_id), ', ' order by public.nome_de(n.user_id)) into nomes
    from novos n;

    -- ninguém entrou: nada a registrar
    if nomes is not null then
        perform public.registrar_no_grupo(id_chat, eu, public.nome_de(eu) || ' adicionou ' || nomes);
    end if;
end;
$$;

create function public.remover_membro(id_chat uuid, usuario uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    eu uuid := auth.uid();
begin
    perform public.exigir_admin_de_grupo(id_chat);

    -- para sair, existe sair_do_grupo (que cuida de passar o admin adiante)
    if usuario = eu then
        raise exception 'remover_voce';
    end if;

    perform public.ajustar_destinatarios(id_chat, usuario,
        (select m.entrou_em from public.chat_membros m where m.chat_id = id_chat and m.user_id = usuario));
    delete from public.chat_membros m where m.chat_id = id_chat and m.user_id = usuario;
    -- quem não estava no grupo: não é erro e não deixa mensagem
    if found then
        perform public.registrar_no_grupo(id_chat, eu, public.nome_de(eu) || ' removeu ' || public.nome_de(usuario));
    end if;
end;
$$;

create function public.sair_do_grupo(id_chat uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    eu uuid := auth.uid();
    promovido uuid;
begin
    perform public.exigir_membro_de_grupo(id_chat);

    perform public.ajustar_destinatarios(id_chat, eu,
        (select m.entrou_em from public.chat_membros m where m.chat_id = id_chat and m.user_id = eu));
    delete from public.chat_membros m where m.chat_id = id_chat and m.user_id = eu;

    -- o último a sair apaga o grupo (mensagens e downloads vão junto, em cascata)
    if not exists (select 1 from public.chat_membros m where m.chat_id = id_chat) then
        delete from public.chats c where c.id = id_chat;
        return;
    end if;

    perform public.registrar_no_grupo(id_chat, eu, public.nome_de(eu) || ' saiu');

    -- grupo sem admin: o membro mais antigo assume (empate: menor user_id)
    if not exists (select 1 from public.chat_membros m where m.chat_id = id_chat and m.admin) then
        update public.chat_membros set admin = true
        where chat_id = id_chat
          and user_id = (
              select m.user_id from public.chat_membros m
              where m.chat_id = id_chat
              order by m.entrou_em, m.user_id
              limit 1
          )
        returning user_id into promovido;

        perform public.registrar_no_grupo(id_chat, promovido, public.nome_de(promovido) || ' agora é admin');
    end if;
end;
$$;

create function public.definir_admin(id_chat uuid, usuario uuid, e_admin boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    eu uuid := auth.uid();
    alvo public.chat_membros;
begin
    perform public.exigir_admin_de_grupo(id_chat);

    select * into alvo from public.chat_membros m where m.chat_id = id_chat and m.user_id = usuario;
    -- não é membro, ou já está como pedido: nada a fazer
    if not found or e_admin is null or alvo.admin = e_admin then
        return;
    end if;

    -- o grupo nunca fica sem admin
    if not e_admin and (select count(*) from public.chat_membros m where m.chat_id = id_chat and m.admin) = 1 then
        raise exception 'ultimo_admin';
    end if;

    update public.chat_membros m set admin = e_admin where m.chat_id = id_chat and m.user_id = usuario;

    if e_admin then
        perform public.registrar_no_grupo(id_chat, eu, public.nome_de(eu) || ' tornou ' || public.nome_de(usuario) || ' admin');
    elsif usuario = eu then
        perform public.registrar_no_grupo(id_chat, eu, public.nome_de(eu) || ' deixou de ser admin');
    else
        perform public.registrar_no_grupo(id_chat, eu, public.nome_de(eu) || ' tirou o admin de ' || public.nome_de(usuario));
    end if;
end;
$$;

create function public.renomear_grupo(id_chat uuid, novo_nome text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    eu uuid := auth.uid();
    nome_limpo text;
begin
    perform public.exigir_admin_de_grupo(id_chat);

    nome_limpo := public.limpar_nome_de_grupo(novo_nome);

    -- mesmo nome: nada a fazer (e nada a registrar)
    update public.chats c set nome = nome_limpo
    where c.id = id_chat and c.nome is distinct from nome_limpo;
    if found then
        perform public.registrar_no_grupo(id_chat, eu, public.nome_de(eu) || ' mudou o nome do grupo para "' || nome_limpo || '"');
    end if;
end;
$$;

create function public.definir_so_admins_enviam(id_chat uuid, ligado boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    eu uuid := auth.uid();
begin
    perform public.exigir_admin_de_grupo(id_chat);

    -- mesmo valor: nada a fazer (e nada a registrar)
    update public.chats c set so_admins_enviam = ligado
    where c.id = id_chat and c.so_admins_enviam is distinct from ligado and ligado is not null;
    if found then
        perform public.registrar_no_grupo(
            id_chat, eu,
            public.nome_de(eu) || case when ligado then ' ligou' else ' desligou' end || ' "só admins enviam"'
        );
    end if;
end;
$$;


-- ===== ler =====

-- dados do chat para a tela: só quem é membro vê, e o chat a dois fica de fora.
-- responsavel só existe no Avisos: é o admin (o mais antigo, se por acaso houver mais de um)
create function public.info_grupo(id_chat uuid)
returns table (tipo text, nome text, sou_admin boolean, so_admins_enviam boolean, membros int, responsavel text)
language sql
stable
security definer
set search_path = ''
as $$
    select c.tipo,
           c.nome,
           eu.admin,
           c.so_admins_enviam,
           (select count(*)::int from public.chat_membros m where m.chat_id = c.id),
           case when c.tipo = 'avisos' then (
               select public.nome_de(a.user_id) from public.chat_membros a
               where a.chat_id = c.id and a.admin
               order by a.entrou_em, a.user_id
               limit 1
           ) end
    from public.chats c
    join public.chat_membros eu on eu.chat_id = c.id and eu.user_id = (select auth.uid())
    where c.id = id_chat
      and c.tipo <> 'direto';
$$;

-- quem está no chat: admins primeiro, depois por ordem de entrada. Só para quem é membro.
create function public.listar_membros(id_chat uuid)
returns table (user_id uuid, login text, email text, admin boolean, entrou_em timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
    select m.user_id, p.login, p.email, m.admin, m.entrou_em
    from public.chat_membros m
    left join public.perfis p on p.id = m.user_id
    where m.chat_id = id_chat
      and public.sou_membro(id_chat)
    order by m.admin desc, m.entrou_em, m.user_id;
$$;


-- ===== setor (só o painel) =====
-- Chamada pelo SQL Editor. O supervisor vira o admin; depois o setor funciona como grupo.
create function public.criar_setor(nome_do_setor text, supervisor uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    nome_limpo text := public.limpar_nome_de_grupo(nome_do_setor);
    id_novo uuid;
begin
    if supervisor is null or not exists (select 1 from public.perfis p where p.id = supervisor) then
        raise exception 'usuario_nao_encontrado';
    end if;

    insert into public.chats (tipo, nome) values ('setor', nome_limpo) returning id into id_novo;
    insert into public.chat_membros (chat_id, user_id, admin) values (id_novo, supervisor, true);

    perform public.registrar_no_grupo(
        id_novo, supervisor,
        'Setor "' || nome_limpo || '" criado com ' || public.nome_de(supervisor) || ' como admin'
    );
    return id_novo;
end;
$$;


-- ===== quem pode chamar =====
revoke execute on function public.criar_grupo(text, uuid[]) from public, anon;
revoke execute on function public.adicionar_membros(uuid, uuid[]) from public, anon;
revoke execute on function public.remover_membro(uuid, uuid) from public, anon;
revoke execute on function public.sair_do_grupo(uuid) from public, anon;
revoke execute on function public.definir_admin(uuid, uuid, boolean) from public, anon;
revoke execute on function public.renomear_grupo(uuid, text) from public, anon;
revoke execute on function public.definir_so_admins_enviam(uuid, boolean) from public, anon;
revoke execute on function public.info_grupo(uuid) from public, anon;
revoke execute on function public.listar_membros(uuid) from public, anon;
grant execute on function public.criar_grupo(text, uuid[]) to authenticated;
grant execute on function public.adicionar_membros(uuid, uuid[]) to authenticated;
grant execute on function public.remover_membro(uuid, uuid) to authenticated;
grant execute on function public.sair_do_grupo(uuid) to authenticated;
grant execute on function public.definir_admin(uuid, uuid, boolean) to authenticated;
grant execute on function public.renomear_grupo(uuid, text) to authenticated;
grant execute on function public.definir_so_admins_enviam(uuid, boolean) to authenticated;
grant execute on function public.info_grupo(uuid) to authenticated;
grant execute on function public.listar_membros(uuid) to authenticated;

-- função do painel: o app não chama
revoke execute on function public.criar_setor(text, uuid) from public, anon, authenticated;


-- =====================================================================
-- 4) ARQUIVOS EM GRUPO E NO AVISOS
-- =====================================================================
-- Fora do Avisos, o arquivo sai do servidor quando todos os destinatários baixam, ou em 30 horas.
-- No Avisos, o arquivo fica 6 meses e o app não apaga.
-- Sequência do último download: confirmar_download (devolve true) -> o app remove do Storage
-- -> marcar_arquivos_baixados. A mensagem só é marcada depois que o arquivo realmente saiu.


-- ===== quem já baixou =====

-- quem sai do grupo deixa de ser destinatário do que ainda não baixou: sem isso, o arquivo
-- esperaria por uma pessoa que não pode mais baixar. Quem já baixou continua contado.
-- "is distinct from" e não "<>": o arquivo de uma conta apagada (autor nulo) também é ajustado
create function public.ajustar_destinatarios(id_chat uuid, usuario uuid, desde timestamptz)
returns void
language sql
security definer
set search_path = ''
as $$
    update public.mensagens m
    set destinatarios = m.destinatarios - 1
    where m.chat_id = id_chat
      and m.arquivo_path is not null
      and m.destinatarios is not null
      and m.autor_id is distinct from usuario
      and m.created_at >= desde
      and not exists (
          select 1 from public.downloads d
          where d.mensagem_id = m.id and d.user_id = usuario
      );
$$;

revoke execute on function public.ajustar_destinatarios(uuid, uuid, timestamptz) from public, anon, authenticated;

-- o app baixa o arquivo, guarda no aparelho e chama esta função. Devolve true quando todos os
-- destinatários já baixaram: aí o app remove o arquivo do Storage e chama marcar_arquivos_baixados.
-- erros: nao_logado, mensagem_nao_encontrada, voce_enviou, sem_arquivo, operacao_no_avisos
drop function public.confirmar_download(uuid);

create function public.confirmar_download(id_mensagem uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
    eu uuid := (select auth.uid());
    msg record;
    novo_download boolean;
begin
    if eu is null then
        raise exception 'nao_logado';
    end if;

    -- ver a mensagem já prova que eu era membro quando ela foi enviada
    select m.autor_id, m.tipo, c.tipo as tipo_chat into msg
    from public.mensagens m
    join public.chats c on c.id = m.chat_id
    where m.id = id_mensagem
      and m.created_at >= public.leitura_desde(m.chat_id);

    if not found then
        raise exception 'mensagem_nao_encontrada';
    end if;

    -- autor nulo (conta apagada) nunca sou eu: a comparação dá nulo e o erro não acontece
    if msg.autor_id = eu then
        raise exception 'voce_enviou';
    end if;

    if msg.tipo in ('texto', 'sistema') then
        raise exception 'sem_arquivo';
    end if;

    if msg.tipo_chat = 'avisos' then
        raise exception 'operacao_no_avisos';
    end if;

    insert into public.downloads (mensagem_id, user_id)
    values (id_mensagem, eu)
    on conflict do nothing;
    novo_download := found;

    if novo_download then
        update public.mensagens set baixados = baixados + 1 where id = id_mensagem;
    end if;

    return coalesce((select m.baixados >= m.destinatarios from public.mensagens m where m.id = id_mensagem), false);
end;
$$;

revoke execute on function public.confirmar_download(uuid) from public, anon;
grant execute on function public.confirmar_download(uuid) to authenticated;

-- depois que o arquivo saiu do Storage, a mensagem é marcada como baixada. Só marca se todos
-- baixaram e o arquivo não está mais no Storage: assim não dá para esconder um arquivo que
-- ainda existe. auth.uid() nulo é a Edge Function de limpeza (service_role).
create function public.marcar_arquivos_baixados(ids uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
    update public.mensagens m
    set arquivo_path = null, baixado_em = now()
    where m.id = any(ids)
      and m.arquivo_path is not null
      and m.destinatarios is not null and m.baixados >= m.destinatarios
      and ((select auth.uid()) is null or public.sou_membro(m.chat_id))   -- nulo = Edge Function (service_role)
      and not exists (select 1 from storage.objects o where o.bucket_id = 'chat-arquivos' and o.name = m.arquivo_path);
$$;

revoke execute on function public.marcar_arquivos_baixados(uuid[]) from public, anon;
grant execute on function public.marcar_arquivos_baixados(uuid[]) to authenticated, service_role;


-- ===== Storage: regras de enviar, baixar e apagar =====
-- security definer: as regras precisam enxergar todas as mensagens, não só as que o RLS libera.

-- arquivo que a própria pessoa subiu e que nenhuma mensagem usa (envio que falhou no meio)
create function public.arquivo_solto_de(caminho text, dono text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select dono = (select auth.uid())::text
       and not exists (select 1 from public.mensagens m where m.arquivo_path = caminho);
$$;

create function public.pode_enviar_arquivo(caminho text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select coalesce((select public.posso_enviar(c.id) from public.chats c where c.id::text = split_part(caminho, '/', 1)), false);
$$;

-- arquivo_solto_de também aparece aqui: no Supabase, remover um arquivo exige permissão de
-- ler e de apagar. Sem isso, o "desfazer envio" que a regra de apagar permite nunca funcionaria.
create function public.pode_baixar_arquivo(caminho text, dono text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1 from public.mensagens m join public.chats c on c.id = m.chat_id
        where m.arquivo_path = caminho
          and m.created_at >= public.leitura_desde(m.chat_id)
          -- os prazos andam junto com arquivos_vencidos() e app/lib/prazos.ts
          and m.created_at > now() - case when c.tipo = 'avisos' then interval '6 months' else interval '30 hours' end
    ) or public.arquivo_solto_de(caminho, dono);
$$;

create function public.pode_apagar_arquivo(caminho text, dono text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1 from public.mensagens m join public.chats c on c.id = m.chat_id
        where m.arquivo_path = caminho and c.tipo <> 'avisos'
          and m.destinatarios is not null and m.baixados >= m.destinatarios
          and public.sou_membro(m.chat_id)
    ) or public.arquivo_solto_de(caminho, dono);
$$;

revoke execute on function public.arquivo_solto_de(text, text) from public, anon;
revoke execute on function public.pode_enviar_arquivo(text) from public, anon;
revoke execute on function public.pode_baixar_arquivo(text, text) from public, anon;
revoke execute on function public.pode_apagar_arquivo(text, text) from public, anon;
grant execute on function public.arquivo_solto_de(text, text) to authenticated;
grant execute on function public.pode_enviar_arquivo(text) to authenticated;
grant execute on function public.pode_baixar_arquivo(text, text) to authenticated;
grant execute on function public.pode_apagar_arquivo(text, text) to authenticated;

drop policy "membros enviam arquivos no chat" on storage.objects;
drop policy "membros baixam arquivos do chat em até 30 horas" on storage.objects;
drop policy "membros apagam arquivos do chat" on storage.objects;

create policy "membros enviam arquivos onde podem escrever" on storage.objects
for insert to authenticated with check (bucket_id = 'chat-arquivos' and public.pode_enviar_arquivo(name));

create policy "membros baixam arquivos dentro do prazo" on storage.objects
for select to authenticated using (bucket_id = 'chat-arquivos' and public.pode_baixar_arquivo(name, owner_id));

create policy "arquivos saem do servidor só pelas regras" on storage.objects
for delete to authenticated using (bucket_id = 'chat-arquivos' and public.pode_apagar_arquivo(name, owner_id));


-- ===== o que a limpeza automática deve apagar =====
-- usada pela Edge Function limpar-arquivos, que roda de hora em hora
drop function public.arquivos_vencidos();

create function public.arquivos_vencidos()
returns table (mensagem_id uuid, caminho text, motivo text)
language sql
stable
security definer
set search_path = ''
as $$
    (
        -- fora do Avisos: todos os destinatários baixaram (ou quem faltava saiu), mas o arquivo ficou.
        -- Vem antes do prazo: passou de 30 horas com a conta completa continua sendo "baixado".
        select m.id, m.arquivo_path, 'baixado'
        from public.mensagens m join public.chats c on c.id = m.chat_id
        where m.arquivo_path is not null and c.tipo <> 'avisos'
          and m.destinatarios is not null and m.baixados >= m.destinatarios

        union all

        -- prazo vencido: 30 horas fora do Avisos, 6 meses no Avisos
        -- (anda junto com pode_baixar_arquivo() e app/lib/prazos.ts)
        select m.id, m.arquivo_path, 'vencido'
        from public.mensagens m join public.chats c on c.id = m.chat_id
        where m.arquivo_path is not null
          and not (c.tipo <> 'avisos' and m.destinatarios is not null and m.baixados >= m.destinatarios)
          and m.created_at < now() - case when c.tipo = 'avisos' then interval '6 months' else interval '30 hours' end

        union all

        -- arquivos soltos: subiram, mas a mensagem não foi criada (igual a antes)
        select null, o.name, 'solto'
        from storage.objects o
        where o.bucket_id = 'chat-arquivos'
          and o.created_at < now() - interval '30 hours'
          and not exists (select 1 from public.mensagens m where m.arquivo_path = o.name)
    )
    limit 500;
$$;

-- só a Edge Function (com a chave service_role) chama esta
revoke execute on function public.arquivos_vencidos() from public, anon, authenticated;
grant execute on function public.arquivos_vencidos() to service_role;


-- =====================================================================
-- 5) CONTA APAGADA
-- =====================================================================
-- Quando o painel apaga a conta de alguém (Authentication > Users):
--   * as mensagens da pessoa ficam no chat, sem autor (o app mostra "Conta removida"). Antes, a
--     exclusão em cascata levava tudo o que ela escreveu, até os comunicados do Avisos
--   * grupo ou setor em que ela era a única admin ganha admin novo: o membro mais antigo, como em
--     sair_do_grupo. Se ela era a última pessoa do grupo, o grupo é apagado
--   * o Avisos fica sem responsável até o painel escolher outra (definir_responsavel_do_avisos)
--   * o chat a dois continua saindo junto (é de duas pessoas, e uma delas não existe mais)


-- ===== as mensagens ficam, sem autor =====
-- autor_id nulo = conta apagada. A regra de envio continua exigindo autor_id = quem está logado,
-- então pelo app só a exclusão da conta deixa o autor nulo.
-- Quem compara autor_id precisa lembrar do nulo: ajustar_destinatarios usa "is distinct from".
alter table public.mensagens
    alter column autor_id drop not null,
    drop constraint mensagens_autor_id_fkey,
    add constraint mensagens_autor_id_fkey foreign key (autor_id) references auth.users (id) on delete set null;


-- ===== nenhum grupo fica sem admin =====
-- Roda antes de apagar a conta, enquanto a pessoa ainda está em chat_membros (depois, a cascata
-- tira ela de todos os chats). Só olha grupo e setor: a responsável do Avisos é escolhida pelo
-- painel, e o chat a dois não tem admin.
-- Apagar a conta nunca pode falhar por causa daqui: se algo der errado, fica só um aviso no log
-- (como em entrar_no_avisos) e a conta é apagada mesmo assim.
create function public.ajustar_grupos_da_conta_apagada()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    id_grupo uuid;
    era_admin boolean;
    promovido uuid;
begin
    begin
        -- trava cada grupo, como exigir_membro_de_grupo: uma saída ao mesmo tempo espera por esta
        for id_grupo, era_admin in
            select m.chat_id, m.admin
            from public.chat_membros m
            join public.chats c on c.id = m.chat_id
            where m.user_id = old.id and c.tipo in ('grupo', 'setor')
            order by m.chat_id
            for update of c
        loop
            if not exists (select 1 from public.chat_membros o where o.chat_id = id_grupo and o.user_id <> old.id) then
                -- era a última pessoa: o grupo vazio é apagado (mensagens e downloads vão junto)
                delete from public.chats c where c.id = id_grupo;

            elsif era_admin and not exists (
                select 1 from public.chat_membros o where o.chat_id = id_grupo and o.user_id <> old.id and o.admin
            ) then
                -- era a única admin: o membro mais antigo assume (empate: menor user_id)
                update public.chat_membros m set admin = true
                where m.chat_id = id_grupo
                  and m.user_id = (
                      select o.user_id from public.chat_membros o
                      where o.chat_id = id_grupo and o.user_id <> old.id
                      order by o.entrou_em, o.user_id
                      limit 1
                  )
                returning m.user_id into promovido;

                perform public.registrar_no_grupo(id_grupo, promovido, public.nome_de(promovido) || ' agora é admin');
            end if;
        end loop;
    exception when others then
        raise warning 'não foi possível ajustar os grupos da conta %: %', old.id, sqlerrm;
    end;
    return old;
end;
$$;

create trigger grupos_ajustar_ao_apagar_conta
before delete on auth.users
for each row execute function public.ajustar_grupos_da_conta_apagada();

-- função interna: só o gatilho chama
revoke execute on function public.ajustar_grupos_da_conta_apagada() from public, anon, authenticated;
