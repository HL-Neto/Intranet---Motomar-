import { test } from "node:test";
import assert from "node:assert/strict";
import { horaNaLista, inicioDeSequencia, mesmoDia, rotuloDoDia } from "./datas.ts";

// datas no fuso desta máquina, como o navegador faz: o teste dá o mesmo resultado em qualquer lugar
const em = (ano, mes, dia, h = 12, m = 0) => new Date(ano, mes - 1, dia, h, m).toISOString();
const AGORA = new Date(2026, 11, 3, 15, 0).getTime(); // quinta-feira, 03/12/2026 15:00

test("hora na lista", () => {
    assert.equal(horaNaLista(em(2026, 12, 3, 14, 32), AGORA), "14:32");
    assert.equal(horaNaLista(em(2026, 12, 3, 0, 0), AGORA), "00:00");
    assert.equal(horaNaLista(em(2026, 12, 2, 23, 59), AGORA), "Ontem");
    assert.equal(horaNaLista(em(2026, 11, 30), AGORA), "segunda-feira");
    assert.equal(horaNaLista(em(2026, 11, 27), AGORA), "sexta-feira");
    assert.equal(horaNaLista(em(2026, 11, 26), AGORA), "26/11");
    assert.equal(horaNaLista(em(2025, 12, 31), AGORA), "31/12/2025");
});

test("rótulo do dia", () => {
    assert.equal(rotuloDoDia(em(2026, 12, 3, 9), AGORA), "Hoje");
    assert.equal(rotuloDoDia(em(2026, 12, 2), AGORA), "Ontem");
    assert.equal(rotuloDoDia(em(2026, 11, 30), AGORA), "segunda-feira");
    assert.equal(rotuloDoDia(em(2026, 11, 26), AGORA), "26 de novembro");
    assert.equal(rotuloDoDia(em(2025, 12, 31), AGORA), "31 de dezembro de 2025");
    // virada do ano
    const ANO_NOVO = new Date(2027, 0, 1, 0, 5).getTime();
    assert.equal(rotuloDoDia(em(2026, 12, 31, 23, 50), ANO_NOVO), "Ontem");
    assert.equal(rotuloDoDia(em(2027, 1, 1, 0, 1), ANO_NOVO), "Hoje");
});

test("mesmo dia", () => {
    assert.equal(mesmoDia(em(2026, 12, 3, 0, 0), em(2026, 12, 3, 23, 59)), true);
    assert.equal(mesmoDia(em(2026, 12, 2, 23, 59), em(2026, 12, 3, 0, 1)), false);
});

test("sequência de balões", () => {
    const ana = (h, m) => ({ autor_id: "a", tipo: "texto", created_at: em(2026, 12, 3, h, m) });
    assert.equal(inicioDeSequencia(undefined, ana(10, 0)), true, "a primeira começa");
    assert.equal(inicioDeSequencia(ana(10, 0), ana(10, 1)), false, "mesmo autor, mesmo dia");
    assert.equal(inicioDeSequencia(ana(10, 0), { ...ana(10, 1), autor_id: "b" }), true, "outro autor");
    assert.equal(inicioDeSequencia({ ...ana(10, 0), tipo: "sistema" }, ana(10, 1)), true, "depois de sistema");
    assert.equal(inicioDeSequencia(ana(10, 0), { ...ana(10, 1), tipo: "sistema" }), true, "a de sistema");
    assert.equal(inicioDeSequencia({ ...ana(0, 0), created_at: em(2026, 12, 2, 23, 59) }, ana(0, 1)), true, "virou o dia");
    assert.equal(inicioDeSequencia({ ...ana(10, 0), autor_id: null }, { ...ana(10, 1), autor_id: null }), false, "duas de conta apagada");
    assert.equal(inicioDeSequencia({ ...ana(10, 0), autor_id: null }, ana(10, 1)), true, "conta apagada e depois outra pessoa");
});
