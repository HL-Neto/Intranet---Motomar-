// Arquivos do chat: ficam no Storage até o destinatário baixar, por no máximo 30 horas.
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { ANA, BRUNO, CARLA, criarBanco } from "./ajuda.mjs";

let banco;
let chat;

// mensagem de imagem do Bruno para a Ana; "horasAtras" simula uma mensagem antiga
async function enviarImagem(id, horasAtras = 0) {
    const caminho = `${chat}/${id}`;
    await banco.como(BRUNO, "insert into storage.objects (bucket_id, name) values ('chat-arquivos', $1)", [caminho]);
    await banco.como(BRUNO, `
        insert into public.mensagens (id, chat_id, tipo, arquivo_path, arquivo_nome, arquivo_mime, arquivo_tamanho)
        values ($1, $2, 'imagem', $3, 'foto.jpg', 'image/jpeg', 1234)`, [id, chat, caminho]);
    if (horasAtras) {
        await banco.admin("update public.mensagens set created_at = now() - make_interval(hours => $2) where id = $1", [id, horasAtras]);
        await banco.admin("update storage.objects set created_at = now() - make_interval(hours => $2) where name = $1", [caminho, horasAtras]);
    }
    return caminho;
}

const podeVer = async (usuario, caminho) =>
    (await banco.como(usuario, "select id from storage.objects where name = $1", [caminho])).length === 1;

before(async () => {
    banco = await criarBanco();
    const [{ id: contato }] = await banco.como(BRUNO, "select public.adicionar_contato('ana@motomar.com.br') as id");
    [{ id: chat }] = await banco.como(BRUNO, "select public.abrir_chat($1) as id", [contato]);
});

test("bucket chat-arquivos: privado, 50 MB, só imagem/vídeo/áudio", async () => {
    const [bucket] = await banco.admin("select * from storage.buckets where id = 'chat-arquivos'");
    assert.equal(bucket.public, false);
    assert.equal(Number(bucket.file_size_limit), 52428800);
    assert.deepEqual(bucket.allowed_mime_types, ["image/*", "video/*", "audio/*"]);
});

test("só os dois do chat enviam e veem arquivos", async () => {
    const caminho = await enviarImagem("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1");
    assert.equal(await podeVer(ANA, caminho), true);
    assert.equal(await podeVer(CARLA, caminho), false);
    assert.match(await banco.erroComo(CARLA, "insert into storage.objects (bucket_id, name) values ('chat-arquivos', $1)", [`${chat}/intrusa`]), /row-level security/);
});

test("mensagem só aponta para o próprio arquivo (<chat>/<id da mensagem>)", async () => {
    const apontar = (caminho) => banco.erroComo(BRUNO, `
        insert into public.mensagens (chat_id, tipo, arquivo_path, arquivo_nome) values ($1, 'imagem', $2, 'x.jpg')`, [chat, caminho]);
    assert.equal(await apontar("outro-chat/x"), "arquivo_invalido");
    assert.equal(await apontar(`${chat}/x`), "arquivo_invalido", "pasta certa, mas o nome não é o id da mensagem");
});

test("confirmar download: só a destinatária, e só em mensagem com arquivo", async () => {
    const id = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1";
    const [{ id: texto }] = await banco.como(BRUNO, "insert into public.mensagens (chat_id, texto) values ($1, 'veja a foto') returning id", [chat]);
    assert.equal(await banco.erroComo(BRUNO, "select public.confirmar_download($1)", [id]), "voce_enviou");
    assert.equal(await banco.erroComo(CARLA, "select public.confirmar_download($1)", [id]), "mensagem_nao_encontrada");
    assert.equal(await banco.erroComo(ANA, "select public.confirmar_download($1)", [texto]), "sem_arquivo");
});

test("Ana baixa: confirma, tira do Storage e marca a mensagem", async () => {
    const id = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1";
    const caminho = `${chat}/${id}`;
    const apagar = async (quem) => (await banco.como(quem, "delete from storage.objects where name = $1 returning id", [caminho])).length;
    assert.equal(await apagar(CARLA), 0, "Carla não apaga");
    assert.equal(await apagar(ANA), 0, "nem a Ana, antes de confirmar");
    assert.equal((await banco.como(ANA, "select public.confirmar_download($1) as todos", [id]))[0].todos, true);
    assert.equal(await apagar(ANA), 1);
    await banco.como(ANA, "select public.marcar_arquivos_baixados($1)", [[id]]);
    const [mensagem] = await banco.como(BRUNO, "select * from public.mensagens where id = $1", [id]);
    assert.equal(mensagem.arquivo_path, null);
    assert.notEqual(mensagem.baixado_em, null);
    assert.equal(mensagem.expirado_em, null);
    assert.equal(await banco.erroComo(ANA, "select public.confirmar_download($1)", [id]), null, "confirmar de novo não dá erro");
});

test("depois de 30 horas o Storage recusa o download, mesmo antes da limpeza", async () => {
    const nova = await enviarImagem("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2", 29);
    const velha = await enviarImagem("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3", 31);
    assert.equal(await podeVer(ANA, nova), true, "29 horas: ainda dá");
    assert.equal(await podeVer(ANA, velha), false, "31 horas: não dá mais");
});

test("limpeza: lista os vencidos e os arquivos soltos, e só o servidor pode chamar", async () => {
    // arquivo solto: subiu para o Storage, mas a mensagem não foi criada
    await banco.como(BRUNO, "insert into storage.objects (bucket_id, name) values ('chat-arquivos', $1)", [`${chat}/solto`]);
    await banco.admin("update storage.objects set created_at = now() - interval '31 hours' where name = $1", [`${chat}/solto`]);

    const vencidos = await banco.servidor("select * from public.arquivos_vencidos()");
    assert.deepEqual(
        vencidos.map((v) => v.caminho).sort(),
        [`${chat}/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3`, `${chat}/solto`],
    );
    assert.equal(vencidos.find((v) => v.caminho.endsWith("solto")).mensagem_id, null);
    assert.equal(vencidos.find((v) => v.caminho.endsWith("aaa3")).motivo, "vencido");
    assert.equal(vencidos.find((v) => v.caminho.endsWith("solto")).motivo, "solto");

    assert.match(await banco.erroComo(ANA, "select * from public.arquivos_vencidos()"), /permission denied/);
    assert.match(await banco.erroComo(ANA, "select public.marcar_arquivos_expirados($1)", [[]]), /permission denied/);
});

test("limpeza: marcar como expirado tira o caminho e guarda a data", async () => {
    const id = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3";
    await banco.servidor("select public.marcar_arquivos_expirados($1)", [[id]]);
    const [mensagem] = await banco.como(ANA, "select * from public.mensagens where id = $1", [id]);
    assert.equal(mensagem.arquivo_path, null);
    assert.notEqual(mensagem.expirado_em, null);
    assert.equal(mensagem.baixado_em, null);
    assert.equal((await banco.servidor("select * from public.arquivos_vencidos() where mensagem_id is not null")).length, 0);
});

test("arquivo no chat direto: 1 destinatário, e o app não escolhe a contagem", async () => {
    const id = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa9";
    const [m] = await banco.como(BRUNO, `
        insert into public.mensagens (id, chat_id, tipo, arquivo_path, arquivo_nome, destinatarios)
        values ($1, $2, 'imagem', $3, 'foto.jpg', 99) returning destinatarios, baixados`, [id, chat, `${chat}/${id}`]);
    assert.deepEqual(m, { destinatarios: 1, baixados: 0 });
    const outro = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa8";
    assert.match(await banco.erroComo(BRUNO, `
        insert into public.mensagens (id, chat_id, tipo, arquivo_path, arquivo_nome, baixados)
        values ($1, $2, 'imagem', $3, 'foto.jpg', 1)`, [outro, chat, `${chat}/${outro}`]), /row-level security/);
});
