-- O contato passa a apontar para outro usuário da intranet.
-- O navegador não pode ler auth.users, então a busca por email e a lista
-- de contatos rodam no banco, em duas funções chamadas pelo app.


-- ===== quem é o contato =====
-- (a tabela contatos precisa estar vazia para a coluna nova entrar como obrigatória)

alter table public.contatos
    add column contato_user_id uuid not null references auth.users (id) on delete cascade,
    add constraint contatos_sem_repetir unique (user_id, contato_user_id),
    add constraint contatos_nao_e_voce check (user_id <> contato_user_id);

create index contatos_contato_user_id_idx on public.contatos (contato_user_id);


-- ===== adicionar contato pelo email =====
-- Erros que o app trata: usuario_nao_encontrado, contato_e_voce, contato_ja_existe, nao_logado

create function public.adicionar_contato(email_contato text)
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
    from auth.users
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


-- ===== listar os meus contatos =====
-- Devolve só os contatos de quem está logado, com email e login de cada um

create function public.listar_contatos()
returns table (id uuid, email text, login text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
    select ct.id, u.email::text, u.raw_user_meta_data ->> 'login', ct.created_at
    from public.contatos ct
    join auth.users u on u.id = ct.contato_user_id
    where ct.user_id = (select auth.uid())
    order by ct.created_at desc;
$$;


-- ===== só usuários logados podem chamar as funções =====

revoke execute on function public.adicionar_contato(text) from public, anon;
revoke execute on function public.listar_contatos() from public, anon;
grant execute on function public.adicionar_contato(text) to authenticated;
grant execute on function public.listar_contatos() to authenticated;
