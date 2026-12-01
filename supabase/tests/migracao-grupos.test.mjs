// Migração dos grupos com dados antigos: o chat a dois continua igual para os dois.
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { ANA, BRUNO, criarBanco } from "./ajuda.mjs";

const BAIXADA = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1";
const PENDENTE = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2";
let banco;
let chat;

before(async () => {
    banco = await criarBanco({
        cadastrarAntesDe: "20261201120000",
        // roda com o banco ainda na versão de antes dos grupos
        depoisDeCadastrar: async (antigo) => {
            const [{ id: contato }] = await antigo.como(BRUNO, "select public.adicionar_contato('ana@motomar.com.br') as id");
            [{ id: chat }] = await antigo.como(BRUNO, "select public.abrir_chat($1) as id", [contato]);
            await antigo.como(BRUNO, "insert into public.mensagens (chat_id, texto) values ($1, 'oi Ana')", [chat]);
            for (const id of [BAIXADA, PENDENTE]) {
                await antigo.como(BRUNO, "insert into storage.objects (bucket_id, name) values ('chat-arquivos', $1)", [`${chat}/${id}`]);
                await antigo.como(BRUNO, `insert into public.mensagens (id, chat_id, tipo, arquivo_path, arquivo_nome, arquivo_mime, arquivo_tamanho)
                    values ($1, $2, 'imagem', $3, 'foto.jpg', 'image/jpeg', 1234)`, [id, chat, `${chat}/${id}`]);
            }
            await antigo.como(ANA, "delete from storage.objects where name = $1", [`${chat}/${BAIXADA}`]);
            await antigo.como(ANA, "select public.confirmar_download($1)", [BAIXADA]);
        },
    });
});

const mensagem = async (id) => (await banco.admin("select * from public.mensagens where id = $1", [id]))[0];

test("o chat antigo vira 'direto' e ganha os dois membros desde a criação", async () => {
    const [c] = await banco.admin("select tipo, nome, so_admins_enviam from public.chats where id = $1", [chat]);
    assert.deepEqual(c, { tipo: "direto", nome: null, so_admins_enviam: false });
    const membros = await banco.admin(`
        select m.user_id, m.admin, m.entrou_em = c.created_at as desde_o_inicio
        from public.chat_membros m join public.chats c on c.id = m.chat_id
        where m.chat_id = $1 order by m.user_id`, [chat]);
    assert.deepEqual(membros, [
        { user_id: ANA, admin: false, desde_o_inicio: true },
        { user_id: BRUNO, admin: false, desde_o_inicio: true },
    ]);
});

test("os dois continuam vendo a mesma conversa", async () => {
    for (const [quem, outro] of [[ANA, BRUNO], [BRUNO, ANA]]) {
        assert.equal((await banco.como(quem, "select id from public.mensagens where chat_id = $1", [chat])).length, 3);
        const conversas = await banco.como(quem, "select chat_id from public.listar_conversas() where tipo = 'direto'");
        assert.deepEqual(conversas.map((c) => c.chat_id), [chat]);
        const [info] = await banco.como(quem, "select outro_id from public.info_chat($1)", [chat]);
        assert.equal(info.outro_id, outro);
    }
});

test("arquivo baixado antes: conta 1 de 1 e o download fica em nome da Ana", async () => {
    const m = await mensagem(BAIXADA);
    assert.equal(m.destinatarios, 1);
    assert.equal(m.baixados, 1);
    assert.equal(m.arquivo_path, null);
    assert.equal((await banco.como(ANA, "select 1 from public.downloads where mensagem_id = $1", [BAIXADA])).length, 1);
    assert.equal((await banco.como(BRUNO, "select 1 from public.downloads where mensagem_id = $1", [BAIXADA])).length, 0, "cada um vê só os próprios downloads");
});

test("arquivo pendente continua esperando a Ana", async () => {
    const m = await mensagem(PENDENTE);
    assert.equal(m.destinatarios, 1);
    assert.equal(m.baixados, 0);
    assert.equal((await banco.como(ANA, "select id from storage.objects where name = $1", [`${chat}/${PENDENTE}`])).length, 1);
});

test("mensagem de texto fica sem contagem", async () => {
    const [m] = await banco.admin("select destinatarios, baixados from public.mensagens where chat_id = $1 and tipo = 'texto'", [chat]);
    assert.deepEqual(m, { destinatarios: null, baixados: 0 });
});

test("grupo sem nome é recusado pelo banco", async () => {
    const erro = await banco.capturarErro(() => banco.admin("insert into public.chats (tipo) values ('grupo')"));
    assert.match(erro, /chats_par_ou_nome/);
});
