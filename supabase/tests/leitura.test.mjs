// Prévia da última mensagem e não lidas na lista de conversas, e "até onde li" (tabela leituras).
// O relógio do PGlite pode dar o mesmo horário a comandos seguidos: por isso os testes "recuam"
// a entrada e a leitura, e "envelhecem" mensagens, quando o antes/depois importa.
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { ANA, BRUNO, CARLA, DIEGO, cadastrar, criarBanco } from "./ajuda.mjs";

let banco;

const criar = async (quem, nome, membros) => (await banco.como(quem, "select public.criar_grupo($1, $2) as id", [nome, membros]))[0].id;
const escrever = (quem, chat, texto) => banco.como(quem, "insert into public.mensagens (chat_id, texto) values ($1, $2)", [chat, texto]);
const linha = async (quem, chat) => (await banco.como(quem, "select * from public.listar_conversas() where chat_id = $1", [chat]))[0];
const marcar = (quem, chat, ate) => banco.como(quem, `select public.marcar_como_lida($1, ${ate})`, [chat]);
const leitura = async (quem, chat) =>
    (await banco.admin("select lida_ate, lida_ate <= now() as ate_agora from public.leituras where chat_id = $1 and user_id = $2", [chat, quem]))[0];

// entrada e leitura de todos do chat uma hora antes: o que for escrito agora fica depois delas
async function recuar(chat) {
    await banco.admin("update public.chat_membros set entrou_em = entrou_em - interval '1 hour' where chat_id = $1", [chat]);
    await banco.admin("update public.leituras set lida_ate = lida_ate - interval '1 hour' where chat_id = $1", [chat]);
}

// as mensagens que já existem no chat ficam mais antigas que as próximas
const envelhecer = (chat, minutos = 1) =>
    banco.admin("update public.mensagens set created_at = created_at - make_interval(mins => $2) where chat_id = $1", [chat, minutos]);

before(async () => {
    banco = await criarBanco();
});

test("quem já tinha conversa começa sem não lidas", async () => {
    let chat;
    const antigo = await criarBanco({
        cadastrarAntesDe: "20261203120000",
        // roda com o banco ainda na versão de antes das leituras
        depoisDeCadastrar: async (b) => {
            const [{ id: contato }] = await b.como(BRUNO, "select public.adicionar_contato('ana@motomar.com.br') as id");
            [{ id: chat }] = await b.como(BRUNO, "select public.abrir_chat($1) as id", [contato]);
            // a entrada fica uma hora antes: sem a migração marcar tudo como lido, 'oi Ana' contaria
            await b.admin("update public.chat_membros set entrou_em = entrou_em - interval '1 hour' where chat_id = $1", [chat]);
            await b.como(BRUNO, "insert into public.mensagens (chat_id, texto) values ($1, 'oi Ana')", [chat]);
        },
    });
    const daAna = (await antigo.como(ANA, "select * from public.listar_conversas() where chat_id = $1", [chat]))[0];
    const doBruno = (await antigo.como(BRUNO, "select * from public.listar_conversas() where chat_id = $1", [chat]))[0];
    assert.equal(daAna.nao_lidas, 0);
    assert.equal(doBruno.nao_lidas, 0);
    assert.deepEqual(
        { ultima_tipo: daAna.ultima_tipo, ultima_texto: daAna.ultima_texto, ultima_minha: daAna.ultima_minha, ultima_autor: daAna.ultima_autor },
        { ultima_tipo: "texto", ultima_texto: "oi Ana", ultima_minha: false, ultima_autor: "bruno" },
    );
});

let grupo;

test("mensagem do outro conta; a minha e a de sistema não", async () => {
    grupo = await criar(ANA, "Projeto X", [BRUNO]);
    await recuar(grupo);
    await escrever(BRUNO, grupo, "um");
    await escrever(BRUNO, grupo, "dois");
    await escrever(ANA, grupo, "três");
    assert.equal((await linha(ANA, grupo)).nao_lidas, 2);
    assert.equal((await linha(BRUNO, grupo)).nao_lidas, 1);

    await banco.como(ANA, "select public.renomear_grupo($1, 'Projeto Y')", [grupo]);
    assert.equal((await linha(BRUNO, grupo)).nao_lidas, 1, "a mensagem de sistema não conta");
});

test("marcar como lida zera, não volta atrás e não passa de agora", async () => {
    await marcar(ANA, grupo, "now()");
    assert.equal((await linha(ANA, grupo)).nao_lidas, 0);

    const antes = await leitura(ANA, grupo);
    await marcar(ANA, grupo, "now() - interval '2 hours'");
    assert.deepEqual(await leitura(ANA, grupo), antes, "não volta atrás");

    await marcar(ANA, grupo, "now() + interval '1 day'");
    assert.equal((await leitura(ANA, grupo)).ate_agora, true, "não vai para o futuro");
});

test("marcar como lida exige login e ser membro", async () => {
    assert.equal(await banco.erroComo(null, "select public.marcar_como_lida($1, now())", [grupo]), "nao_logado");
    assert.equal(await banco.erroComo(CARLA, "select public.marcar_como_lida($1, now())", [grupo]), "nao_e_membro");
    const [{ id: avisos }] = await banco.admin("select id from public.chats where tipo = 'avisos'");
    assert.equal(await banco.erroComo(CARLA, "select public.marcar_como_lida($1, now())", [avisos]), null, "ler o Avisos não é alterá-lo");
});

test("ninguém lê a tabela de leituras", async () => {
    assert.match(await banco.erroComo(ANA, "select * from public.leituras"), /permission denied/);
    assert.match(await banco.erroAnonimo("select * from public.leituras"), /permission denied/);
});

let segundo;

test("quem entra no grupo não vê nem conta o que veio antes", async () => {
    segundo = await criar(ANA, "Segundo", [BRUNO]);
    await recuar(segundo);
    await escrever(BRUNO, segundo, "segredo");
    await envelhecer(segundo);
    await banco.como(ANA, "select public.adicionar_membros($1, $2)", [segundo, [CARLA]]);

    const daCarla = await linha(CARLA, segundo);
    assert.equal(daCarla.ultima_tipo, "sistema");
    assert.equal(daCarla.ultima_texto, "ana adicionou carla");
    assert.equal(daCarla.nao_lidas, 0);
});

test("quem sai e volta conta a partir da nova entrada", async () => {
    await marcar(CARLA, segundo, "now()");
    assert.ok(await leitura(CARLA, segundo), "a leitura existe enquanto ela é membro");

    await banco.como(CARLA, "select public.sair_do_grupo($1)", [segundo]);
    assert.equal(await leitura(CARLA, segundo), undefined, "sair apaga a leitura");

    await escrever(BRUNO, segundo, "enquanto fora");
    await envelhecer(segundo);
    await banco.como(ANA, "select public.adicionar_membros($1, $2)", [segundo, [CARLA]]);
    // a nova entrada fica um pouco antes de agora, mas depois de tudo que foi envelhecido
    await banco.admin("update public.chat_membros set entrou_em = entrou_em - interval '30 seconds' where chat_id = $1 and user_id = $2", [segundo, CARLA]);
    await escrever(BRUNO, segundo, "de volta");

    const daCarla = await linha(CARLA, segundo);
    assert.equal(daCarla.nao_lidas, 1, "só 'de volta' conta");
    assert.equal(daCarla.ultima_texto, "de volta");
});

test("cadastro novo não herda o Avisos como não lido", async () => {
    const [{ id: avisos }] = await banco.admin("select id from public.chats where tipo = 'avisos'");
    await banco.admin("select public.definir_responsavel_do_avisos($1)", [ANA]);
    await envelhecer(avisos, 2);
    await escrever(ANA, avisos, "reunião às 10");
    await envelhecer(avisos);

    await cadastrar(banco, DIEGO, "diego@motomar.com.br", "diego");
    const doDiego = await linha(DIEGO, avisos);
    assert.equal(doDiego.nao_lidas, 0);
    assert.equal(doDiego.ultima_texto, "reunião às 10");
    assert.equal(doDiego.ultima_autor, "ana");
});

test("texto longo vem cortado em 200", async () => {
    await escrever(ANA, grupo, "a".repeat(300));
    assert.equal((await linha(ANA, grupo)).ultima_texto.length, 200);
});

test("prévia de arquivo, de conta apagada e minha", async () => {
    const terceiro = await criar(ANA, "Terceiro", [BRUNO]);
    await recuar(terceiro);
    await envelhecer(terceiro);

    const id = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1";
    await banco.como(ANA, `insert into public.mensagens (id, chat_id, tipo, arquivo_path, arquivo_nome, arquivo_mime, arquivo_tamanho)
        values ($1, $2, 'imagem', $3, 'foto.jpg', 'image/jpeg', 1234)`, [id, terceiro, `${terceiro}/${id}`]);

    const daAna = await linha(ANA, terceiro);
    assert.deepEqual(
        { tipo: daAna.ultima_tipo, texto: daAna.ultima_texto, minha: daAna.ultima_minha, autor: daAna.ultima_autor },
        { tipo: "imagem", texto: null, minha: true, autor: null },
    );
    const doBruno = await linha(BRUNO, terceiro);
    assert.equal(doBruno.ultima_minha, false);
    assert.equal(doBruno.ultima_autor, "ana");
    assert.equal(doBruno.nao_lidas, 1, "arquivo conta como não lido");

    await envelhecer(terceiro);
    await escrever(BRUNO, terceiro, "tchau");
    await banco.admin("delete from auth.users where id = $1", [BRUNO]);

    const depois = await linha(ANA, terceiro);
    assert.equal(depois.ultima_texto, "tchau");
    assert.equal(depois.ultima_autor, "Conta removida");
    assert.equal(depois.ultima_minha, false);
    assert.equal(depois.nao_lidas, 1, "mensagem de conta apagada continua contando");
});
