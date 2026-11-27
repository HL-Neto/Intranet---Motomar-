-- 1) perfis: nome, email e número de cada usuário numa tabela que o app pode ler
-- 2) arquivos do chat têm prazo: 30 horas para o destinatário baixar; depois disso
--    são apagados sozinhos e só voltam se quem enviou reenviar


-- =====================================================================
-- 1) PERFIS
-- =====================================================================

-- email pode ser nulo para nunca travar um cadastro (o trigger abaixo roda dentro do cadastro)
create table public.perfis (
    id uuid primary key references auth.users (id) on delete cascade,
    email text,
    login text,
    numero text,
    created_at timestamptz not null default now()
);

-- busca por email sem diferenciar maiúsculas, e um perfil por email
create unique index perfis_email_idx on public.perfis (lower(email));

-- qualquer usuário logado vê os perfis (é a lista de funcionários da intranet).
-- Ninguém altera pelo app: login e número mudam só pelo painel do Supabase,
-- assim ninguém troca o próprio nome para se passar por outra pessoa.
alter table public.perfis enable row level security;

create policy "logados veem os perfis" on public.perfis
for select to authenticated
using (true);

grant select on public.perfis to authenticated;


-- ===== o perfil nasce sozinho no cadastro =====

create function public.criar_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.perfis (id, email, login, numero)
    values (new.id, new.email, new.raw_user_meta_data ->> 'login', new.raw_user_meta_data ->> 'number')
    on conflict (id) do nothing;
    return new;
end;
$$;

create trigger perfis_criar_no_cadastro
after insert on auth.users
for each row execute function public.criar_perfil();


-- ===== se o email mudar no Supabase Auth, o perfil acompanha =====

create function public.atualizar_email_do_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    update public.perfis set email = new.email where id = new.id;
    return new;
end;
$$;

create trigger perfis_atualizar_email
after update of email on auth.users
for each row
when (old.email is distinct from new.email)
execute function public.atualizar_email_do_perfil();


-- ===== perfis de quem já estava cadastrado =====

insert into public.perfis (id, email, login, numero, created_at)
select id, email, raw_user_meta_data ->> 'login', raw_user_meta_data ->> 'number', created_at
from auth.users
on conflict (id) do nothing;

-- só o banco (as funções acima) usa estas; ninguém chama pela API
revoke execute on function public.criar_perfil() from public, anon, authenticated;
revoke execute on function public.atualizar_email_do_perfil() from public, anon, authenticated;


-- ===== as funções de contatos e chat passam a ler de perfis =====
-- (mesmos nomes, argumentos e respostas: o app não precisa mudar)

create or replace function public.adicionar_contato(email_contato text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    eu uuid := auth.uid();
    outro uuid;
    novo uuid;
begin
    if eu is null then
        raise exception 'nao_logado';
    end if;

    select id into outro
    from public.perfis
    where lower(email) = lower(trim(email_contato));

    if outro is null then
        raise exception 'usuario_nao_encontrado';
    end if;

    if outro = eu then
        raise exception 'contato_e_voce';
    end if;

    insert into public.contatos (user_id, contato_user_id)
    values (eu, outro)
    on conflict (user_id, contato_user_id) do nothing
    returning id into novo;

    if novo is null then
        raise exception 'contato_ja_existe';
    end if;

    return novo;
end;
$$;

create or replace function public.listar_contatos()
returns table (id uuid, email text, login text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
    select ct.id, p.email, p.login, ct.created_at
    from public.contatos ct
    join public.perfis p on p.id = ct.contato_user_id
    where ct.user_id = (select auth.uid())
    order by ct.created_at desc;
$$;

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
    join public.perfis p
      on p.id = case when c.user_a = (select auth.uid()) then c.user_b else c.user_a end
    where c.id = id_chat
      and (select auth.uid()) in (c.user_a, c.user_b);
$$;

create or replace function public.listar_conversas()
returns table (chat_id uuid, outro_id uuid, email text, login text, e_contato boolean, ultima_em timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
    select c.id,
           p.id,
           p.email,
           p.login,
           exists (
               select 1 from public.contatos ct
               where ct.user_id = (select auth.uid()) and ct.contato_user_id = p.id
           ),
           ultima.em
    from public.chats c
    join public.perfis p
      on p.id = case when c.user_a = (select auth.uid()) then c.user_b else c.user_a end
    join lateral (
        select max(m.created_at) as em from public.mensagens m where m.chat_id = c.id
    ) ultima on ultima.em is not null
    where (select auth.uid()) in (c.user_a, c.user_b)
    order by ultima.em desc;
$$;


-- =====================================================================
-- 2) PRAZO DE 30 HORAS PARA BAIXAR OS ARQUIVOS
-- =====================================================================

-- quando o arquivo foi apagado sem ninguém baixar (o outro caso é baixado_em)
alter table public.mensagens add column expirado_em timestamptz;

-- acha rápido a mensagem de um arquivo (usado na regra de download abaixo)
create index mensagens_arquivo_path_idx on public.mensagens (arquivo_path) where arquivo_path is not null;


-- ===== só dá para baixar dentro das 30 horas =====
-- mesmo que a limpeza automática ainda não tenha passado, o Storage já recusa o download

drop policy "membros baixam arquivos do chat" on storage.objects;

create policy "membros baixam arquivos do chat em até 30 horas" on storage.objects
for select to authenticated
using (
    bucket_id = 'chat-arquivos'
    and (storage.foldername(name))[1] in (select id::text from public.chats where (select auth.uid()) in (user_a, user_b))
    and exists (
        select 1 from public.mensagens m
        where m.arquivo_path = objects.name
          and m.created_at > now() - interval '30 hours'
    )
);


-- ===== o que a limpeza automática deve apagar =====
-- usada pela Edge Function limpar-arquivos (supabase/functions/limpar-arquivos), que roda de hora em hora

create function public.arquivos_vencidos()
returns table (mensagem_id uuid, caminho text)
language sql
stable
security definer
set search_path = ''
as $$
    (
        -- arquivos com mais de 30 horas que o destinatário não baixou
        select m.id, m.arquivo_path
        from public.mensagens m
        where m.arquivo_path is not null
          and m.created_at < now() - interval '30 hours'

        union all

        -- arquivos soltos: o envio subiu o arquivo mas falhou antes de criar a mensagem
        select null, o.name
        from storage.objects o
        where o.bucket_id = 'chat-arquivos'
          and o.created_at < now() - interval '30 hours'
          and not exists (select 1 from public.mensagens m where m.arquivo_path = o.name)
    )
    limit 500;
$$;

-- depois de apagar do Storage, a Edge Function marca as mensagens como expiradas
create function public.marcar_arquivos_expirados(ids uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
    update public.mensagens
    set arquivo_path = null,
        expirado_em = now()
    where id = any(ids)
      and arquivo_path is not null;
$$;

-- só a Edge Function (com a chave service_role) chama estas duas
revoke execute on function public.arquivos_vencidos() from public, anon, authenticated;
revoke execute on function public.marcar_arquivos_expirados(uuid[]) from public, anon, authenticated;
grant execute on function public.arquivos_vencidos() to service_role;
grant execute on function public.marcar_arquivos_expirados(uuid[]) to service_role;
