// Grupos livres e setores: funcionam como os grupos do WhatsApp.
// O relógio do PGlite pode dar o mesmo horário a comandos seguidos: por isso os testes comparam
// conjuntos de textos (não a ordem) e "envelhecem" mensagens quando o antes/depois importa.
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { ANA, BRUNO, CARLA, criarBanco } from "./ajuda.mjs";

let banco;
let grupo;

const criar = async (quem, nome, membros) => (await banco.como(quem, "select public.criar_grupo($1, $2) as id", [nome, membros]))[0].id;
const textos = async (quem, chat) => (await banco.como(quem, "select texto from public.mensagens where chat_id = $1", [chat])).map((m) => m.texto);
const membros = (chat) => banco.admin("select user_id, admin from public.chat_membros where chat_id = $1 order by user_id", [chat]);
const envelhecer = (chat) => banco.admin("update public.mensagens set created_at = created_at - interval '1 minute' where chat_id = $1", [chat]);

before(async () => {
    banco = await criarBanco();
    grupo = await criar(ANA, "Projeto X", [BRUNO]);
});

test("qualquer um cria um grupo e vira o admin", async () => {
    const [c] = await banco.admin("select tipo, nome, user_a, user_b, so_admins_enviam from public.chats where id = $1", [grupo]);
    assert.deepEqual(c, { tipo: "grupo", nome: "Projeto X", user_a: null, user_b: null, so_admins_enviam: false });
    assert.deepEqual(await membros(grupo), [{ user_id: ANA, admin: true }, { user_id: BRUNO, admin: false }]);
    assert.deepEqual(await textos(BRUNO, grupo), ['ana criou o grupo "Projeto X"']);
});

test("criar exige nome e pelo menos uma outra pessoa", async () => {
    const erro = (quem, nome, lista) => banco.erroComo(quem, "select public.criar_grupo($1, $2)", [nome, lista]);
    assert.equal(await erro(ANA, "   ", [BRUNO]), "nome_vazio");
    assert.equal(await erro(ANA, "x".repeat(61), [BRUNO]), "nome_longo");
    assert.equal(await erro(ANA, "G", []), "grupo_sem_membros");
    assert.equal(await erro(ANA, "G", [ANA]), "grupo_sem_membros");
    assert.equal(await erro(ANA, "G", ["99999999-9999-9999-9999-999999999999"]), "grupo_sem_membros");
    assert.equal(await erro(null, "G", [BRUNO]), "nao_logado");
    const id = await criar(ANA, "  Time  ", [BRUNO]);
    assert.equal((await banco.admin("select nome from public.chats where id = $1", [id]))[0].nome, "Time");
});

test("o grupo aparece na lista de quem é membro, abaixo do Avisos", async () => {
    const conversas = await banco.como(BRUNO, "select * from public.listar_conversas()");
    assert.equal(conversas[0].tipo, "avisos");
    const linha = conversas.find((c) => c.chat_id === grupo);
    assert.equal(linha.tipo, "grupo");
    assert.equal(linha.nome, "Projeto X");
    assert.equal(linha.outro_id, null);
    assert.equal((await banco.como(CARLA, "select * from public.listar_conversas()")).some((c) => c.chat_id === grupo), false);
});

test("dados e membros do grupo só para quem é membro", async () => {
    const [info] = await banco.como(BRUNO, "select * from public.info_grupo($1)", [grupo]);
    assert.deepEqual(info, { tipo: "grupo", nome: "Projeto X", sou_admin: false, so_admins_enviam: false, membros: 2, responsavel: null });
    const lista = await banco.como(BRUNO, "select user_id, login, admin from public.listar_membros($1)", [grupo]);
    assert.deepEqual(lista, [{ user_id: ANA, login: "ana", admin: true }, { user_id: BRUNO, login: "bruno", admin: false }]);
    assert.equal((await banco.como(CARLA, "select * from public.info_grupo($1)", [grupo])).length, 0);
    assert.equal((await banco.como(CARLA, "select * from public.listar_membros($1)", [grupo])).length, 0);
});

test("membro escreve; quem não é membro não vê nem escreve", async () => {
    assert.equal(await banco.erroComo(BRUNO, "insert into public.mensagens (chat_id, texto) values ($1, 'bom dia')", [grupo]), null);
    assert.match(await banco.erroComo(CARLA, "insert into public.mensagens (chat_id, texto) values ($1, 'x')", [grupo]), /row-level security/);
    for (const tabela of ["mensagens", "chat_membros"]) {
        assert.equal((await banco.como(CARLA, `select 1 from public.${tabela} where chat_id = $1`, [grupo])).length, 0, tabela);
    }
    assert.equal((await banco.como(CARLA, "select 1 from public.chats where id = $1", [grupo])).length, 0);
});

test("só admin muda o grupo; quem não é membro nem chega lá", async () => {
    const chamadas = [
        ["select public.adicionar_membros($1, $2)", [grupo, [CARLA]]],
        ["select public.remover_membro($1, $2)", [grupo, ANA]],
        ["select public.definir_admin($1, $2, true)", [grupo, BRUNO]],
        ["select public.renomear_grupo($1, 'Outro')", [grupo]],
        ["select public.definir_so_admins_enviam($1, true)", [grupo]],
    ];
    for (const [sql, args] of chamadas) {
        assert.equal(await banco.erroComo(BRUNO, sql, args), "nao_e_admin", sql);
        assert.equal(await banco.erroComo(CARLA, sql, args), "nao_e_membro", sql);
    }
});

test("com 'só admins enviam' ligado, só admin escreve", async () => {
    await banco.como(ANA, "select public.definir_so_admins_enviam($1, true)", [grupo]);
    assert.equal(await banco.erroComo(BRUNO, "insert into public.mensagens (chat_id, texto) values ($1, 'x')", [grupo]), "so_admins_enviam");
    assert.equal(await banco.erroComo(ANA, "insert into public.mensagens (chat_id, texto) values ($1, 'só eu')", [grupo]), null);
    await banco.como(ANA, "select public.definir_so_admins_enviam($1, false)", [grupo]);
    assert.equal(await banco.erroComo(BRUNO, "insert into public.mensagens (chat_id, texto) values ($1, 'agora sim')", [grupo]), null);
    const lidos = await textos(BRUNO, grupo);
    assert.ok(lidos.includes('ana ligou "só admins enviam"'));
    assert.ok(lidos.includes('ana desligou "só admins enviam"'));
});

test("quem entra vê só o que veio a partir da entrada", async () => {
    await envelhecer(grupo);
    await banco.como(ANA, "select public.adicionar_membros($1, $2)", [grupo, [CARLA, BRUNO]]);
    assert.deepEqual(await textos(CARLA, grupo), ["ana adicionou carla"]);
    assert.equal((await membros(grupo)).length, 3);
});

test("admin nomeia e tira admins, mas o grupo nunca fica sem admin", async () => {
    await banco.como(ANA, "select public.definir_admin($1, $2, true)", [grupo, BRUNO]);
    await banco.como(ANA, "select public.definir_admin($1, $2, false)", [grupo, ANA]);
    assert.deepEqual((await membros(grupo)).filter((m) => m.admin).map((m) => m.user_id), [BRUNO]);
    assert.equal(await banco.erroComo(BRUNO, "select public.definir_admin($1, $2, false)", [grupo, BRUNO]), "ultimo_admin");
    const lidos = await textos(CARLA, grupo);
    assert.ok(lidos.includes("ana tornou bruno admin"));
    assert.ok(lidos.includes("ana deixou de ser admin"));
});

test("admin remove alguém, e essa pessoa perde o acesso ao grupo inteiro", async () => {
    await banco.como(BRUNO, "select public.remover_membro($1, $2)", [grupo, CARLA]);
    assert.equal((await banco.como(CARLA, "select 1 from public.mensagens where chat_id = $1", [grupo])).length, 0);
    assert.equal((await banco.como(CARLA, "select * from public.info_grupo($1)", [grupo])).length, 0);
    assert.equal((await banco.como(CARLA, "select * from public.listar_conversas()")).some((c) => c.chat_id === grupo), false);
    assert.equal(await banco.erroComo(CARLA, "select public.sair_do_grupo($1)", [grupo]), "nao_e_membro");
    assert.ok((await textos(BRUNO, grupo)).includes("bruno removeu carla"));
    assert.equal(await banco.erroComo(BRUNO, "select public.remover_membro($1, $2)", [grupo, BRUNO]), "remover_voce");
    const antes = (await textos(BRUNO, grupo)).length;
    assert.equal(await banco.erroComo(BRUNO, "select public.remover_membro($1, $2)", [grupo, CARLA]), null, "remover quem já saiu não dá erro");
    assert.equal((await textos(BRUNO, grupo)).length, antes, "e não registra nada");
});

test("quem volta para o grupo vê só a partir da nova entrada", async () => {
    await envelhecer(grupo);
    await banco.como(BRUNO, "select public.adicionar_membros($1, $2)", [grupo, [CARLA]]);
    assert.deepEqual(await textos(CARLA, grupo), ["bruno adicionou carla"]);
});

test("admin renomeia o grupo", async () => {
    assert.equal(await banco.erroComo(BRUNO, "select public.renomear_grupo($1, '  ')", [grupo]), "nome_vazio");
    await banco.como(BRUNO, "select public.renomear_grupo($1, 'Projeto Y')", [grupo]);
    assert.equal((await banco.como(CARLA, "select nome from public.info_grupo($1)", [grupo]))[0].nome, "Projeto Y");
    assert.ok((await textos(CARLA, grupo)).includes('bruno mudou o nome do grupo para "Projeto Y"'));
});

test("ao sair: o membro mais antigo vira admin; o último a sair apaga o grupo", async () => {
    const saida = await criar(ANA, "Saída", [BRUNO]);
    await banco.admin("update public.chat_membros set entrou_em = entrou_em - interval '1 minute' where chat_id = $1", [saida]);
    await banco.como(ANA, "select public.adicionar_membros($1, $2)", [saida, [CARLA]]);
    await banco.como(ANA, "select public.sair_do_grupo($1)", [saida]);
    assert.deepEqual(await membros(saida), [{ user_id: BRUNO, admin: true }, { user_id: CARLA, admin: false }]);
    const lidos = await textos(CARLA, saida);
    assert.ok(lidos.includes("ana saiu"));
    assert.ok(lidos.includes("bruno agora é admin"));
    assert.equal((await banco.como(ANA, "select * from public.info_grupo($1)", [saida])).length, 0);
    await banco.como(BRUNO, "select public.sair_do_grupo($1)", [saida]);
    await banco.como(CARLA, "select public.sair_do_grupo($1)", [saida]);
    assert.equal((await banco.admin("select count(*)::int as n from public.chats where id = $1", [saida]))[0].n, 0);
    assert.equal((await banco.admin("select count(*)::int as n from public.mensagens where chat_id = $1", [saida]))[0].n, 0);
});

test("funções de grupo não valem para o chat a dois nem para o Avisos", async () => {
    const [{ id: contato }] = await banco.como(BRUNO, "select public.adicionar_contato('ana@motomar.com.br') as id");
    const [{ id: direto }] = await banco.como(BRUNO, "select public.abrir_chat($1) as id", [contato]);
    assert.equal(await banco.erroComo(ANA, "select public.sair_do_grupo($1)", [direto]), "nao_e_grupo");
    assert.equal(await banco.erroComo(ANA, "select public.definir_admin($1, $2, true)", [direto, ANA]), "nao_e_grupo");
    const [{ id: avisos }] = await banco.admin("select id from public.chats where tipo = 'avisos'");
    assert.equal(await banco.erroComo(ANA, "select public.sair_do_grupo($1)", [avisos]), "operacao_no_avisos");
});

test("setor: criado no painel com o supervisor como admin, depois funciona como grupo", async () => {
    const [{ id: setor }] = await banco.admin("select public.criar_setor('Financeiro', $1) as id", [CARLA]);
    assert.equal((await banco.admin("select tipo from public.chats where id = $1", [setor]))[0].tipo, "setor");
    assert.deepEqual(await membros(setor), [{ user_id: CARLA, admin: true }]);
    assert.ok((await banco.como(CARLA, "select * from public.listar_conversas()")).some((c) => c.chat_id === setor && c.tipo === "setor"));
    assert.deepEqual(await textos(CARLA, setor), ['Setor "Financeiro" criado com carla como admin']);
    await banco.como(CARLA, "select public.adicionar_membros($1, $2)", [setor, [ANA]]);
    assert.equal(await banco.erroComo(ANA, "select public.sair_do_grupo($1)", [setor]), null);
    assert.equal(await banco.capturarErro(() => banco.admin("select public.criar_setor('Compras', null)")), "usuario_nao_encontrado");
    assert.match(await banco.erroComo(ANA, "select public.criar_setor('Compras', $1)", [ANA]), /permission denied/);
});

test("ninguém entra no grupo, vira admin ou renomeia pelo console", async () => {
    assert.match(await banco.erroComo(ANA, "insert into public.chat_membros (chat_id, user_id) values ($1, $2)", [grupo, ANA]), /permission denied/);
    assert.match(await banco.erroComo(BRUNO, "update public.chat_membros set admin = true where chat_id = $1", [grupo]), /permission denied/);
    assert.match(await banco.erroComo(BRUNO, "update public.chats set nome = 'hack' where id = $1", [grupo]), /permission denied/);
});

test("visitante sem login não chama as funções de grupo", async () => {
    const chamadas = [
        ["select public.criar_grupo('G', $1)", [[BRUNO]]],
        ["select public.adicionar_membros($1, $2)", [grupo, [CARLA]]],
        ["select public.remover_membro($1, $2)", [grupo, CARLA]],
        ["select public.sair_do_grupo($1)", [grupo]],
        ["select public.definir_admin($1, $2, true)", [grupo, CARLA]],
        ["select public.renomear_grupo($1, 'x')", [grupo]],
        ["select public.definir_so_admins_enviam($1, true)", [grupo]],
        ["select * from public.info_grupo($1)", [grupo]],
        ["select * from public.listar_membros($1)", [grupo]],
    ];
    for (const [sql, args] of chamadas) {
        assert.match(await banco.erroAnonimo(sql, args), /permission denied/, sql);
    }
});
