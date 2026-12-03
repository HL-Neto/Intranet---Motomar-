// Conta apagada pelo painel: as mensagens da pessoa ficam (sem autor) e nenhum grupo fica sem admin.
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { ANA, BRUNO, CARLA, DIEGO, cadastrar, criarBanco } from "./ajuda.mjs";

const EVA = "55555555-5555-5555-5555-555555555555";
const FABIO = "66666666-6666-6666-6666-666666666666";

let banco;

const criar = async (quem, nome, membros) => (await banco.como(quem, "select public.criar_grupo($1, $2) as id", [nome, membros]))[0].id;
const apagarConta = (quem) => banco.admin("delete from auth.users where id = $1", [quem]);
const membros = (chat) => banco.admin("select user_id, admin from public.chat_membros where chat_id = $1 order by user_id", [chat]);
const autorDe = async (chat, texto) =>
    (await banco.admin("select autor_id from public.mensagens where chat_id = $1 and texto = $2", [chat, texto])).map((m) => m.autor_id);
const existe = async (chat) => (await banco.admin("select 1 from public.chats where id = $1", [chat])).length === 1;

before(async () => {
    banco = await criarBanco();
    await cadastrar(banco, DIEGO, "diego@motomar.com.br", "diego");
    await cadastrar(banco, EVA, "eva@motomar.com.br", "eva");
    await cadastrar(banco, FABIO, "fabio@motomar.com.br", "fabio");
});

test("a única admin apaga a conta: o membro mais antigo vira admin e as mensagens dela ficam", async () => {
    const grupo = await criar(ANA, "Projeto X", [BRUNO, CARLA]);
    // a Carla entrou antes do Bruno: é ela quem assume (o desempate por id daria o Bruno)
    await banco.admin("update public.chat_membros set entrou_em = entrou_em - interval '1 hour' where chat_id = $1 and user_id = $2", [grupo, CARLA]);
    await banco.como(ANA, "insert into public.mensagens (chat_id, texto) values ($1, 'bom dia')", [grupo]);

    // um chat a dois também, para a exclusão passar pelos dois caminhos ao mesmo tempo
    const [{ id: contato }] = await banco.como(ANA, "select public.adicionar_contato('bruno@motomar.com.br') as id");
    const [{ id: direto }] = await banco.como(ANA, "select public.abrir_chat($1) as id", [contato]);
    await banco.como(ANA, "insert into public.mensagens (chat_id, texto) values ($1, 'oi Bruno')", [direto]);

    await apagarConta(ANA);

    assert.deepEqual(await membros(grupo), [{ user_id: BRUNO, admin: false }, { user_id: CARLA, admin: true }]);
    assert.deepEqual(await autorDe(grupo, "bom dia"), [null], "a mensagem fica, sem autor");
    assert.deepEqual(await autorDe(grupo, 'ana criou o grupo "Projeto X"'), [null], "a mensagem de sistema também");
    assert.deepEqual(await autorDe(grupo, "carla agora é admin"), [CARLA]);
    const textos = (await banco.como(BRUNO, "select texto from public.mensagens where chat_id = $1", [grupo])).map((m) => m.texto);
    assert.ok(textos.includes("bom dia"), "quem ficou continua lendo");
    // o chat a dois é de duas pessoas: com uma delas fora, ele sai junto (regra da migração do chat)
    assert.equal(await existe(direto), false);
});

test("quem está sozinho no grupo ou no setor e apaga a conta leva o grupo junto", async () => {
    const grupo = await criar(DIEGO, "Só eu", [BRUNO]);
    await banco.como(BRUNO, "select public.sair_do_grupo($1)", [grupo]);
    const [{ id: setor }] = await banco.admin("select public.criar_setor('Financeiro', $1) as id", [DIEGO]);

    await apagarConta(DIEGO);

    assert.equal(await existe(grupo), false);
    assert.equal(await existe(setor), false);
});

test("a responsável pelo Avisos apaga a conta: os avisos ficam e o Avisos fica sem admin", async () => {
    const [{ id: avisos }] = await banco.admin("select id from public.chats where tipo = 'avisos'");
    await banco.admin("select public.definir_responsavel_do_avisos($1)", [EVA]);
    await banco.como(EVA, "insert into public.mensagens (chat_id, texto) values ($1, 'Reunião geral sexta')", [avisos]);

    await apagarConta(EVA);

    assert.deepEqual(await autorDe(avisos, "Reunião geral sexta"), [null]);
    assert.deepEqual((await membros(avisos)).filter((m) => m.admin), [], "o painel escolhe a próxima responsável");
    const textos = (await banco.como(CARLA, "select texto from public.mensagens where chat_id = $1", [avisos])).map((m) => m.texto);
    assert.ok(textos.includes("Reunião geral sexta"));
});

test("arquivo de quem apagou a conta: quem sai sem baixar ainda deixa de ser esperado", async () => {
    const grupo = await criar(FABIO, "Fotos", [BRUNO, CARLA]);
    const id = "ffffffff-ffff-ffff-ffff-fffffffffff1";
    const caminho = `${grupo}/${id}`;
    await banco.como(FABIO, "insert into storage.objects (bucket_id, name) values ('chat-arquivos', $1)", [caminho]);
    await banco.como(FABIO, "insert into public.mensagens (id, chat_id, tipo, arquivo_path, arquivo_nome) values ($1, $2, 'imagem', $3, 'foto.jpg')", [id, grupo, caminho]);

    await apagarConta(FABIO);

    const contagem = async () => (await banco.admin("select autor_id, destinatarios from public.mensagens where id = $1", [id]))[0];
    assert.deepEqual(await contagem(), { autor_id: null, destinatarios: 2 });
    await banco.como(CARLA, "select public.sair_do_grupo($1)", [grupo]);
    assert.deepEqual(await contagem(), { autor_id: null, destinatarios: 1 });
    assert.equal((await banco.como(BRUNO, "select public.confirmar_download($1) as todos", [id]))[0].todos, true);
});

test("a regra da conta apagada é interna: o app não chama", async () => {
    assert.match(await banco.erroComo(BRUNO, "select public.ajustar_grupos_da_conta_apagada()"), /permission denied/);
});
