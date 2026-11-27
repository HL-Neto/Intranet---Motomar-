// Perfis: nascem sozinhos no cadastro, todo logado vê, ninguém altera pelo app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ANA, BRUNO, criarBanco } from "./ajuda.mjs";

test("cadastro novo ganha perfil com email, login e número", async () => {
    const banco = await criarBanco();
    const [perfil] = await banco.admin("select * from public.perfis where id = $1", [ANA]);
    assert.equal(perfil.email, "ana@motomar.com.br");
    assert.equal(perfil.login, "ana");
    assert.equal(perfil.numero, "1111");
});

test("quem já estava cadastrado antes da migração também ganha perfil", async () => {
    const banco = await criarBanco({ cadastrarAntesDe: "20261127170000" });
    assert.equal((await banco.admin("select count(*)::int as n from public.perfis"))[0].n, 3);
});

test("cadastro sem email não trava (o perfil fica sem email)", async () => {
    const banco = await criarBanco();
    const id = "44444444-4444-4444-4444-444444444444";
    await banco.admin("insert into auth.users (id) values ($1)", [id]);
    const [perfil] = await banco.admin("select * from public.perfis where id = $1", [id]);
    assert.equal(perfil.email, null);
});

test("email trocado no Auth acompanha no perfil", async () => {
    const banco = await criarBanco();
    await banco.admin("update auth.users set email = 'ana.silva@motomar.com.br' where id = $1", [ANA]);
    const [perfil] = await banco.admin("select email from public.perfis where id = $1", [ANA]);
    assert.equal(perfil.email, "ana.silva@motomar.com.br");
    // e a busca de contato já encontra pelo email novo
    const [{ id }] = await banco.como(BRUNO, "select public.adicionar_contato('ana.silva@motomar.com.br') as id");
    assert.ok(id);
});

test("logado vê os perfis; ninguém altera pelo app; visitante não vê", async () => {
    const banco = await criarBanco();
    assert.equal((await banco.como(BRUNO, "select id from public.perfis")).length, 3);
    assert.match(await banco.erroComo(ANA, "update public.perfis set login = 'diretor' where id = $1", [ANA]), /permission denied/);
    assert.match(await banco.erroAnonimo("select id from public.perfis"), /permission denied/);
});

test("as funções internas dos perfis não são chamadas pela API", async () => {
    const banco = await criarBanco();
    assert.match(await banco.erroComo(ANA, "select public.criar_perfil()"), /permission denied/);
});
