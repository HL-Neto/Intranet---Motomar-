-- Estrutura: usuário -> contatos -> chat (um por contato) -> pic / vid / aud / img / msg
-- As tabelas começam vazias. As colunas de conteúdo serão adicionadas depois.
-- Apagar um usuário apaga os contatos dele; apagar um contato apaga o chat e tudo dentro dele.
--
-- HISTÓRICO: esta foi a primeira versão. O chat preso ao contato e as tabelas
-- pic/vid/aud/img/msg foram substituídos em 20261127160000_chat_compartilhado.sql.
-- O arquivo fica aqui para que rodar todas as migrações em ordem monte o banco atual.


-- ===== contatos: cada linha pertence a um usuário =====

create table public.contatos (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
    created_at timestamptz not null default now()
);

create index contatos_user_id_idx on public.contatos (user_id);


-- ===== chat: um por contato =====

create table public.chat (
    id uuid primary key default gen_random_uuid(),
    contato_id uuid not null unique references public.contatos (id) on delete cascade,
    created_at timestamptz not null default now()
);


-- ===== conteúdo do chat =====

create table public.pic (
    id uuid primary key default gen_random_uuid(),
    chat_id uuid not null references public.chat (id) on delete cascade,
    created_at timestamptz not null default now()
);

create table public.vid (
    id uuid primary key default gen_random_uuid(),
    chat_id uuid not null references public.chat (id) on delete cascade,
    created_at timestamptz not null default now()
);

create table public.aud (
    id uuid primary key default gen_random_uuid(),
    chat_id uuid not null references public.chat (id) on delete cascade,
    created_at timestamptz not null default now()
);

create table public.img (
    id uuid primary key default gen_random_uuid(),
    chat_id uuid not null references public.chat (id) on delete cascade,
    created_at timestamptz not null default now()
);

create table public.msg (
    id uuid primary key default gen_random_uuid(),
    chat_id uuid not null references public.chat (id) on delete cascade,
    created_at timestamptz not null default now()
);

create index pic_chat_id_idx on public.pic (chat_id);
create index vid_chat_id_idx on public.vid (chat_id);
create index aud_chat_id_idx on public.aud (chat_id);
create index img_chat_id_idx on public.img (chat_id);
create index msg_chat_id_idx on public.msg (chat_id);


-- ===== cria o chat sozinho quando um contato é adicionado =====
-- security definer porque o usuário não tem permissão de inserir em chat diretamente

create function public.criar_chat_do_contato()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.chat (contato_id) values (new.id);
    return new;
end;
$$;

create trigger contatos_criar_chat
after insert on public.contatos
for each row execute function public.criar_chat_do_contato();


-- ===== segurança: cada usuário só enxerga e mexe no que é dele =====

alter table public.contatos enable row level security;
alter table public.chat enable row level security;
alter table public.pic enable row level security;
alter table public.vid enable row level security;
alter table public.aud enable row level security;
alter table public.img enable row level security;
alter table public.msg enable row level security;

create policy "dono gerencia os seus contatos" on public.contatos
for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

-- chat só pode ser lido: ele nasce pelo trigger e some junto com o contato
create policy "dono vê o chat dos seus contatos" on public.chat
for select to authenticated
using (contato_id in (select id from public.contatos where user_id = (select auth.uid())));

create policy "dono gerencia pic dos seus chats" on public.pic
for all to authenticated
using (chat_id in (select c.id from public.chat c join public.contatos ct on ct.id = c.contato_id where ct.user_id = (select auth.uid())))
with check (chat_id in (select c.id from public.chat c join public.contatos ct on ct.id = c.contato_id where ct.user_id = (select auth.uid())));

create policy "dono gerencia vid dos seus chats" on public.vid
for all to authenticated
using (chat_id in (select c.id from public.chat c join public.contatos ct on ct.id = c.contato_id where ct.user_id = (select auth.uid())))
with check (chat_id in (select c.id from public.chat c join public.contatos ct on ct.id = c.contato_id where ct.user_id = (select auth.uid())));

create policy "dono gerencia aud dos seus chats" on public.aud
for all to authenticated
using (chat_id in (select c.id from public.chat c join public.contatos ct on ct.id = c.contato_id where ct.user_id = (select auth.uid())))
with check (chat_id in (select c.id from public.chat c join public.contatos ct on ct.id = c.contato_id where ct.user_id = (select auth.uid())));

create policy "dono gerencia img dos seus chats" on public.img
for all to authenticated
using (chat_id in (select c.id from public.chat c join public.contatos ct on ct.id = c.contato_id where ct.user_id = (select auth.uid())))
with check (chat_id in (select c.id from public.chat c join public.contatos ct on ct.id = c.contato_id where ct.user_id = (select auth.uid())));

create policy "dono gerencia msg dos seus chats" on public.msg
for all to authenticated
using (chat_id in (select c.id from public.chat c join public.contatos ct on ct.id = c.contato_id where ct.user_id = (select auth.uid())))
with check (chat_id in (select c.id from public.chat c join public.contatos ct on ct.id = c.contato_id where ct.user_id = (select auth.uid())));
