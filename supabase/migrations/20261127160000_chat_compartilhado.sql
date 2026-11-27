-- Chat compartilhado entre duas pessoas e arquivos que só ficam no servidor até o destinatário baixar.
--
-- Regras:
--   * contato é de um lado só: se só o Bruno adicionou a Ana, ela está na lista dele e ele não está na dela
--   * o chat é dos dois: Bruno e Ana veem e escrevem no mesmo chat
--   * a Ana vê a conversa mesmo sem ter o Bruno nos contatos, e decide se adiciona
--   * imagem/vídeo/áudio fica no Storage até o destinatário baixar; aí sai do servidor
--     e fica só nos aparelhos (quem enviou já tem o arquivo, quem recebeu acabou de baixar)


-- ===== sai a estrutura antiga (chat preso ao contato e uma tabela por tipo) =====
-- as tabelas estavam vazias; os contatos continuam como estão

drop trigger if exists contatos_criar_chat on public.contatos;
drop function if exists public.criar_chat_do_contato();
drop table if exists public.pic, public.vid, public.aud, public.img, public.msg, public.chat;


-- ===== chats: sempre entre duas pessoas =====
-- user_a é sempre o menor id do par, então Bruno+Ana e Ana+Bruno caem no mesmo chat

create table public.chats (
    id uuid primary key default gen_random_uuid(),
    user_a uuid not null references auth.users (id) on delete cascade,
    user_b uuid not null references auth.users (id) on delete cascade,
    created_at timestamptz not null default now(),
    constraint chats_par_em_ordem check (user_a < user_b),
    constraint chats_um_por_par unique (user_a, user_b)
);

create index chats_user_b_idx on public.chats (user_b);


-- ===== mensagens: texto, imagem, vídeo ou áudio =====

create table public.mensagens (
    id uuid primary key default gen_random_uuid(),
    chat_id uuid not null references public.chats (id) on delete cascade,
    autor_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
    tipo text not null default 'texto' check (tipo in ('texto', 'imagem', 'video', 'audio')),
    texto text,
    arquivo_path text,       -- caminho no Storage ("<chat_id>/<id da mensagem>"); vira null quando sai do servidor
    arquivo_nome text,
    arquivo_mime text,
    arquivo_tamanho bigint,
    baixado_em timestamptz,  -- quando o destinatário baixou
    created_at timestamptz not null default now(),

    constraint mensagens_texto_preenchido check (tipo <> 'texto' or length(trim(texto)) > 0),
    constraint mensagens_arquivo_com_nome check (tipo = 'texto' or arquivo_nome is not null),
    constraint mensagens_arquivo_no_proprio_chat check (arquivo_path is null or split_part(arquivo_path, '/', 1) = chat_id::text)
);

-- carregar a conversa de 50 em 50, da mais nova para a mais antiga
create index mensagens_chat_data_idx on public.mensagens (chat_id, created_at desc);


-- ===== segurança: só os dois do chat veem e escrevem =====

alter table public.chats enable row level security;
alter table public.mensagens enable row level security;

create policy "membros veem o chat" on public.chats
for select to authenticated
using ((select auth.uid()) in (user_a, user_b));

create policy "membros veem as mensagens" on public.mensagens
for select to authenticated
using (chat_id in (select id from public.chats where (select auth.uid()) in (user_a, user_b)));

-- cada um só manda mensagem em nome dele, e não pode marcar como baixada
create policy "membros mandam mensagens" on public.mensagens
for insert to authenticated
with check (
    autor_id = (select auth.uid())
    and baixado_em is null
    and chat_id in (select id from public.chats where (select auth.uid()) in (user_a, user_b))
);

-- chats só nascem pela função abrir_chat; mensagens não são editadas pelo app
grant select on public.chats to authenticated;
grant select, insert on public.mensagens to authenticated;


-- ===== abrir (ou criar) o chat com um contato =====
-- recebe o id da linha em contatos; devolve o id do chat, que é o mesmo para os dois

create function public.abrir_chat(id_contato uuid)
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

    return id_chat;
end;
$$;


-- ===== dados da outra pessoa do chat =====
-- usado no topo da conversa; e_contato diz se ela já está na minha lista

create function public.info_chat(id_chat uuid)
returns table (outro_id uuid, email text, login text, e_contato boolean)
language sql
stable
security definer
set search_path = ''
as $$
    select u.id,
           u.email::text,
           u.raw_user_meta_data ->> 'login',
           exists (
               select 1 from public.contatos ct
               where ct.user_id = (select auth.uid()) and ct.contato_user_id = u.id
           )
    from public.chats c
    join auth.users u
      on u.id = case when c.user_a = (select auth.uid()) then c.user_b else c.user_a end
    where c.id = id_chat
      and (select auth.uid()) in (c.user_a, c.user_b);
$$;


-- ===== minhas conversas =====
-- só aparecem chats com pelo menos uma mensagem (abrir e não escrever não manda nada para o outro)

create function public.listar_conversas()
returns table (chat_id uuid, outro_id uuid, email text, login text, e_contato boolean, ultima_em timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
    select c.id,
           u.id,
           u.email::text,
           u.raw_user_meta_data ->> 'login',
           exists (
               select 1 from public.contatos ct
               where ct.user_id = (select auth.uid()) and ct.contato_user_id = u.id
           ),
           ultima.em
    from public.chats c
    join auth.users u
      on u.id = case when c.user_a = (select auth.uid()) then c.user_b else c.user_a end
    join lateral (
        select max(m.created_at) as em from public.mensagens m where m.chat_id = c.id
    ) ultima on ultima.em is not null
    where (select auth.uid()) in (c.user_a, c.user_b)
    order by ultima.em desc;
$$;


-- ===== destinatário confirma que baixou =====
-- o app baixa o arquivo, guarda no aparelho, apaga do Storage e então chama esta função
-- erros: nao_logado, mensagem_nao_encontrada, voce_enviou, sem_arquivo

create function public.confirmar_download(id_mensagem uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    eu uuid := auth.uid();
    msg record;
begin
    if eu is null then
        raise exception 'nao_logado';
    end if;

    select m.autor_id, m.tipo into msg
    from public.mensagens m
    join public.chats c on c.id = m.chat_id
    where m.id = id_mensagem
      and eu in (c.user_a, c.user_b);

    if not found then
        raise exception 'mensagem_nao_encontrada';
    end if;

    if msg.autor_id = eu then
        raise exception 'voce_enviou';
    end if;

    if msg.tipo = 'texto' then
        raise exception 'sem_arquivo';
    end if;

    update public.mensagens
    set arquivo_path = null,
        baixado_em = coalesce(baixado_em, now())
    where id = id_mensagem;
end;
$$;


revoke execute on function public.abrir_chat(uuid) from public, anon;
revoke execute on function public.info_chat(uuid) from public, anon;
revoke execute on function public.listar_conversas() from public, anon;
revoke execute on function public.confirmar_download(uuid) from public, anon;
grant execute on function public.abrir_chat(uuid) to authenticated;
grant execute on function public.info_chat(uuid) to authenticated;
grant execute on function public.listar_conversas() to authenticated;
grant execute on function public.confirmar_download(uuid) to authenticated;


-- ===== Storage: onde os arquivos esperam o destinatário baixar =====
-- bucket privado, até 50 MB por arquivo, só imagem/vídeo/áudio
-- cada arquivo fica na pasta do chat: "<chat_id>/<id da mensagem>"

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-arquivos', 'chat-arquivos', false, 52428800, array['image/*', 'video/*', 'audio/*'])
on conflict (id) do nothing;

create policy "membros enviam arquivos no chat" on storage.objects
for insert to authenticated
with check (
    bucket_id = 'chat-arquivos'
    and (storage.foldername(name))[1] in (select id::text from public.chats where (select auth.uid()) in (user_a, user_b))
);

create policy "membros baixam arquivos do chat" on storage.objects
for select to authenticated
using (
    bucket_id = 'chat-arquivos'
    and (storage.foldername(name))[1] in (select id::text from public.chats where (select auth.uid()) in (user_a, user_b))
);

create policy "membros apagam arquivos do chat" on storage.objects
for delete to authenticated
using (
    bucket_id = 'chat-arquivos'
    and (storage.foldername(name))[1] in (select id::text from public.chats where (select auth.uid()) in (user_a, user_b))
);


-- ===== tempo real: mensagem nova aparece na hora para o outro =====

alter publication supabase_realtime add table public.mensagens;
