import { test } from "node:test";
import assert from "node:assert/strict";
import { andamentoDoEnvio, combinaComBusca, nomeDoAutor, previaDaConversa, resumoDosMembros, tituloDaAba, totalDeNaoLidas } from "./textos.ts";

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

test("prévia da conversa", () => {
    const item = (tipo, ultima_tipo, ultima_texto, ultima_minha, ultima_autor) => ({ tipo, ultima_tipo, ultima_texto, ultima_minha, ultima_autor });
    assert.equal(previaDaConversa(item("direto", "texto", "ok", true, null)), "Você: ok");
    assert.equal(previaDaConversa(item("direto", "texto", "bom dia", false, "ana")), "bom dia", "no chat a dois não precisa do nome");
    assert.equal(previaDaConversa(item("grupo", "texto", "chego às 10", false, "Ana")), "Ana: chego às 10");
    assert.equal(previaDaConversa(item("setor", "texto", "oi", false, "Conta removida")), "Conta removida: oi");
    assert.equal(previaDaConversa(item("direto", "imagem", null, false, "ana")), "📷 Imagem");
    assert.equal(previaDaConversa(item("direto", "video", null, true, null)), "Você: 🎥 Vídeo");
    assert.equal(previaDaConversa(item("grupo", "audio", null, false, "Ana")), "Ana: 🎤 Áudio");
    assert.equal(previaDaConversa(item("avisos", "texto", "reunião às 10", false, "ana")), "ana: reunião às 10");
    assert.equal(previaDaConversa(item("grupo", "sistema", "ana adicionou carla", false, null)), "ana adicionou carla");
    assert.equal(previaDaConversa(item("grupo", null, null, false, null)), "", "grupo sem mensagem");
});

test("não lidas no título da aba", () => {
    const conversas = [{ chat_id: "a", nao_lidas: 2 }, { chat_id: "b", nao_lidas: 3 }];
    assert.equal(totalDeNaoLidas(conversas, "b"), 2, "a conversa aberta não conta");
    assert.equal(totalDeNaoLidas(conversas, null), 5);
    assert.equal(totalDeNaoLidas([], null), 0);
    assert.equal(tituloDaAba(0), "Intranet");
    assert.equal(tituloDaAba(5), "(5) Intranet");
});
