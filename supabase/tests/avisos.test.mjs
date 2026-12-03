// Avisos: um grupo só, todo mundo dentro, só a responsável escreve, histórico aberto para todos.
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { ANA, BRUNO, CARLA, DIEGO, cadastrar, criarBanco } from "./ajuda.mjs";

let banco;
let avisos;

const admins = async () =>
    (await banco.admin("select user_id from public.chat_membros where chat_id = $1 and admin order by user_id", [avisos])).map((m) => m.user_id);
const escrever = (quem, texto) => banco.erroComo(quem, "insert into public.mensagens (chat_id, texto) values ($1, $2)", [avisos, texto]);

before(async () => {
    banco = await criarBanco();
    [{ id: avisos }] = await banco.admin("select id from public.chats where tipo = 'avisos'");
});

test("existe um Avisos só, com 'só admins enviam' ligado", async () => {
    const [c] = await banco.admin("select nome, so_admins_enviam from public.chats where id = $1", [avisos]);
    assert.deepEqual(c, { nome: "Avisos", so_admins_enviam: true });
    assert.match(await banco.capturarErro(() => banco.admin("insert into public.chats (tipo, nome) values ('avisos', 'Outro')")), /chats_um_so_avisos/);
});

test("todo usuário cadastrado é membro do Avisos", async () => {
    assert.equal((await banco.admin("select count(*)::int as n from public.chat_membros where chat_id = $1", [avisos]))[0].n, 3);
});

test("sem responsável definido, ninguém escreve no Avisos", async () => {
    assert.deepEqual(await admins(), []);
    assert.equal(await escrever(ANA, "oi"), "so_admins_enviam");
});

test("o painel define a responsável, e ela é a única admin", async () => {
    await banco.admin("select public.definir_responsavel_do_avisos($1)", [BRUNO]);
    assert.deepEqual(await admins(), [BRUNO]);
    await banco.admin("select public.definir_responsavel_do_avisos($1)", [ANA]);
    assert.deepEqual(await admins(), [ANA]);
    assert.equal(await banco.capturarErro(() => banco.admin("select public.definir_responsavel_do_avisos(null)")), "usuario_nao_encontrado");
});

test("só a responsável escreve", async () => {
    assert.equal(await escrever(ANA, "Reunião geral sexta às 9h"), null);
    assert.equal(await escrever(BRUNO, "posso falar?"), "so_admins_enviam");
});

test("quem se cadastra depois entra no Avisos e vê o histórico inteiro", async () => {
    await cadastrar(banco, DIEGO, "diego@motomar.com.br", "diego");
    const textos = (await banco.como(DIEGO, "select texto from public.mensagens where chat_id = $1", [avisos])).map((m) => m.texto);
    assert.ok(textos.includes("Reunião geral sexta às 9h"));
});

test("quem já existia antes da migração também entra", async () => {
    const antigo = await criarBanco({ cadastrarAntesDe: "20261201120000" });
    const [{ n }] = await antigo.admin(`
        select count(*)::int as n from public.chat_membros m join public.chats c on c.id = m.chat_id where c.tipo = 'avisos'`);
    assert.equal(n, 3);
});

test("sem o Avisos, o cadastro continua funcionando", async () => {
    const semAvisos = await criarBanco();
    await semAvisos.admin("delete from public.chats where tipo = 'avisos'");
    await cadastrar(semAvisos, DIEGO, "diego@motomar.com.br", "diego");
    assert.equal((await semAvisos.admin("select count(*)::int as n from public.perfis where id = $1", [DIEGO]))[0].n, 1);
});

test("ninguém mexe no Avisos pelo console", async () => {
    assert.match(await banco.erroComo(ANA, "insert into public.chat_membros (chat_id, user_id) values ($1, $2)", [avisos, CARLA]), /permission denied/);
    assert.match(await banco.erroComo(ANA, "update public.chat_membros set admin = true where chat_id = $1", [avisos]), /permission denied/);
    assert.match(await banco.erroComo(BRUNO, "delete from public.chat_membros where chat_id = $1 and user_id = $2", [avisos, BRUNO]), /permission denied/);
    assert.match(await banco.erroComo(ANA, "update public.chats set so_admins_enviam = false where id = $1", [avisos]), /permission denied/);
    assert.match(await banco.erroComo(ANA, "insert into public.mensagens (chat_id, tipo, texto) values ($1, 'sistema', 'falso')", [avisos]), /row-level security/);
    assert.match(await banco.erroComo(ANA, "select public.definir_responsavel_do_avisos($1)", [BRUNO]), /permission denied/);
});

test("arquivo no Avisos não tem contagem de destinatários", async () => {
    const id = "dddddddd-dddd-dddd-dddd-ddddddddddd0";
    const [m] = await banco.como(ANA, `
        insert into public.mensagens (id, chat_id, tipo, arquivo_path, arquivo_nome)
        values ($1, $2, 'imagem', $3, 'cartaz.jpg') returning destinatarios, baixados`, [id, avisos, `${avisos}/${id}`]);
    assert.deepEqual(m, { destinatarios: null, baixados: 0 });
});

test("funções de grupo recusam o Avisos, até para a responsável", async () => {
    const chamadas = [
        ["select public.adicionar_membros($1, $2)", [avisos, [CARLA]]],
        ["select public.remover_membro($1, $2)", [avisos, BRUNO]],
        ["select public.definir_admin($1, $2, true)", [avisos, BRUNO]],
        ["select public.renomear_grupo($1, 'Outro')", [avisos]],
        ["select public.definir_so_admins_enviam($1, false)", [avisos]],
        ["select public.sair_do_grupo($1)", [avisos]],
    ];
    for (const [sql, args] of chamadas) {
        assert.equal(await banco.erroComo(ANA, sql, args), "operacao_no_avisos", sql);
    }
});

test("dados do Avisos: a responsável e quantos são", async () => {
    const [info] = await banco.como(BRUNO, "select * from public.info_grupo($1)", [avisos]);
    assert.deepEqual(info, { tipo: "avisos", nome: "Avisos", sou_admin: false, so_admins_enviam: true, membros: 4, responsavel: "ana" });
});

test("sem responsável, os dados do Avisos trazem responsável vazio", async () => {
    const novo = await criarBanco();
    const [{ id }] = await novo.admin("select id from public.chats where tipo = 'avisos'");
    assert.equal((await novo.como(BRUNO, "select responsavel from public.info_grupo($1)", [id]))[0].responsavel, null);
});

async function enviarNoAvisos(n, atras) {
    const id = `dddddddd-dddd-dddd-dddd-ddddddddddd${n}`;
    const caminho = `${avisos}/${id}`;
    await banco.como(ANA, "insert into storage.objects (bucket_id, name) values ('chat-arquivos', $1)", [caminho]);
    await banco.como(ANA, "insert into public.mensagens (id, chat_id, tipo, arquivo_path, arquivo_nome) values ($1, $2, 'imagem', $3, 'cartaz.jpg')", [id, avisos, caminho]);
    await banco.admin("update public.mensagens set created_at = now() - $2::interval where id = $1", [id, atras]);
    return { id, caminho };
}
const ve = async (quem, caminho) => (await banco.como(quem, "select id from storage.objects where name = $1", [caminho])).length === 1;

test("arquivo do Avisos continua disponível depois de 30 horas, e ninguém o apaga pelo app", async () => {
    const { id, caminho } = await enviarNoAvisos(1, "31 hours");
    assert.equal(await ve(BRUNO, caminho), true);
    assert.equal(await ve(DIEGO, caminho), true, "quem entrou depois também vê");
    for (const quem of [BRUNO, ANA]) {
        assert.equal((await banco.como(quem, "delete from storage.objects where name = $1 returning id", [caminho])).length, 0, quem);
    }
    assert.equal(await banco.erroComo(BRUNO, "select public.confirmar_download($1)", [id]), "operacao_no_avisos");
    assert.equal((await banco.servidor("select * from public.arquivos_vencidos()")).some((v) => v.mensagem_id === id), false);
});

test("depois de 6 meses, o arquivo do Avisos é recusado e vai para a limpeza", async () => {
    const velho = await enviarNoAvisos(2, "6 months 1 day");
    const recente = await enviarNoAvisos(3, "5 months");
    assert.equal(await ve(BRUNO, velho.caminho), false);
    assert.equal(await ve(BRUNO, recente.caminho), true);
    const lista = await banco.servidor("select * from public.arquivos_vencidos()");
    assert.equal(lista.find((v) => v.mensagem_id === velho.id)?.motivo, "vencido");
    assert.equal(lista.some((v) => v.mensagem_id === recente.id), false);
});

test("só a responsável sobe arquivo no Avisos", async () => {
    assert.match(await banco.erroComo(BRUNO, "insert into storage.objects (bucket_id, name) values ('chat-arquivos', $1)", [`${avisos}/x`]), /row-level security/);
});
