// Contatos: adicionar pelo email e listar. Os testes de um arquivo rodam em ordem e usam o mesmo banco.
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { ANA, BRUNO, CARLA, criarBanco } from "./ajuda.mjs";

const adicionar = "select public.adicionar_contato($1) as id";
const listar = "select * from public.listar_contatos()";

let banco;
before(async () => { banco = await criarBanco(); });

test("tudo começa vazio", async () => {
    assert.equal((await banco.como(ANA, listar)).length, 0);
});

test("Ana adiciona o Bruno pelo email", async () => {
    const [linha] = await banco.como(ANA, adicionar, ["bruno@motomar.com.br"]);
    assert.ok(linha.id);
    const lista = await banco.como(ANA, listar);
    assert.equal(lista.length, 1);
    assert.equal(lista[0].email, "bruno@motomar.com.br");
    assert.equal(lista[0].login, "bruno");
});

test("busca ignora maiúsculas e espaços", async () => {
    await banco.como(ANA, adicionar, ["  CARLA@Motomar.com.br "]);
    const lista = await banco.como(ANA, listar);
    assert.equal(lista.length, 2);
    assert.equal(lista[0].email, "carla@motomar.com.br", "o mais novo vem primeiro");
});

test("erros que o app trata", async () => {
    assert.equal(await banco.erroComo(ANA, adicionar, ["bruno@motomar.com.br"]), "contato_ja_existe");
    assert.equal(await banco.erroComo(ANA, adicionar, ["ana@motomar.com.br"]), "contato_e_voce");
    assert.equal(await banco.erroComo(ANA, adicionar, ["ninguem@motomar.com.br"]), "usuario_nao_encontrado");
    assert.equal(await banco.erroComo(null, adicionar, ["bruno@motomar.com.br"]), "nao_logado");
});

test("contato é de um lado só: Bruno não vê a Ana na lista dele", async () => {
    assert.equal((await banco.como(BRUNO, listar)).length, 0);
});

test("visitante sem login não chama as funções", async () => {
    assert.match(await banco.erroAnonimo(adicionar, ["bruno@motomar.com.br"]), /permission denied/);
    assert.match(await banco.erroAnonimo(listar), /permission denied/);
});

test("não dá para se adicionar direto na tabela", async () => {
    const erro = await banco.erroComo(ANA, "insert into public.contatos (contato_user_id) values ($1)", [ANA]);
    assert.match(erro, /contatos_nao_e_voce/);
});

test("usuário apagado some da lista", async () => {
    await banco.admin("delete from auth.users where id = $1", [CARLA]);
    const lista = await banco.como(ANA, listar);
    assert.deepEqual(lista.map((c) => c.email), ["bruno@motomar.com.br"]);
});
