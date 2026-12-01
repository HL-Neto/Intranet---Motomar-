// Prazos dos arquivos. Rodar: npm test (o Node 26 lê o .ts direto)
import { test } from "node:test";
import assert from "node:assert/strict";
import { horasAte, prazoDoArquivo, somarMeses } from "./prazos.ts";

test("fora do Avisos, o arquivo vence 30 horas depois do envio", () => {
    assert.equal(prazoDoArquivo("2026-12-01T10:00:00.000Z", false), Date.parse("2026-12-02T16:00:00.000Z"));
});

test("no Avisos, o arquivo vence 6 meses depois, no mesmo dia do mês", () => {
    assert.equal(prazoDoArquivo("2026-12-01T10:00:00.000Z", true), Date.parse("2027-06-01T10:00:00.000Z"));
});

test("somar meses no fim do mês para no último dia, como o Postgres", () => {
    assert.equal(somarMeses(new Date("2026-08-31T12:00:00Z"), 6).toISOString(), "2027-02-28T12:00:00.000Z");
    assert.equal(somarMeses(new Date("2027-08-31T12:00:00Z"), 6).toISOString(), "2028-02-29T12:00:00.000Z");
});

test("horas restantes arredondam para cima e nunca ficam negativas", () => {
    const prazo = Date.parse("2026-12-02T16:00:00Z");
    assert.equal(horasAte(prazo, Date.parse("2026-12-02T15:30:00Z")), 1);
    assert.equal(horasAte(prazo, Date.parse("2026-12-01T16:00:00Z")), 24);
    assert.equal(horasAte(prazo, Date.parse("2026-12-03T00:00:00Z")), 0);
});
