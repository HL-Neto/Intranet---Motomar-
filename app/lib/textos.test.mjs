import { test } from "node:test";
import assert from "node:assert/strict";
import { andamentoDoEnvio, combinaComBusca, nomeDoAutor, resumoDosMembros } from "./textos.ts";

test("resumo dos membros no topo do grupo", () => {
    assert.equal(resumoDosMembros([]), "Só você");
    assert.equal(resumoDosMembros(["Ana"]), "Ana");
    assert.equal(resumoDosMembros(["Ana", "Bruno"]), "Ana e Bruno");
    assert.equal(resumoDosMembros(["Ana", "Bruno", "Carla"]), "Ana, Bruno e Carla");
    assert.equal(resumoDosMembros(["Ana", "Bruno", "Carla", "Diego", "Eva", "Fábio"]), "Ana, Bruno e mais 4");
});

test("andamento do arquivo para quem enviou", () => {
    assert.equal(andamentoDoEnvio(2, 6, 28), "2 de 6 baixaram · 28 h restantes");
    assert.equal(andamentoDoEnvio(1, 6, 1), "1 de 6 baixou · 1 h restante");
    assert.equal(andamentoDoEnvio(0, 3, 30), "0 de 3 baixaram · 30 h restantes");
});

test("nome de quem escreveu, nos grupos", () => {
    assert.equal(nomeDoAutor("b", { b: "bruno" }), "bruno");
    assert.equal(nomeDoAutor("b", {}), "", "o nome ainda não chegou");
    assert.equal(nomeDoAutor(null, { b: "bruno" }), "Conta removida", "a conta foi apagada");
});

test("busca ignora maiúsculas e acentos", () => {
    assert.equal(combinaComBusca({ login: "João", email: null }, "joao"), true);
    assert.equal(combinaComBusca({ login: null, email: "ana@motomar.com.br" }, "ANA"), true);
    assert.equal(combinaComBusca({ login: "bruno", email: "bruno@motomar.com.br" }, "carla"), false);
    assert.equal(combinaComBusca({ login: "bruno", email: null }, "   "), true, "busca vazia mostra todos");
});
