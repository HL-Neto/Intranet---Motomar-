// Chat compartilhado: o contato é de um lado só, mas o chat é dos dois.
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { ANA, BRUNO, CARLA, criarBanco } from "./ajuda.mjs";

let banco;
let contatoDoBruno;
let chat;

before(async () => {
    banco = await criarBanco();
    // só o Bruno adiciona a Ana
    [{ id: contatoDoBruno }] = await banco.como(BRUNO, "select public.adicionar_contato('ana@motomar.com.br') as id");
});

test("estrutura antiga (chat, pic, vid, aud, img, msg) não existe mais", async () => {
    const antigas = await banco.admin(`
        select table_name from information_schema.tables
        where table_schema = 'public' and table_name in ('chat', 'pic', 'vid', 'aud', 'img', 'msg')`);
    assert.deepEqual(antigas, []);
});

test("Bruno abre o chat com a Ana; abrir de novo devolve o mesmo", async () => {
    [{ id: chat }] = await banco.como(BRUNO, "select public.abrir_chat($1) as id", [contatoDoBruno]);
    const [{ id: denovo }] = await banco.como(BRUNO, "select public.abrir_chat($1) as id", [contatoDoBruno]);
    assert.ok(chat);
    assert.equal(denovo, chat);
});

test("chat direto nasce com os dois como membros, nenhum admin", async () => {
    const membros = await banco.admin("select user_id, admin from public.chat_membros where chat_id = $1 order by user_id", [chat]);
    assert.deepEqual(membros, [{ user_id: ANA, admin: false }, { user_id: BRUNO, admin: false }]);
});

test("chat sem mensagem não aparece para a Ana", async () => {
    assert.equal((await banco.como(ANA, "select * from public.listar_conversas() where tipo = 'direto'")).length, 0);
});

test("depois da primeira mensagem, a Ana vê a conversa com o Bruno como não-contato", async () => {
    await banco.como(BRUNO, "insert into public.mensagens (chat_id, texto) values ($1, 'oi Ana')", [chat]);
    const conversas = await banco.como(ANA, "select * from public.listar_conversas() where tipo = 'direto'");
    assert.equal(conversas.length, 1);
    assert.equal(conversas[0].chat_id, chat);
    assert.equal(conversas[0].login, "bruno");
    assert.equal(conversas[0].e_contato, false);
});

test("Ana lê e responde sem ter o Bruno nos contatos", async () => {
    const [mensagem] = await banco.como(ANA, "select texto from public.mensagens where chat_id = $1", [chat]);
    assert.equal(mensagem.texto, "oi Ana");
    assert.equal(await banco.erroComo(ANA, "insert into public.mensagens (chat_id, texto) values ($1, 'oi Bruno')", [chat]), null);
    assert.equal((await banco.como(BRUNO, "select id from public.mensagens where chat_id = $1", [chat])).length, 2);
});

test("quando a Ana adiciona o Bruno, o chat dela é o mesmo", async () => {
    const [{ id: contatoDaAna }] = await banco.como(ANA, "select public.adicionar_contato('bruno@motomar.com.br') as id");
    const [{ id: chatDaAna }] = await banco.como(ANA, "select public.abrir_chat($1) as id", [contatoDaAna]);
    assert.equal(chatDaAna, chat);
    assert.equal((await banco.admin("select count(*)::int as n from public.chats where tipo = 'direto'"))[0].n, 1);
    const [info] = await banco.como(ANA, "select * from public.info_chat($1)", [chat]);
    assert.equal(info.e_contato, true);
});

test("Carla (fora do chat) não vê nem escreve", async () => {
    assert.equal((await banco.como(CARLA, "select id from public.mensagens")).length, 0);
    assert.equal((await banco.como(CARLA, "select id from public.chats where id = $1", [chat])).length, 0);
    assert.equal((await banco.como(CARLA, "select * from public.info_chat($1)", [chat])).length, 0);
    assert.match(await banco.erroComo(CARLA, "insert into public.mensagens (chat_id, texto) values ($1, 'x')", [chat]), /row-level security/);
    assert.equal(await banco.erroComo(CARLA, "select public.abrir_chat($1)", [contatoDoBruno]), "contato_nao_encontrado");
});

test("regras de envio", async () => {
    assert.match(await banco.erroComo(ANA, "insert into public.mensagens (chat_id, autor_id, texto) values ($1, $2, 'x')", [chat, BRUNO]), /row-level security/, "em nome de outro");
    assert.match(await banco.erroComo(ANA, "insert into public.mensagens (chat_id, texto, baixado_em) values ($1, 'x', now())", [chat]), /row-level security/, "já baixada");
    assert.match(await banco.erroComo(ANA, "insert into public.mensagens (chat_id, texto) values ($1, '   ')", [chat]), /mensagens_texto_preenchido/, "texto vazio");
    assert.match(await banco.erroComo(ANA, "insert into public.chats (user_a, user_b) values ($1, $2)", [ANA, CARLA]), /permission denied/, "chat direto na tabela");
});

test("visitante sem login não chama as funções do chat", async () => {
    for (const sql of ["select public.abrir_chat($1)", "select * from public.info_chat($1)", "select public.confirmar_download($1)"]) {
        assert.match(await banco.erroAnonimo(sql, [chat]), /permission denied/, sql);
    }
    assert.match(await banco.erroAnonimo("select * from public.listar_conversas()"), /permission denied/);
});

test("mensagens estão no tempo real", async () => {
    const tabelas = await banco.admin("select tablename from pg_publication_tables where pubname = 'supabase_realtime'");
    assert.ok(tabelas.some((t) => t.tablename === "mensagens"));
});

test("conversa mais recente vem primeiro", async () => {
    const [{ id: contatoBC }] = await banco.como(BRUNO, "select public.adicionar_contato('carla@motomar.com.br') as id");
    const [{ id: chatBC }] = await banco.como(BRUNO, "select public.abrir_chat($1) as id", [contatoBC]);
    await banco.como(BRUNO, "insert into public.mensagens (chat_id, texto) values ($1, 'oi Carla')", [chatBC]);
    const conversas = await banco.como(BRUNO, "select chat_id from public.listar_conversas() where tipo = 'direto'");
    assert.deepEqual(conversas.map((c) => c.chat_id), [chatBC, chat]);
});

test("apagar um usuário apaga os chats dele", async () => {
    await banco.admin("delete from auth.users where id = $1", [CARLA]);
    assert.equal((await banco.admin("select count(*)::int as n from public.chats where tipo = 'direto'"))[0].n, 1, "sobra só o chat Ana-Bruno");
});
