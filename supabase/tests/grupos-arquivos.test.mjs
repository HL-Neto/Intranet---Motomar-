// Arquivos em grupo: saem do servidor quando todos os destinatários baixam, ou em 30 horas.
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { ANA, BRUNO, CARLA, criarBanco } from "./ajuda.mjs";

let banco;
let grupo;

const id = (n) => `cccccccc-cccc-cccc-cccc-ccccccccccc${n}`;
const caminho = (n) => `${grupo}/${id(n)}`;

async function enviar(quem, n) {
    await banco.como(quem, "insert into storage.objects (bucket_id, name) values ('chat-arquivos', $1)", [caminho(n)]);
    await banco.como(quem, `insert into public.mensagens (id, chat_id, tipo, arquivo_path, arquivo_nome, arquivo_mime, arquivo_tamanho)
        values ($1, $2, 'imagem', $3, 'foto.jpg', 'image/jpeg', 1234)`, [id(n), grupo, caminho(n)]);
}
const envelhecer = (n, intervalo) => banco.admin("update public.mensagens set created_at = created_at - $2::interval where id = $1", [id(n), intervalo]);
const podeVer = async (quem, n) => (await banco.como(quem, "select id from storage.objects where name = $1", [caminho(n)])).length === 1;
const apagar = async (quem, n) => (await banco.como(quem, "delete from storage.objects where name = $1 returning id", [caminho(n)])).length;
const confirmar = async (quem, n) => (await banco.como(quem, "select public.confirmar_download($1) as todos", [id(n)]))[0].todos;
const mensagem = async (n) => (await banco.admin("select * from public.mensagens where id = $1", [id(n)]))[0];
const vencidos = () => banco.servidor("select * from public.arquivos_vencidos()");

before(async () => {
    banco = await criarBanco();
    [{ id: grupo }] = await banco.como(ANA, "select public.criar_grupo('Fotos', $1) as id", [[BRUNO, CARLA]]);
});

test("destinatários: os membros menos quem enviou", async () => {
    await enviar(ANA, 1);
    const m = await mensagem(1);
    assert.equal(m.destinatarios, 2);
    assert.equal(m.baixados, 0);
});

test("o arquivo fica no servidor até o último destinatário baixar", async () => {
    assert.equal(await apagar(BRUNO, 1), 0, "ninguém apaga antes de todos baixarem");
    assert.equal(await confirmar(BRUNO, 1), false);
    assert.equal(await confirmar(BRUNO, 1), false, "confirmar de novo não conta duas vezes");
    assert.equal((await mensagem(1)).baixados, 1);
    assert.equal((await banco.como(BRUNO, "select 1 from public.downloads")).length, 1);
    assert.equal((await banco.como(CARLA, "select 1 from public.downloads")).length, 0, "cada um vê só os próprios downloads");
    assert.equal(await banco.erroComo(ANA, "select public.confirmar_download($1)", [id(1)]), "voce_enviou");
    assert.equal(await apagar(CARLA, 1), 0);
    assert.equal(await confirmar(CARLA, 1), true);
    assert.equal(await apagar(CARLA, 1), 1);
    await banco.como(CARLA, "select public.marcar_arquivos_baixados($1)", [[id(1)]]);
    const m = await mensagem(1);
    assert.equal(m.arquivo_path, null);
    assert.notEqual(m.baixado_em, null);
    assert.equal(m.expirado_em, null);
});

test("marcar como baixado antes de tirar do Storage não faz nada", async () => {
    await enviar(ANA, 2);
    await confirmar(BRUNO, 2);
    await confirmar(CARLA, 2);
    await banco.como(CARLA, "select public.marcar_arquivos_baixados($1)", [[id(2)]]);
    assert.equal((await mensagem(2)).arquivo_path, caminho(2));
});

test("quem sai antes de baixar deixa de contar, e a limpeza tira o arquivo", async () => {
    await enviar(ANA, 3);
    await confirmar(BRUNO, 3);
    await banco.como(CARLA, "select public.sair_do_grupo($1)", [grupo]);
    assert.equal((await mensagem(3)).destinatarios, 1);
    assert.equal((await vencidos()).find((v) => v.mensagem_id === id(3))?.motivo, "baixado");
    await banco.servidor("delete from storage.objects where name = $1", [caminho(3)]);
    await banco.servidor("select public.marcar_arquivos_baixados($1)", [[id(3)]]);
    assert.notEqual((await mensagem(3)).baixado_em, null);
});

test("arquivo que todos baixaram continua 'baixado' mesmo depois de 30 horas", async () => {
    await envelhecer(2, "31 hours");
    assert.equal((await vencidos()).find((v) => v.mensagem_id === id(2))?.motivo, "baixado");
});

test("arquivo de grupo que ninguém baixou vence em 30 horas", async () => {
    await enviar(ANA, 4);
    await envelhecer(4, "31 hours");
    assert.equal((await vencidos()).find((v) => v.mensagem_id === id(4))?.motivo, "vencido");
});

test("quem entra depois não baixa nem confirma o que veio antes", async () => {
    await enviar(ANA, 5);
    await envelhecer(5, "1 minute");
    await banco.como(ANA, "select public.adicionar_membros($1, $2)", [grupo, [CARLA]]);
    assert.equal(await podeVer(CARLA, 5), false);
    assert.equal(await banco.erroComo(CARLA, "select public.confirmar_download($1)", [id(5)]), "mensagem_nao_encontrada");
    assert.equal((await mensagem(5)).destinatarios, 1);
});

test("quem é removido perde o acesso aos arquivos, mesmo se voltar", async () => {
    await enviar(ANA, 6);
    assert.equal(await podeVer(BRUNO, 6), true);
    await banco.como(ANA, "select public.remover_membro($1, $2)", [grupo, BRUNO]);
    assert.equal(await podeVer(BRUNO, 6), false);
    assert.equal((await mensagem(6)).destinatarios, 1);
    await envelhecer(6, "1 minute");
    await banco.como(ANA, "select public.adicionar_membros($1, $2)", [grupo, [BRUNO]]);
    assert.equal(await podeVer(BRUNO, 6), false);
});

test("só quem subiu apaga um arquivo que ficou sem mensagem (desfazer envio)", async () => {
    const solto = `${grupo}/solto`;
    await banco.como(CARLA, "insert into storage.objects (bucket_id, name) values ('chat-arquivos', $1)", [solto]);
    assert.equal((await banco.como(ANA, "delete from storage.objects where name = $1 returning id", [solto])).length, 0);
    assert.equal((await banco.como(CARLA, "delete from storage.objects where name = $1 returning id", [solto])).length, 1);
});

test("quem não pode escrever não sobe arquivo", async () => {
    const subir = (quem, chat, nome) => banco.erroComo(quem, "insert into storage.objects (bucket_id, name) values ('chat-arquivos', $1)", [`${chat}/${nome}`]);
    await banco.como(ANA, "select public.definir_so_admins_enviam($1, true)", [grupo]);
    assert.match(await subir(CARLA, grupo, "x1"), /row-level security/);
    await banco.como(ANA, "select public.definir_so_admins_enviam($1, false)", [grupo]);
    assert.equal(await subir(CARLA, grupo, "x2"), null);
    const [{ id: outro }] = await banco.como(BRUNO, "select public.criar_grupo('Outro', $1) as id", [[ANA]]);
    assert.match(await subir(CARLA, outro, "x3"), /row-level security/);
});

test("quem já baixou e depois sai continua contado: o arquivo não sai antes de todos baixarem", async () => {
    await enviar(ANA, 7);
    assert.equal((await mensagem(7)).destinatarios, 2);
    assert.equal(await confirmar(BRUNO, 7), false);
    await banco.como(BRUNO, "select public.sair_do_grupo($1)", [grupo]);
    assert.equal((await mensagem(7)).destinatarios, 2, "o download do Bruno continua valendo");
    assert.equal((await vencidos()).some((v) => v.mensagem_id === id(7)), false, "a limpeza não tira o arquivo antes da Carla baixar");
    assert.equal(await podeVer(CARLA, 7), true);

    // voltar e sair de novo também não desconta (a nova entrada fica depois do arquivo; a Carla não muda)
    await banco.como(ANA, "select public.adicionar_membros($1, $2)", [grupo, [BRUNO]]);
    await banco.admin("update public.chat_membros set entrou_em = entrou_em + interval '1 minute' where chat_id = $1 and user_id = $2", [grupo, BRUNO]);
    await banco.como(BRUNO, "select public.sair_do_grupo($1)", [grupo]);
    assert.equal((await mensagem(7)).destinatarios, 2);

    assert.equal(await confirmar(CARLA, 7), true, "com a Carla, os dois destinatários baixaram");
});

test("a data da mensagem é a do banco: arquivo enviado com data no futuro vence no prazo normal", async () => {
    await banco.como(ANA, "insert into storage.objects (bucket_id, name) values ('chat-arquivos', $1)", [caminho(8)]);
    await banco.como(ANA, `insert into public.mensagens (id, chat_id, tipo, arquivo_path, arquivo_nome, created_at)
        values ($1, $2, 'imagem', $3, 'foto.jpg', now() + interval '10 years')`, [id(8), grupo, caminho(8)]);
    const [{ no_futuro }] = await banco.admin("select created_at > now() as no_futuro from public.mensagens where id = $1", [id(8)]);
    assert.equal(no_futuro, false);
    await envelhecer(8, "31 hours");
    assert.equal((await vencidos()).find((v) => v.mensagem_id === id(8))?.motivo, "vencido");
});

test("a mensagem só aponta para o próprio arquivo: quem volta ao grupo não alcança um arquivo antigo", async () => {
    await enviar(ANA, 9);
    await envelhecer(9, "1 minute");
    await banco.como(ANA, "select public.remover_membro($1, $2)", [grupo, CARLA]);
    await banco.como(ANA, "select public.adicionar_membros($1, $2)", [grupo, [CARLA]]);
    assert.equal(await podeVer(CARLA, 9), false);

    // uma mensagem nova dela apontando para o arquivo antigo é recusada
    const apontar = (caminhoDoArquivo) => banco.erroComo(CARLA, `insert into public.mensagens (chat_id, tipo, arquivo_path, arquivo_nome)
        values ($1, 'imagem', $2, 'copia.jpg')`, [grupo, caminhoDoArquivo]);
    assert.equal(await apontar(caminho(9)), "arquivo_invalido");
    assert.equal(await podeVer(CARLA, 9), false);
    assert.equal(await apontar(`${grupo}/outro-nome`), "arquivo_invalido");
});
