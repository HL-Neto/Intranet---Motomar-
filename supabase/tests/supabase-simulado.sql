-- O mínimo do Supabase para as migrações rodarem num Postgres comum (PGlite) nos testes.
-- No Supabase de verdade tudo isto já existe; aqui é só uma imitação simplificada.

-- papéis (roles): anon = visitante sem login, authenticated = usuário logado,
-- service_role = servidor com a chave secreta (ignora as regras de RLS)
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

-- ===== auth: usuários e quem está logado =====
create schema auth;

create table auth.users (
    id uuid primary key,
    email varchar(255),
    raw_user_meta_data jsonb,
    created_at timestamptz not null default now()
);

-- no Supabase, auth.uid() lê o id do usuário do token de login; aqui lê de uma configuração
create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

-- ===== storage: arquivos =====
create schema storage;

create table storage.buckets (
    id text primary key,
    name text not null,
    public boolean default false,
    file_size_limit bigint,
    allowed_mime_types text[]
);

create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets (id),
    name text,
    owner uuid default auth.uid(),
    owner_id text default (auth.uid())::text,
    created_at timestamptz not null default now()
);

alter table storage.objects enable row level security;

-- mesma implementação do Supabase: "pasta/sub/arquivo" -> {pasta, sub}
create function storage.foldername(name text) returns text[] language plpgsql immutable as $$
declare _parts text[];
begin
    select string_to_array(name, '/') into _parts;
    return _parts[1:array_length(_parts, 1) - 1];
end
$$;

-- ===== realtime =====
create publication supabase_realtime;

-- ===== permissões que o Supabase já dá =====
grant usage on schema public, auth, storage to anon, authenticated, service_role;
grant select, insert, delete on storage.objects to authenticated;
grant select, insert, update, delete on storage.objects to service_role;
