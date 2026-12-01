// Monta, na memória, um banco Postgres de verdade (PGlite) com o mínimo do Supabase
// e roda todas as migrações em ordem. Cada arquivo de teste cria o seu banco do zero.
//
// Rodar todos os testes:   node --test "supabase/tests/*.test.mjs"
// O PGlite precisa estar instalado no projeto (npm install -D @electric-sql/pglite)
// ou numa pasta indicada pela variável PGLITE_DIR.

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const pastaDosTestes = dirname(fileURLToPath(import.meta.url));
const pastaDasMigracoes = join(pastaDosTestes, "..", "migrations");

// Usuários de exemplo (o id é o que o Supabase guarda; o email é o que a pessoa digita)
export const ANA = "11111111-1111-1111-1111-111111111111";
export const BRUNO = "22222222-2222-2222-2222-222222222222";
export const CARLA = "33333333-3333-3333-3333-333333333333";
export const DIEGO = "44444444-4444-4444-4444-444444444444";

async function carregarPGlite() {
    if (process.env.PGLITE_DIR) {
        const caminho = join(process.env.PGLITE_DIR, "node_modules", "@electric-sql", "pglite", "dist", "index.js");
        return import(pathToFileURL(caminho).href);
    }
    return import("@electric-sql/pglite");
}

// cadastrarAntesDe: nome (ou começo do nome) de uma migração. Se informado, os usuários
// de exemplo são cadastrados antes dela, simulando quem já existia quando ela rodou.
// depoisDeCadastrar: função opcional chamada logo depois de cadastrar os usuários (antes da
// migração indicada em cadastrarAntesDe, ou no fim das migrações); serve para montar dados antigos.
export async function criarBanco({ cadastrarAntesDe, depoisDeCadastrar } = {}) {

    const { PGlite } = await carregarPGlite();
    const banco = new Banco(new PGlite());

    await banco.pg.exec(readFileSync(join(pastaDosTestes, "supabase-simulado.sql"), "utf8"));

    // as migrações rodam em ordem de nome (o nome começa com data e hora)
    const migracoes = readdirSync(pastaDasMigracoes).filter((nome) => nome.endsWith(".sql")).sort();
    let cadastrou = false;

    for (const nome of migracoes) {
        if (cadastrarAntesDe && !cadastrou && nome >= cadastrarAntesDe) {
            await cadastrarUsuarios(banco);
            if (depoisDeCadastrar) await depoisDeCadastrar(banco);
            cadastrou = true;
        }
        await banco.pg.exec(readFileSync(join(pastaDasMigracoes, nome), "utf8"));
    }

    if (!cadastrou) {
        await cadastrarUsuarios(banco);
        if (depoisDeCadastrar) await depoisDeCadastrar(banco);
    }

    return banco;

}

// Cadastra os três usuários de exemplo (depois da migração de perfis, o trigger cria o perfil de cada um)
async function cadastrarUsuarios(banco) {
    await banco.admin(`
        insert into auth.users (id, email, raw_user_meta_data) values
            ('${ANA}',   'ana@motomar.com.br',   '{"login": "ana",   "number": "1111"}'),
            ('${BRUNO}', 'bruno@motomar.com.br', '{"login": "bruno", "number": "2222"}'),
            ('${CARLA}', 'carla@motomar.com.br', '{"login": "carla"}')
    `);
}

// Cadastra mais um usuário (o trigger cria o perfil dele)
export async function cadastrar(banco, id, email, login) {
    await banco.admin(
        "insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, jsonb_build_object('login', $3::text))",
        [id, email, login],
    );
}

class Banco {

    constructor(pg) {
        this.pg = pg;
    }

    // Como administrador (igual ao SQL Editor do painel): ignora as regras de RLS
    async admin(sql, parametros = []) {
        return (await this.pg.query(sql, parametros)).rows;
    }

    // Como um usuário logado: papel authenticated e auth.uid() = id do usuário
    async como(usuario, sql, parametros = []) {
        return this.comoPapel("authenticated", usuario, sql, parametros);
    }

    // Como visitante sem login
    async anonimo(sql, parametros = []) {
        return this.comoPapel("anon", null, sql, parametros);
    }

    // Como o servidor com a chave service_role (a Edge Function de limpeza)
    async servidor(sql, parametros = []) {
        return this.comoPapel("service_role", null, sql, parametros);
    }

    // Igual a "como", mas devolve a mensagem de erro (ou null se deu certo)
    async erroComo(usuario, sql, parametros = []) {
        return this.capturarErro(() => this.como(usuario, sql, parametros));
    }

    async erroAnonimo(sql, parametros = []) {
        return this.capturarErro(() => this.anonimo(sql, parametros));
    }

    async capturarErro(acao) {
        try {
            await acao();
            return null;
        } catch (erro) {
            return erro.message;
        }
    }

    async comoPapel(papel, usuario, sql, parametros) {
        await this.pg.exec(`set role ${papel}; select set_config('request.jwt.claim.sub', '${usuario ?? ""}', false);`);
        try {
            return (await this.pg.query(sql, parametros)).rows;
        } finally {
            await this.pg.exec("reset role;");
        }
    }

}
