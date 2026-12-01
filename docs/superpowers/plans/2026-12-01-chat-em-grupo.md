# Chat em grupo — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** Avisos, setores e grupos livres na intranet, sobre uma lista de membros única para todo chat, sem mudar o chat a dois.

**Arquitetura:** Uma migração nova põe `chat_membros` debaixo de todos os chats e reescreve RLS, funções e regras do Storage em cima dela. O Avisos é um grupo com "só admins enviam" ligado, histórico aberto e prazo de 6 meses para arquivos. No app, `app/lib/` ganha `grupos.ts`, `perfis.ts` e dois arquivos de regras puras (`prazos.ts`, `textos.ts`); a home e a conversa passam a tratar os quatro tipos de chat.

**Stack:** Next.js 16.4 (App Router, `cacheComponents`), React 19.3, Supabase (Postgres + RLS, Storage, Realtime, Edge Function em Deno), TypeScript 5, Node 26. Testes: `node:test` + PGlite (banco) e `node:test` direto em `.ts` (o Node 26 remove os tipos sozinho).

**Spec:** `docs/superpowers/specs/2026-12-01-chat-em-grupo-design.md`

## Restrições globais

- Branch de trabalho: `chat-em-grupo`, criada a partir de `chat-e-contatos`. Os PDFs do guia em `docs/` não entram nos commits.
- Toda mensagem de commit termina com a linha `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Banco: tudo numa migração nova, `supabase/migrations/20261201120000_grupos.sql`. Nenhuma migração antiga é editada. Cada tarefa de banco acrescenta uma seção ao arquivo; como ele ainda não foi aplicado em lugar nenhum, uma tarefa pode editar a seção de outra.
- Toda permissão mora no banco (decisão D1 do guia). A tela só esconde o que o banco já recusa.
- Funções: `security definer`, `set search_path = ''`, `(select auth.uid())`. Depois de cada `create`: `revoke execute … from public, anon` e `grant` só para quem usa (`authenticated` e/ou `service_role`). Funções internas: `revoke … from public, anon, authenticated`. `drop function` apaga os grants: refaça.
- Em plpgsql, variável local ou parâmetro nunca tem nome de coluna (`nome`, `tipo`, `admin`, `chat_id`…). Use `nome_limpo`, `e_admin`, `id_chat`.
- Funções que devolvem `table (…)` com colunas `tipo`/`nome` são `language sql` (em plpgsql os nomes colidem com as colunas).
- Valores da spec: bucket `chat-arquivos`, caminho `<chat_id>/<id da mensagem>`, 50 MB, só imagem/vídeo/áudio (não mudam). Prazo fora do Avisos: **30 horas**. Prazo no Avisos: **6 meses**. Os dois aparecem em `pode_baixar_arquivo()`, em `arquivos_vencidos()` e em `app/lib/prazos.ts`; mudar um exige mudar os três.
- Nomes mostrados vêm de `perfis`: `login`, senão `email`, senão `"Sem nome"` (`nomeDe` em `app/lib/contatos.ts`; `nome_de()` no banco faz igual).
- As telas falam com o banco só por `app/lib/`. Erro do banco é `raise exception 'codigo'`, e a frase fica em `app/lib/erros.ts`.
- `app/lib/supabase/database.types.ts` é escrito à mão e acompanha cada mudança do banco.
- Comentários em português, explicando o porquê, no mesmo tom dos arquivos atuais (o dono do projeto não domina TS). Siga a indentação de cada arquivo: 4 espaços em `app/lib` e nos componentes, 2 em `page.tsx`/`layout.tsx`.
- Fora do escopo (não construir): foto e descrição do grupo; menções; responder mensagem; tiques de leitura; apagar para todos; silenciar; link de convite; criar setor pelo app; trocar o responsável do Avisos pelo app; contagem de não lidas; atualizar o guia em PDF.
- Aplicar a migração no projeto Supabase de verdade é decisão do dono do projeto (Tarefa 11). Até lá, a verificação é por testes, `tsc` e `next build`.

## Foco da revisão

1. **Quem foi removido e volta ao grupo** vê e baixa só o que veio depois da nova entrada. Testes: "quem volta para o grupo…" (Tarefa 3) e "quem é removido perde o acesso aos arquivos, mesmo se voltar" (Tarefa 4).
2. **Avisos antes de o painel definir a responsável**: ninguém escreve, `info_grupo` traz `responsavel` nulo e a tela diz "Só o responsável envia avisos". Testes: "sem responsável definido…" (Tarefa 2) e "sem responsável, os dados do Avisos trazem responsável vazio" (Tarefa 3). Tela: item 2 do roteiro da Tarefa 11.
3. **O último destinatário confirma perto do fim das 30 horas e a remoção falha**: o arquivo sai como "baixado" (quem enviou vê "Todos baixaram"), não como expirado. Teste: "arquivo que todos baixaram continua 'baixado' mesmo depois de 30 horas" (Tarefa 4).
4. **Busca de pessoas** ignora maiúsculas e acentos ("joao" acha "João"). Teste: "busca ignora maiúsculas e acentos" (Tarefa 6).
5. **Membro removido com a conversa aberta tenta enviar**: a tela recarrega os dados do grupo e volta para a home, sem mostrar o texto cru de "row-level security". Roteiro da Tarefa 11, item 8.

## Mapa de arquivos

| Arquivo | Papel |
|---|---|
| `supabase/migrations/20261201120000_grupos.sql` | Criar. Seções 1 (membros), 2 (Avisos e mensagens de sistema), 3 (grupos e setores), 4 (arquivos). |
| `supabase/tests/ajuda.mjs` | Alterar: `depoisDeCadastrar`, `DIEGO`, `cadastrar()`. |
| `supabase/tests/supabase-simulado.sql` | Alterar: coluna `owner_id` em `storage.objects`. |
| `supabase/tests/migracao-grupos.test.mjs` | Criar: dados antigos atravessam a migração. |
| `supabase/tests/avisos.test.mjs` | Criar. |
| `supabase/tests/grupos.test.mjs` | Criar. |
| `supabase/tests/grupos-arquivos.test.mjs` | Criar. |
| `supabase/tests/chat.test.mjs`, `arquivos.test.mjs` | Alterar onde o Avisos ou a nova sequência de download mudam o resultado. |
| `supabase/functions/limpar-arquivos/index.ts` | Alterar: motivo de cada arquivo vencido. |
| `supabase/setup/grupos.sql` | Criar: comandos do painel (responsável do Avisos, setores). |
| `app/lib/prazos.ts` + `prazos.test.mjs` | Criar: prazos de 30 h e 6 meses (sem imports). |
| `app/lib/textos.ts` + `textos.test.mjs` | Criar: textos de tela e busca de pessoas (sem imports). |
| `app/lib/grupos.ts`, `app/lib/perfis.ts` | Criar. |
| `app/lib/chat.ts`, `erros.ts`, `supabase/database.types.ts` | Alterar. |
| `app/home/Conversas.tsx`, `page.tsx` | Alterar: grupos na lista, botão novo grupo. |
| `app/home/NovoGrupo.tsx`, `app/home/EscolherPessoas.tsx` | Criar (`EscolherPessoas` é usado pela home e pela conversa, por isso mora em `app/home/`). |
| `app/home/chat/[id]/…` | Alterar `page.tsx`, `Conversa.tsx`, `ListaDeMensagens.tsx`, `Balao.tsx`, `CaixaDeTexto.tsx`, `ArquivoDaMensagem.tsx`, `useMensagens.ts`, `chat.module.css`. Criar `CabecalhoDoGrupo.tsx`, `useGrupo.ts`, `useNomes.ts`, `Previa.tsx`, `ArquivoDoAvisos.tsx`, `DadosDoGrupo.tsx`. |

---

### Task 1: Todo chat tem membros

**Arquivos:**
- Criar: `supabase/migrations/20261201120000_grupos.sql` (seção 1)
- Criar: `supabase/tests/migracao-grupos.test.mjs`
- Alterar: `supabase/tests/ajuda.mjs`, `supabase/tests/chat.test.mjs`, `package.json`

**Interfaces:**
- Produz (banco):
  - `chats.tipo text` (`'direto' | 'grupo' | 'setor' | 'avisos'`), `chats.nome text`, `chats.so_admins_enviam boolean`. `user_a`/`user_b` podem ser nulos.
  - `chat_membros (chat_id, user_id, admin, entrou_em)` e `downloads (mensagem_id, user_id, baixado_em)`.
  - `mensagens.destinatarios int`, `mensagens.baixados int not null default 0`, `mensagens.tipo` aceita `'sistema'`.
  - `sou_membro(id_chat uuid) → boolean`, `leitura_desde(id_chat uuid) → timestamptz`, `posso_enviar(id_chat uuid) → boolean`.
  - `listar_conversas() → table (chat_id uuid, tipo text, nome text, outro_id uuid, email text, login text, e_contato boolean, ultima_em timestamptz)`.
  - `abrir_chat` e `info_chat` mantêm assinatura e resposta.
- Produz (testes): `criarBanco({ cadastrarAntesDe?, depoisDeCadastrar?: (banco) => Promise<void> })`, `DIEGO = "44444444-4444-4444-4444-444444444444"`, `cadastrar(banco, id, email, login)`.

- [ ] **Passo 1: Branch, PGlite e linha de base**

```bash
git switch -c chat-em-grupo
npm install -D @electric-sql/pglite
```

Em `package.json`, acrescente `"test": "node --test \"supabase/tests/*.test.mjs\""` em `scripts`. Rode `npm test`. Esperado: os 34 testes atuais passam. Se algum falhar já aqui, pare e relate antes de mudar qualquer coisa.

- [ ] **Passo 2: Ajudantes de teste em `ajuda.mjs`**

`criarBanco` ganha `depoisDeCadastrar`, chamado logo depois de `cadastrarUsuarios(banco)` nos dois caminhos (antes de uma migração ou no fim). Exporte `DIEGO` e `cadastrar(banco, id, email, login)`, que faz `insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, jsonb_build_object('login', $3::text))` como admin.

- [ ] **Passo 3: Escrever os testes que falham**

`supabase/tests/migracao-grupos.test.mjs`:

```js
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
```

Em `chat.test.mjs`, logo depois do teste "Bruno abre o chat com a Ana…":

```js
test("chat direto nasce com os dois como membros, nenhum admin", async () => {
    const membros = await banco.admin("select user_id, admin from public.chat_membros where chat_id = $1 order by user_id", [chat]);
    assert.deepEqual(membros, [{ user_id: ANA, admin: false }, { user_id: BRUNO, admin: false }]);
});
```

- [ ] **Passo 4: Rodar e ver falhar**

Run: `npm test`
Esperado: FAIL em `migracao-grupos.test.mjs` e no teste novo de `chat.test.mjs` (`relation "public.chat_membros" does not exist` ou coluna `tipo` inexistente). Os outros continuam passando.

- [ ] **Passo 5: Seção 1 da migração**

Cabeçalho do arquivo: um comentário explicando o que a migração faz (membros em todo chat, Avisos, grupos, setores, arquivos em grupo), no estilo das migrações anteriores.

Estrutura:

```sql
alter table public.chats
    add column tipo text not null default 'direto' check (tipo in ('direto', 'grupo', 'setor', 'avisos')),
    add column nome text,
    add column so_admins_enviam boolean not null default false,
    alter column user_a drop not null,
    alter column user_b drop not null,
    drop constraint chats_par_em_ordem,
    add constraint chats_par_ou_nome check (
        (tipo = 'direto' and user_a is not null and user_b is not null and user_a < user_b and nome is null)
        or (tipo <> 'direto' and user_a is null and user_b is null and length(trim(nome)) > 0 and char_length(nome) <= 60)
    );
create unique index chats_um_so_avisos on public.chats (tipo) where tipo = 'avisos';

create table public.chat_membros (
    chat_id uuid not null references public.chats (id) on delete cascade,
    user_id uuid not null references auth.users (id) on delete cascade,
    admin boolean not null default false,
    entrou_em timestamptz not null default now(),
    primary key (chat_id, user_id)
);
create index chat_membros_user_id_idx on public.chat_membros (user_id);

alter table public.mensagens
    drop constraint mensagens_tipo_check,
    add constraint mensagens_tipo_check check (tipo in ('texto', 'imagem', 'video', 'audio', 'sistema')),
    drop constraint mensagens_texto_preenchido,
    add constraint mensagens_texto_preenchido check (tipo not in ('texto', 'sistema') or length(trim(texto)) > 0),
    drop constraint mensagens_arquivo_com_nome,
    add constraint mensagens_arquivo_com_nome check (tipo in ('texto', 'sistema') or arquivo_nome is not null),
    add constraint mensagens_sistema_sem_arquivo check (tipo <> 'sistema' or arquivo_path is null),
    add column destinatarios int,
    add column baixados int not null default 0;

create table public.downloads (
    mensagem_id uuid not null references public.mensagens (id) on delete cascade,
    user_id uuid not null references auth.users (id) on delete cascade,
    baixado_em timestamptz not null default now(),
    primary key (mensagem_id, user_id)
);
```

As três funções que as regras usam (`language sql stable security definer`, `grant` para `authenticated`):
- `sou_membro(id_chat)`: existe linha em `chat_membros` com `chat_id = id_chat` e `user_id = (select auth.uid())`.
- `leitura_desde(id_chat)`: para membro de `'grupo'`/`'setor'`, o `entrou_em` dele. Para membro de `'direto'`/`'avisos'`, `'-infinity'::timestamptz` (o chat a dois não tem "entrar depois", e o Avisos mostra tudo). Para quem não é membro, `null`, e aí nenhuma comparação passa.
- `posso_enviar(id_chat)`: é membro e (`not so_admins_enviam` ou é admin).

Regras (RLS ligado em `chat_membros` e `downloads`; `grant select` neles para `authenticated`, e nada mais):

```sql
drop policy "membros veem o chat" on public.chats;
drop policy "membros veem as mensagens" on public.mensagens;
drop policy "membros mandam mensagens" on public.mensagens;

create policy "membros veem o chat" on public.chats
for select to authenticated using (public.sou_membro(id));

create policy "membros veem quem está no chat" on public.chat_membros
for select to authenticated using (public.sou_membro(chat_id));

create policy "membros veem as mensagens desde que entraram" on public.mensagens
for select to authenticated using (created_at >= public.leitura_desde(chat_id));

create policy "membros mandam mensagens onde podem escrever" on public.mensagens
for insert to authenticated
with check (
    autor_id = (select auth.uid())
    and tipo <> 'sistema'
    and baixado_em is null
    and baixados = 0
    and public.posso_enviar(chat_id)
);

create policy "cada um vê os próprios downloads" on public.downloads
for select to authenticated using (user_id = (select auth.uid()));
```

Dados que já existem (aqui todos os chats ainda são diretos):

```sql
insert into public.chat_membros (chat_id, user_id, entrou_em)
select id, user_a, created_at from public.chats
union all
select id, user_b, created_at from public.chats;

update public.mensagens
set destinatarios = 1,
    baixados = case when baixado_em is not null then 1 else 0 end
where tipo in ('imagem', 'video', 'audio');

insert into public.downloads (mensagem_id, user_id, baixado_em)
select m.id, case when c.user_a = m.autor_id then c.user_b else c.user_a end, m.baixado_em
from public.mensagens m join public.chats c on c.id = m.chat_id
where m.baixado_em is not null;
```

Funções do chat a dois:
- `abrir_chat` (`create or replace`, mesma assinatura): igual à atual e, depois de achar `id_chat`, insere os dois em `chat_membros` com `entrou_em = chats.created_at` e `on conflict do nothing`.
- `info_chat` (`create or replace`, mesmas colunas): a outra pessoa é o outro membro (`chat_membros`) de um chat `tipo = 'direto'` do qual eu sou membro.
- `listar_conversas` (`drop` e `create`, colunas novas, grants refeitos):

```sql
    select c.id, c.tipo, c.nome, p.id, p.email, p.login,
           p.id is not null and exists (
               select 1 from public.contatos ct
               where ct.user_id = eu.user_id and ct.contato_user_id = p.id
           ),
           coalesce(ultima.em, eu.entrou_em)
    from public.chat_membros eu
    join public.chats c on c.id = eu.chat_id
    left join public.chat_membros o on c.tipo = 'direto' and o.chat_id = c.id and o.user_id <> eu.user_id
    left join public.perfis p on p.id = o.user_id
    left join lateral (
        select max(m.created_at) as em from public.mensagens m
        where m.chat_id = c.id and (c.tipo not in ('grupo', 'setor') or m.created_at >= eu.entrou_em)
    ) ultima on true
    where eu.user_id = (select auth.uid())
      and (c.tipo <> 'direto' or ultima.em is not null)   -- só o chat a dois espera a primeira mensagem
    order by c.tipo = 'avisos' desc, coalesce(ultima.em, eu.entrou_em) desc;
```

- [ ] **Passo 6: Rodar e ver passar**

Run: `npm test`
Esperado: PASS em todos (34 antigos + 6 novos).

- [ ] **Passo 7: Commit**

```bash
git add package.json package-lock.json docs/superpowers supabase/migrations/20261201120000_grupos.sql supabase/tests/ajuda.mjs supabase/tests/chat.test.mjs supabase/tests/migracao-grupos.test.mjs
git commit -m "Banco: todo chat passa a ter lista de membros (base dos grupos)"
```

---

### Task 2: Avisos e mensagens de sistema

**Arquivos:**
- Alterar: `supabase/migrations/20261201120000_grupos.sql` (seção 2)
- Criar: `supabase/tests/avisos.test.mjs`
- Alterar: `supabase/tests/chat.test.mjs`, `supabase/tests/arquivos.test.mjs`

**Interfaces:**
- Consome: seção 1.
- Produz:
  - O chat Avisos (`tipo 'avisos'`, `nome 'Avisos'`, `so_admins_enviam true`).
  - O gatilho `avisos_entrar_no_cadastro`.
  - `definir_responsavel_do_avisos(responsavel uuid) → void`, só para o painel.
  - O gatilho `mensagens_antes_de_inserir`: preenche `destinatarios` e devolve o erro `so_admins_enviam`.

- [ ] **Passo 1: Escrever os testes que falham**

`supabase/tests/avisos.test.mjs`:

```js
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
    const [m] = await banco.como(ANA, `
        insert into public.mensagens (chat_id, tipo, arquivo_path, arquivo_nome)
        values ($1, 'imagem', $2, 'cartaz.jpg') returning destinatarios, baixados`, [avisos, `${avisos}/cartaz`]);
    assert.deepEqual(m, { destinatarios: null, baixados: 0 });
});
```

No fim de `arquivos.test.mjs`:

```js
test("arquivo no chat direto: 1 destinatário, e o app não escolhe a contagem", async () => {
    const id = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa9";
    const [m] = await banco.como(BRUNO, `
        insert into public.mensagens (id, chat_id, tipo, arquivo_path, arquivo_nome, destinatarios)
        values ($1, $2, 'imagem', $3, 'foto.jpg', 99) returning destinatarios, baixados`, [id, chat, `${chat}/${id}`]);
    assert.deepEqual(m, { destinatarios: 1, baixados: 0 });
    assert.match(await banco.erroComo(BRUNO, `
        insert into public.mensagens (chat_id, tipo, arquivo_path, arquivo_nome, baixados)
        values ($1, 'imagem', $2, 'foto.jpg', 1)`, [chat, `${chat}/x`]), /row-level security/);
});
```

Em `chat.test.mjs`, o Avisos passa a existir e a aparecer para todos. Restrinja ao chat a dois, sem mudar o que cada teste confere:
- "chat sem mensagem não aparece para a Ana", "depois da primeira mensagem…" e "conversa mais recente vem primeiro": `listar_conversas() where tipo = 'direto'`.
- "quando a Ana adiciona o Bruno…" e "apagar um usuário apaga os chats dele": `count(*) … from public.chats where tipo = 'direto'`.
- "Carla (fora do chat)…": `select id from public.chats where id = $1`, com `[chat]`.

- [ ] **Passo 2: Rodar e ver falhar**

Run: `npm test`
Esperado: FAIL em `avisos.test.mjs` (nenhum chat `'avisos'`) e no teste novo de `arquivos.test.mjs` (`destinatarios` volta 99).

- [ ] **Passo 3: Seção 2 da migração**

- Cria o Avisos: `insert into public.chats (tipo, nome, so_admins_enviam) values ('avisos', 'Avisos', true)`, e coloca todos os `auth.users` como membros (não admins).
- `entrar_no_avisos()` + gatilho `avisos_entrar_no_cadastro after insert on auth.users`. Insere `(id do Avisos, new.id)` com `on conflict do nothing`. Se o Avisos não existir, o `select` não acha nada e nada acontece. O insert fica dentro de `begin … exception when others then raise warning …; end`, porque o cadastro nunca pode travar (spec 7.1). Interna.
- `definir_responsavel_do_avisos(responsavel uuid) → void`:
  - `responsavel` nulo ou fora de `perfis`: `usuario_nao_encontrado`;
  - Avisos inexistente: `avisos_nao_existe`;
  - garante a pessoa como membro admin (`on conflict (chat_id, user_id) do update set admin = true`) e tira o admin de todos os outros membros do Avisos;
  - interna (só o painel chama).
- `antes_de_inserir_mensagem()` + gatilho `mensagens_antes_de_inserir before insert on public.mensagens`:
  - `tipo = 'sistema'`: devolve a linha sem tocar (só as funções do banco criam essas, e a RLS barra o app);
  - se o autor é membro, o chat tem `so_admins_enviam` e o autor não é admin: `raise exception 'so_admins_enviam'`. Quem não é membro não recebe erro aqui; a RLS recusa depois, e os testes antigos esperam a mensagem de RLS;
  - arquivo (`imagem`/`video`/`audio`) fora do Avisos: `destinatarios` = membros do chat menos o autor. Em qualquer outro caso, `destinatarios := null`. `baixados` não é tocado (a RLS exige 0);
  - interna.

- [ ] **Passo 4: Rodar e ver passar**

Run: `npm test`
Esperado: PASS em todos.

- [ ] **Passo 5: Commit**

```bash
git add supabase/migrations/20261201120000_grupos.sql supabase/tests/avisos.test.mjs supabase/tests/chat.test.mjs supabase/tests/arquivos.test.mjs
git commit -m "Banco: grupo de Avisos com entrada automática e só a responsável escrevendo"
```

---

### Task 3: Grupos livres e setores

**Arquivos:**
- Alterar: `supabase/migrations/20261201120000_grupos.sql` (seção 3)
- Criar: `supabase/tests/grupos.test.mjs`
- Alterar: `supabase/tests/avisos.test.mjs`

**Interfaces:**
- Consome: `sou_membro`, gatilho de mensagens, Avisos.
- Produz (todas para `authenticated`, salvo indicação):
  - `criar_grupo(nome_do_grupo text, membros uuid[]) → uuid`
  - `adicionar_membros(id_chat uuid, membros uuid[]) → void`
  - `remover_membro(id_chat uuid, usuario uuid) → void`
  - `sair_do_grupo(id_chat uuid) → void`
  - `definir_admin(id_chat uuid, usuario uuid, e_admin boolean) → void`
  - `renomear_grupo(id_chat uuid, novo_nome text) → void`
  - `definir_so_admins_enviam(id_chat uuid, ligado boolean) → void`
  - `info_grupo(id_chat uuid) → table (tipo text, nome text, sou_admin boolean, so_admins_enviam boolean, membros int, responsavel text)`
  - `listar_membros(id_chat uuid) → table (user_id uuid, login text, email text, admin boolean, entrou_em timestamptz)`
  - `criar_setor(nome_do_setor text, supervisor uuid) → uuid`, só para o painel.
  - Internas: `nome_de(usuario uuid) → text`, `registrar_no_grupo(id_chat uuid, autor uuid, texto text) → void`, `exigir_membro_de_grupo(id_chat uuid) → public.chat_membros`, `exigir_admin_de_grupo(id_chat uuid) → public.chat_membros`.
  - Códigos de erro novos: `nao_e_membro`, `nao_e_admin`, `ultimo_admin`, `operacao_no_avisos`, `nome_vazio`, `grupo_sem_membros` (da spec). Também `nao_e_grupo`, `nome_longo` e `remover_voce`, acrescentados aqui para casos que a spec deixa implícitos: chamar função de grupo num chat a dois, passar de 60 caracteres, remover a si mesmo.

- [ ] **Passo 1: Escrever os testes que falham**

`supabase/tests/grupos.test.mjs`:

```js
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
```

No fim de `avisos.test.mjs`:

```js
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
```

- [ ] **Passo 2: Rodar e ver falhar**

Run: `npm test`
Esperado: FAIL em `grupos.test.mjs` e nos três testes novos de `avisos.test.mjs` (`function public.criar_grupo(…) does not exist` e semelhantes).

- [ ] **Passo 3: Seção 3 da migração**

Internas:
- `nome_de(usuario)`: `coalesce(nullif(login, ''), nullif(email, ''), 'Sem nome')` de `perfis`. Sem perfil: `'Sem nome'`.
- `registrar_no_grupo(id_chat, autor, texto)`: insere a mensagem `tipo 'sistema'` com esse autor e texto.
- `exigir_membro_de_grupo(id_chat)`, checando nesta ordem:
  1. `auth.uid()` nulo: `nao_logado`;
  2. trava a linha do chat (`select … from public.chats where id = id_chat for update`), para que duas saídas ao mesmo tempo não deixem o grupo sem admin;
  3. não sou membro, ou o chat não existe: `nao_e_membro`;
  4. o chat é o Avisos: `operacao_no_avisos`;
  5. o chat é direto: `nao_e_grupo`.

  Devolve a minha linha de `chat_membros`.
- `exigir_admin_de_grupo(id_chat)`: chama a de cima e, se a linha não for admin, `nao_e_admin`.

Funções do app. Nos textos, `%s` é `nome_de(...)` e o autor da mensagem de sistema é quem fez a ação:

| Função | Regras | Mensagem de sistema |
|---|---|---|
| `criar_grupo` | `nao_logado`. O nome vai sem espaços nas pontas: vazio ou nulo dá `nome_vazio`; mais de 60 caracteres dá `nome_longo`. Os outros são os ids distintos de `membros` que existem em `perfis`, menos eu; nenhum dá `grupo_sem_membros`. Cria o chat `'grupo'`, me põe como admin e os outros como membros. | `%s criou o grupo "<nome>"` |
| `adicionar_membros` | `exigir_admin_de_grupo`. Insere quem está em `perfis` e ainda não é membro (`on conflict do nothing`). Se ninguém entrou, não registra nada. | `%s adicionou <nomes>`, com os nomes de quem entrou separados por `, ` e em ordem alfabética |
| `remover_membro` | `exigir_admin_de_grupo`. Remover a si mesmo dá `remover_voce`. Se a pessoa não é membro, não faz nada (sem erro, sem mensagem). Senão, apaga a linha. | `%s removeu %s` |
| `sair_do_grupo` | `exigir_membro_de_grupo`. Apaga a minha linha. Se não sobrou ninguém, apaga o chat (mensagens e downloads vão junto) e termina. Senão, registra a saída e, se não sobrou admin, promove o membro de menor `entrou_em` (empate: menor `user_id`). | `%s saiu` e, se houver promoção, `%s agora é admin`, com o promovido como autor |
| `definir_admin` | `exigir_admin_de_grupo`. Se a pessoa não é membro ou já está como pedido, não faz nada. Tirar o admin do único admin dá `ultimo_admin`. | `%s tornou %s admin`; `%s tirou o admin de %s`; `%s deixou de ser admin` quando a pessoa tira o próprio admin |
| `renomear_grupo` | `exigir_admin_de_grupo`, mesmas regras de nome de `criar_grupo`. Nome igual ao atual: não faz nada. | `%s mudou o nome do grupo para "<novo>"` |
| `definir_so_admins_enviam` | `exigir_admin_de_grupo`. Valor igual ao atual: não faz nada. | `%s ligou "só admins enviam"` / `%s desligou "só admins enviam"` |

Leitura (`language sql stable`):
- `info_grupo(id_chat)`: uma linha só se eu sou membro e o chat não é direto. `sou_admin` é o meu `admin`; `membros` é `count(*)::int` do chat; `responsavel` é, só no Avisos, o `nome_de` do admin (o primeiro por `entrou_em`), e nulo nos outros.
- `listar_membros(id_chat)`: membros do chat com `login`/`email` de `perfis` (`left join`), só se `sou_membro(id_chat)`, ordenados por `admin desc, entrou_em, user_id`.

Painel (interna):
- `criar_setor(nome_do_setor, supervisor)`: mesmas regras de nome. `supervisor` nulo ou fora de `perfis` dá `usuario_nao_encontrado`. Cria o chat `'setor'` com o supervisor como admin e registra `Setor "<nome>" criado com %s como admin`, com o supervisor como autor. Devolve o id.

- [ ] **Passo 4: Rodar e ver passar**

Run: `npm test`
Esperado: PASS em todos.

- [ ] **Passo 5: Commit**

```bash
git add supabase/migrations/20261201120000_grupos.sql supabase/tests/grupos.test.mjs supabase/tests/avisos.test.mjs
git commit -m "Banco: grupos livres e setores, com admins, saída e mensagens de sistema"
```

---

### Task 4: Arquivos em grupo e no Avisos

**Arquivos:**
- Alterar: `supabase/migrations/20261201120000_grupos.sql` (seção 4, e duas linhas na seção 3)
- Alterar: `supabase/tests/supabase-simulado.sql`, `supabase/tests/arquivos.test.mjs`, `supabase/tests/avisos.test.mjs`
- Criar: `supabase/tests/grupos-arquivos.test.mjs`

**Interfaces:**
- Consome: `leitura_desde`, `posso_enviar`, `sou_membro`, `remover_membro`, `sair_do_grupo`.
- Produz:
  - `confirmar_download(id_mensagem uuid) → boolean`: diz se todos os destinatários já baixaram. Muda de `void` para `boolean`.
  - `marcar_arquivos_baixados(ids uuid[]) → void`, para `authenticated` e `service_role`.
  - `arquivos_vencidos() → table (mensagem_id uuid, caminho text, motivo text)`, com `motivo` em `'vencido' | 'baixado' | 'solto'`. Só `service_role`.
  - Usadas pelas regras do Storage (`authenticated`): `pode_enviar_arquivo(caminho text)`, `pode_baixar_arquivo(caminho text, dono text)`, `pode_apagar_arquivo(caminho text, dono text)`, `arquivo_solto_de(caminho text, dono text)`.
  - Interna: `ajustar_destinatarios(id_chat uuid, usuario uuid, desde timestamptz)`.
  - Nova sequência do último download: `confirmar_download` → se `true`, remover do Storage → `marcar_arquivos_baixados([id])`.

- [ ] **Passo 1: Escrever os testes que falham**

Em `supabase-simulado.sql`, `storage.objects` ganha `owner_id text default (auth.uid())::text`, a coluna que o Supabase preenche com quem subiu o arquivo.

`supabase/tests/grupos-arquivos.test.mjs`:

```js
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
```

No fim de `avisos.test.mjs`:

```js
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
```

Em `arquivos.test.mjs`, troque "Ana baixa: apaga do Storage, confirma…" pela nova sequência:

```js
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
```

E em "limpeza: lista os vencidos e os arquivos soltos…", acrescente:

```js
    assert.equal(vencidos.find((v) => v.caminho.endsWith("aaa3")).motivo, "vencido");
    assert.equal(vencidos.find((v) => v.caminho.endsWith("solto")).motivo, "solto");
```

- [ ] **Passo 2: Rodar e ver falhar**

Run: `npm test`
Esperado: FAIL em `grupos-arquivos.test.mjs`, nos três testes novos de `avisos.test.mjs` e nos dois alterados de `arquivos.test.mjs` (`confirmar_download` ainda devolve `void`, membro de grupo não sobe arquivo, `motivo` não existe).

- [ ] **Passo 3: Seção 4 da migração**

`confirmar_download` (`drop function public.confirmar_download(uuid)` e `create … returns boolean`, grants refeitos), checando nesta ordem:
1. `nao_logado`;
2. a mensagem precisa ser visível para mim (`created_at >= leitura_desde(chat_id)`), senão `mensagem_nao_encontrada`. Ver a mensagem já prova que eu era membro quando ela foi enviada;
3. eu sou o autor: `voce_enviou`;
4. `tipo` é `texto`/`sistema`: `sem_arquivo`;
5. o chat é o Avisos: `operacao_no_avisos`.

Depois disso, `insert into downloads … on conflict do nothing`. Se inseriu, `baixados = baixados + 1`. Devolve `coalesce(baixados >= destinatarios, false)`. Não mexe mais em `arquivo_path`/`baixado_em`.

`marcar_arquivos_baixados(ids)` (`language sql`):

```sql
    update public.mensagens m
    set arquivo_path = null, baixado_em = now()
    where m.id = any(ids)
      and m.arquivo_path is not null
      and m.destinatarios is not null and m.baixados >= m.destinatarios
      and ((select auth.uid()) is null or public.sou_membro(m.chat_id))   -- nulo = Edge Function (service_role)
      and not exists (select 1 from storage.objects o where o.bucket_id = 'chat-arquivos' and o.name = m.arquivo_path);
```

`ajustar_destinatarios(id_chat, usuario, desde)`: `destinatarios - 1` nas mensagens do chat com `arquivo_path` não nulo, `destinatarios` não nulo, `autor_id <> usuario`, `created_at >= desde` e sem download dessa pessoa em `downloads`. Na seção 3, `remover_membro` e `sair_do_grupo` chamam essa função com o `entrou_em` da pessoa, logo antes de apagar a linha dela.

Storage:

```sql
create function public.arquivo_solto_de(caminho text, dono text) returns boolean …
    -- arquivo que a própria pessoa subiu e que nenhuma mensagem usa (envio que falhou no meio)
    select dono = (select auth.uid())::text
       and not exists (select 1 from public.mensagens m where m.arquivo_path = caminho);

create function public.pode_enviar_arquivo(caminho text) returns boolean …
    select coalesce((select public.posso_enviar(c.id) from public.chats c where c.id::text = split_part(caminho, '/', 1)), false);

create function public.pode_baixar_arquivo(caminho text, dono text) returns boolean …
    select exists (
        select 1 from public.mensagens m join public.chats c on c.id = m.chat_id
        where m.arquivo_path = caminho
          and m.created_at >= public.leitura_desde(m.chat_id)
          -- os prazos andam junto com arquivos_vencidos() e app/lib/prazos.ts
          and m.created_at > now() - case when c.tipo = 'avisos' then interval '6 months' else interval '30 hours' end
    ) or public.arquivo_solto_de(caminho, dono);

create function public.pode_apagar_arquivo(caminho text, dono text) returns boolean …
    select exists (
        select 1 from public.mensagens m join public.chats c on c.id = m.chat_id
        where m.arquivo_path = caminho and c.tipo <> 'avisos'
          and m.destinatarios is not null and m.baixados >= m.destinatarios
          and public.sou_membro(m.chat_id)
    ) or public.arquivo_solto_de(caminho, dono);

drop policy "membros enviam arquivos no chat" on storage.objects;
drop policy "membros baixam arquivos do chat em até 30 horas" on storage.objects;
drop policy "membros apagam arquivos do chat" on storage.objects;

create policy "membros enviam arquivos onde podem escrever" on storage.objects
for insert to authenticated with check (bucket_id = 'chat-arquivos' and public.pode_enviar_arquivo(name));

create policy "membros baixam arquivos dentro do prazo" on storage.objects
for select to authenticated using (bucket_id = 'chat-arquivos' and public.pode_baixar_arquivo(name, owner_id));

create policy "arquivos saem do servidor só pelas regras" on storage.objects
for delete to authenticated using (bucket_id = 'chat-arquivos' and public.pode_apagar_arquivo(name, owner_id));
```

`arquivo_solto_de` também aparece na regra de download, por uma decisão minha: no Supabase, remover um arquivo exige permissão de ler e de apagar. Sem isso, o "desfazer" que a spec permite nunca funcionaria. Deixe essa explicação num comentário na migração.

`arquivos_vencidos` (`drop` e `create`, só `service_role`):

```sql
    (
        -- fora do Avisos: todos os destinatários baixaram (ou quem faltava saiu), mas o arquivo ficou.
        -- Vem antes do prazo: passou de 30 horas com a conta completa continua sendo "baixado".
        select m.id, m.arquivo_path, 'baixado'
        from public.mensagens m join public.chats c on c.id = m.chat_id
        where m.arquivo_path is not null and c.tipo <> 'avisos'
          and m.destinatarios is not null and m.baixados >= m.destinatarios

        union all

        -- prazo vencido: 30 horas fora do Avisos, 6 meses no Avisos
        -- (anda junto com pode_baixar_arquivo() e app/lib/prazos.ts)
        select m.id, m.arquivo_path, 'vencido'
        from public.mensagens m join public.chats c on c.id = m.chat_id
        where m.arquivo_path is not null
          and not (c.tipo <> 'avisos' and m.destinatarios is not null and m.baixados >= m.destinatarios)
          and m.created_at < now() - case when c.tipo = 'avisos' then interval '6 months' else interval '30 hours' end

        union all

        -- arquivos soltos: subiram, mas a mensagem não foi criada (igual a antes)
        select null, o.name, 'solto'
        from storage.objects o
        where o.bucket_id = 'chat-arquivos'
          and o.created_at < now() - interval '30 hours'
          and not exists (select 1 from public.mensagens m where m.arquivo_path = o.name)
    )
    limit 500;
```

- [ ] **Passo 4: Rodar e ver passar**

Run: `npm test`
Esperado: PASS em todos.

- [ ] **Passo 5: Commit**

```bash
git add supabase/migrations/20261201120000_grupos.sql supabase/tests/supabase-simulado.sql supabase/tests/arquivos.test.mjs supabase/tests/avisos.test.mjs supabase/tests/grupos-arquivos.test.mjs
git commit -m "Banco: arquivos saem quando todos baixam (30 h) e ficam 6 meses no Avisos"
```

---

### Task 5: Limpeza automática e comandos do painel

**Arquivos:**
- Alterar: `supabase/functions/limpar-arquivos/index.ts`
- Criar: `supabase/setup/grupos.sql`

**Interfaces:**
- Consome: `arquivos_vencidos()` com `motivo`, `marcar_arquivos_expirados(ids)`, `marcar_arquivos_baixados(ids)`, `definir_responsavel_do_avisos`, `criar_setor`.

- [ ] **Passo 1: Edge Function**

- `type ArquivoVencido = { mensagem_id: string | null; caminho: string; motivo: "vencido" | "baixado" | "solto" }`.
- Depois de remover todos os caminhos do Storage, chama `marcar_arquivos_expirados` com os ids de motivo `"vencido"` e `marcar_arquivos_baixados` com os de motivo `"baixado"`, cada uma só se a lista não estiver vazia.
- Responde `{ apagados, expirados, baixados }` (quantidades).
- Atualiza o comentário do topo: 30 horas fora do Avisos, 6 meses no Avisos, e arquivos que todos baixaram mas ficaram no servidor.

- [ ] **Passo 2: Conferir os tipos**

Run: `deno check supabase/functions/limpar-arquivos/index.ts`
Esperado: sem erros. Precisa de internet para baixar `jsr:@supabase/supabase-js`; se estiver sem rede, registre isso e confira à mão.

- [ ] **Passo 3: `supabase/setup/grupos.sql`**

Texto exato:

```sql
-- Grupos: comandos do painel do Supabase. Rode no SQL Editor (lá você é administrador).
-- Não fica em migrations porque depende de quem é quem na empresa.
-- As funções usadas aqui não podem ser chamadas pelo app, só pelo painel.

-- 1) Responsável pelo Avisos: a única pessoa que escreve lá.
--    Rodar de novo com outro email troca a responsável.
select public.definir_responsavel_do_avisos(
    (select id from public.perfis where lower(email) = lower('responsavel@motomar.com.br'))
);

-- 2) Criar um setor, com o supervisor como admin. Repita para cada setor.
--    Depois disso o supervisor adiciona as pessoas pelo app.
select public.criar_setor(
    'Financeiro',
    (select id from public.perfis where lower(email) = lower('supervisor@motomar.com.br'))
);

-- Para conferir:
--   select p.email from public.chat_membros m
--   join public.chats c on c.id = m.chat_id join public.perfis p on p.id = m.user_id
--   where c.tipo = 'avisos' and m.admin;                                    -- a responsável
--
--   select c.nome, count(*) as membros from public.chats c
--   join public.chat_membros m on m.chat_id = c.id
--   where c.tipo = 'setor' group by c.id, c.nome;                           -- os setores
```

- [ ] **Passo 4: Commit**

```bash
git add supabase/functions/limpar-arquivos/index.ts supabase/setup/grupos.sql
git commit -m "Limpeza automática entende arquivos baixados por todos; comandos do painel para Avisos e setores"
```

---

### Task 6: `app/lib` para grupos

**Arquivos:**
- Criar: `app/lib/prazos.ts`, `app/lib/prazos.test.mjs`, `app/lib/textos.ts`, `app/lib/textos.test.mjs`, `app/lib/grupos.ts`, `app/lib/perfis.ts`
- Alterar: `app/lib/chat.ts`, `app/lib/erros.ts`, `app/lib/supabase/database.types.ts`, `package.json`

**Interfaces:**
- Consome: as funções do banco das Tarefas 1–4, com os nomes de argumento exatos (`id_chat`, `nome_do_grupo`, `membros`, `usuario`, `e_admin`, `novo_nome`, `ligado`, `id_mensagem`, `ids`).
- Produz:
  - `prazos.ts` (sem imports):
    - `HORAS_PARA_BAIXAR = 30` e `MESES_NO_AVISOS = 6`;
    - `somarMeses(data: Date, meses: number): Date`;
    - `prazoDoArquivo(criadoEm: string, noAvisos: boolean): number` (milissegundos);
    - `horasAte(prazo: number, agora: number): number`.
  - `textos.ts` (sem imports):
    - `resumoDosMembros(nomes: string[]): string`;
    - `andamentoDoEnvio(baixados: number, destinatarios: number, horas: number): string`;
    - `combinaComBusca(pessoa: { login: string | null; email: string | null }, termo: string): boolean`.
  - `chat.ts`:
    - `TipoChat = "direto" | "grupo" | "setor" | "avisos"` e `ModoDaConversa = "direto" | "grupo" | "avisos"`, com `modoDe(tipo: TipoChat): ModoDaConversa` (setor e grupo dão `"grupo"`);
    - `TipoMensagem` ganha `"sistema"`, e `TipoArquivo = "imagem" | "video" | "audio"`;
    - `Mensagem` ganha `meu_download_em?: string | null`;
    - `ItemConversa` com `tipo: TipoChat`;
    - `estaVencido(mensagem, noAvisos = false, agora = Date.now())` e `estadoDoArquivo(mensagem, noAvisos = false, agora = Date.now())`;
    - `concluirDownload(mensagem): Promise<Resultado<{ todosBaixaram: boolean }>>`;
    - `linkDoArquivo(mensagem): Promise<Resultado<string>>`;
    - `disponivelAte(mensagem): string` ("dd/mm/aaaa").
  - `grupos.ts`:
    - `InfoGrupo` (linha de `info_grupo`, com `tipo: Exclude<TipoChat, "direto">`) e `Membro` (linha de `listar_membros`);
    - `DadosDaConversa = { tipo: "direto"; outro: Outro } | { tipo: "grupo"; grupo: InfoGrupo }`;
    - `buscarInfoGrupo(chatId): Promise<Resultado<InfoGrupo | null>>` e `listarMembros(chatId): Promise<Resultado<Membro[]>>`;
    - `criarGrupo(nome, membros: string[]): Promise<Resultado<string>>`;
    - `adicionarMembros(chatId, membros: string[])`, `removerMembro(chatId, usuario)`, `sairDoGrupo(chatId)`, `definirAdmin(chatId, usuario, eAdmin: boolean)`, `renomearGrupo(chatId, nome)` e `definirSoAdminsEnviam(chatId, ligado: boolean)`, todas `Promise<Resultado<null>>`;
    - `possoEnviar(grupo: InfoGrupo): boolean`.
  - `perfis.ts`:
    - `Perfil = Pick<Tables<"perfis">, "id" | "login" | "email">`;
    - `listarPerfis(): Promise<Resultado<Perfil[]>>` (todos, por `login`);
    - `buscarNomes(ids: string[]): Promise<Resultado<Record<string, string>>>` (id para `nomeDe`).

- [ ] **Passo 1: Escrever os testes que falham**

`app/lib/prazos.test.mjs`:

```js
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
```

`app/lib/textos.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { andamentoDoEnvio, combinaComBusca, resumoDosMembros } from "./textos.ts";

test("resumo dos membros no topo do grupo", () => {
    assert.equal(resumoDosMembros([]), "Só você");
    assert.equal(resumoDosMembros(["Ana"]), "Ana");
    assert.equal(resumoDosMembros(["Ana", "Bruno"]), "Ana e Bruno");
    assert.equal(resumoDosMembros(["Ana", "Bruno", "Carla"]), "Ana, Bruno e Carla");
    assert.equal(resumoDosMembros(["Ana", "Bruno", "Carla", "Diego", "Eva", "Fábio"]), "Ana, Bruno e mais 4");
});

test("andamento do arquivo para quem enviou", () => {
    assert.equal(andamentoDoEnvio(2, 6, 28), "2 de 6 baixaram · 28 h restantes");
    assert.equal(andamentoDoEnvio(1, 6, 1), "1 de 6 baixou · 1 h restante");
    assert.equal(andamentoDoEnvio(0, 3, 30), "0 de 3 baixaram · 30 h restantes");
});

test("busca ignora maiúsculas e acentos", () => {
    assert.equal(combinaComBusca({ login: "João", email: null }, "joao"), true);
    assert.equal(combinaComBusca({ login: null, email: "ana@motomar.com.br" }, "ANA"), true);
    assert.equal(combinaComBusca({ login: "bruno", email: "bruno@motomar.com.br" }, "carla"), false);
    assert.equal(combinaComBusca({ login: "bruno", email: null }, "   "), true, "busca vazia mostra todos");
});
```

Em `package.json`, o script vira `"test": "node --test \"supabase/tests/*.test.mjs\" \"app/lib/*.test.mjs\""`. Os testes de `app/lib` são `.mjs` de propósito: o `tsc` do projeto não os lê, então importar `./prazos.ts` com extensão não exige mudar o `tsconfig.json`.

- [ ] **Passo 2: Rodar e ver falhar**

Run: `npm test`
Esperado: FAIL nos dois arquivos novos com `Cannot find module …/prazos.ts` e `…/textos.ts`.

- [ ] **Passo 3: `prazos.ts` e `textos.ts`**

Sem nenhum import, nem de tipo, para o Node rodar os testes sem bundler.

`somarMeses` trabalha em UTC, como o Supabase. É o único trecho que a assinatura não determina:

```ts
export function somarMeses(data: Date, meses: number): Date {
    const resultado = new Date(data);
    const dia = resultado.getUTCDate();
    resultado.setUTCDate(1);
    resultado.setUTCMonth(resultado.getUTCMonth() + meses);
    const ultimoDia = new Date(Date.UTC(resultado.getUTCFullYear(), resultado.getUTCMonth() + 1, 0)).getUTCDate();
    resultado.setUTCDate(Math.min(dia, ultimoDia));
    return resultado;
}
```

`prazoDoArquivo` soma `HORAS_PARA_BAIXAR` horas, ou `MESES_NO_AVISOS` meses com `somarMeses`. `horasAte` arredonda para cima e devolve no mínimo 0. Comentário em `MESES_NO_AVISOS` e `HORAS_PARA_BAIXAR`: "anda junto com pode_baixar_arquivo() e arquivos_vencidos() no banco".

`textos.ts`:
- `resumoDosMembros`: até 3 nomes, todos; mais de 3, os dois primeiros e "e mais N".
- `andamentoDoEnvio`: "baixou" quando `baixados === 1`, senão "baixaram"; "restante" quando `horas === 1`, senão "restantes".
- `combinaComBusca`: compara `login` e `email` com o termo, sem espaços nas pontas, em minúsculas e sem acentos (`normalize("NFD").replace(/\p{Diacritic}/gu, "")`).

- [ ] **Passo 4: Rodar e ver passar**

Run: `npm test`
Esperado: PASS em todos.

- [ ] **Passo 5: `database.types.ts`**

Tabelas:
- `chats` ganha `tipo: string`, `nome: string | null` e `so_admins_enviam: boolean`; `user_a`/`user_b` viram `string | null`.
- `mensagens` ganha `destinatarios: number | null` e `baixados: number` (opcionais no Insert/Update).
- Nova `chat_membros` (`chat_id`, `user_id`, `admin`, `entrou_em`).
- Nova `downloads` (`mensagem_id`, `user_id`, `baixado_em`), com `Relationships: [{ foreignKeyName: "downloads_mensagem_id_fkey"; columns: ["mensagem_id"]; isOneToOne: false; referencedRelation: "mensagens"; referencedColumns: ["id"] }]`. É o que deixa `select("*, downloads(baixado_em)")` tipado.

Funções:
- `confirmar_download.Returns: boolean`.
- `listar_conversas.Returns` com as colunas da Tarefa 1 (`outro_id`, `email` e `login` podem ser nulos).
- `arquivos_vencidos.Returns` com `motivo: string`.
- Novas, com os `Args` da Tarefa 6: `info_grupo`, `listar_membros`, `criar_grupo`, `adicionar_membros`, `remover_membro`, `sair_do_grupo`, `definir_admin`, `renomear_grupo`, `definir_so_admins_enviam` e `marcar_arquivos_baixados`. As que devolvem `void` usam `Returns: undefined`, como as atuais.

- [ ] **Passo 6: `erros.ts`**

Frases exatas:

```ts
    nao_e_membro: "Você não faz parte deste grupo.",
    nao_e_admin: "Só admins do grupo podem fazer isso.",
    so_admins_enviam: "Só admins podem enviar mensagens neste grupo.",
    ultimo_admin: "O grupo precisa de pelo menos um admin.",
    operacao_no_avisos: "O grupo de Avisos não pode ser alterado pelo app.",
    nome_vazio: "Dê um nome ao grupo.",
    nome_longo: "O nome do grupo pode ter até 60 caracteres.",
    grupo_sem_membros: "Escolha pelo menos uma pessoa para o grupo.",
    nao_e_grupo: "Essa conversa não é um grupo.",
    remover_voce: "Para sair do grupo, use \"sair do grupo\".",
```

- [ ] **Passo 7: `chat.ts`, `grupos.ts`, `perfis.ts`**

`chat.ts`:
- Os prazos vêm de `./prazos`. `horasRestantes` continua com 30 horas.
- `rotuloDoTipo` ganha `sistema: "Mensagem do grupo"`.
- `buscarMensagens` faz `select("*, downloads(baixado_em)")` e converte para `Mensagem` com `meu_download_em = downloads[0]?.baixado_em ?? null`. A RLS de `downloads` só devolve a minha linha. A mensagem que chega pelo tempo real não tem esse campo, e o `juntar` do `useMensagens` mantém o valor que já estava.
- `concluirDownload`, comentário do topo do arquivo atualizado:
  1. chama `confirmar_download`; se der erro, devolve `falha`;
  2. se a resposta for `true`, remove do Storage e chama `marcar_arquivos_baixados({ ids: [id] })`;
  3. devolve `sucesso({ todosBaixaram })`, mesmo que o passo 2 falhe, porque a limpeza de hora em hora termina o serviço.
- `linkDoArquivo` usa `storage.from(BUCKET).createSignedUrl(path, 3600)`: um link de 1 hora, para o Avisos mostrar o arquivo sem baixar.
- `disponivelAte` usa `prazoDoArquivo(created_at, true)` e formata `dd/mm/aaaa` em `pt-BR`.

`grupos.ts` e `perfis.ts`: uma função por chamada, no mesmo padrão de `contatos.ts` (`rpc` e `error ? falha(error) : sucesso(...)`). `buscarInfoGrupo` devolve `data[0] ?? null`.

- [ ] **Passo 8: Conferir os tipos**

Run: `npx tsc --noEmit`
Esperado: sem erros. As telas ainda compilam: as mudanças de assinatura têm padrões compatíveis, e `ItemConversa.outro_id` só é comparado.

- [ ] **Passo 9: Commit**

```bash
git add package.json app/lib
git commit -m "app/lib: grupos, perfis, prazos de 30 h e 6 meses, nova sequência de download"
```

---

### Task 7: Home com grupos e "novo grupo"

**Arquivos:**
- Criar: `app/home/EscolherPessoas.tsx`, `app/home/NovoGrupo.tsx`
- Alterar: `app/home/Conversas.tsx`, `app/home/page.tsx`, `app/home/home.module.css`

**Interfaces:**
- Consome: `listarConversas`, `ItemConversa`, `TipoChat`, `criarGrupo`, `listarPerfis`, `Perfil`, `combinaComBusca` e `nomeDe`.
- Produz:
  - `EscolherPessoas({ excluir: string[]; selecionados: string[]; aoMudar: (ids: string[]) => void })`;
  - `NovoGrupo({ meuId: string })`;
  - `Conversas({ meuId: string })`.

- [ ] **Passo 1: `EscolherPessoas.tsx`**

Carrega `listarPerfis()` uma vez ao montar. Tem um campo "buscar por nome ou email" e mostra só quem passa em `combinaComBusca` e não está em `excluir`. Cada pessoa é um checkbox com `nomeDe` e email, e o contador mostra "N selecionadas". Também cobre carregando, erro e "ninguém encontrado".

- [ ] **Passo 2: `NovoGrupo.tsx`**

O botão "novo grupo" (classe `botaoSecundario`) abre um painel com:
- "nome do grupo" (`maxLength={60}`);
- `<EscolherPessoas excluir={[meuId]} …/>`;
- "criar grupo", desligado sem nome, sem ninguém escolhido ou enquanto cria.

Ao criar, chama `criarGrupo`. Se der erro, mostra a frase com `role="alert"`; se der certo, `router.push(`/home/chat/${id}`)`.

- [ ] **Passo 3: `Conversas.tsx` e `page.tsx`**

`page.tsx` passa `meuId` para `<Conversas meuId={meuId} />`. `Conversas` mostra `<NovoGrupo meuId={meuId} />` logo abaixo do título "conversas". Cada item:
- **Direto:** igual a hoje.
- **Grupo, setor e Avisos:**
  - avatar com a inicial do `nome`, o `nome` e a indicação "grupo", "setor" ou "avisos da empresa";
  - sem o botão de adicionar aos contatos;
  - o Avisos ganha a classe `fixo`, uma marca visual de fixado. O banco já o devolve primeiro.

A `key` continua `chat_id`, e `adicionando` continua comparando `outro_id`.

- [ ] **Passo 4: Conferir**

Run: `npx tsc --noEmit` e depois `npm run build`
Esperado: os dois sem erros.

- [ ] **Passo 5: Commit**

```bash
git add app/home
git commit -m "Home: grupos e Avisos na lista de conversas, criar grupo"
```

---

### Task 8: A conversa em grupo

**Arquivos:**
- Criar: `app/home/chat/[id]/CabecalhoDoGrupo.tsx`, `useGrupo.ts`, `useNomes.ts`
- Alterar: `app/home/chat/[id]/page.tsx`, `Conversa.tsx`, `ListaDeMensagens.tsx`, `Balao.tsx`, `CaixaDeTexto.tsx`, `useMensagens.ts`, `chat.module.css`

**Interfaces:**
- Consome: `DadosDaConversa`, `InfoGrupo`, `Membro`, `buscarInfoGrupo`, `listarMembros`, `possoEnviar`, `buscarNomes`, `modoDe`, `ModoDaConversa`, `resumoDosMembros` e `nomeDe`.
- Produz:
  - `Conversa({ chatId: string; meuId: string; dados: DadosDaConversa })`, com o estado `dadosAbertos: boolean` (usado na Tarefa 10);
  - `useGrupo(chatId: string, inicial: InfoGrupo | null): { grupo: InfoGrupo | null; membros: Membro[]; saiu: boolean; recarregar: () => Promise<void> }`;
  - `useNomes(ids: string[]): Record<string, string>`;
  - `useMensagens(chatId: string, aoChegarSistema?: () => void)`, com o mesmo retorno de hoje;
  - `CabecalhoDoGrupo({ grupo: InfoGrupo; resumo: string; aoAbrirDados: () => void })`;
  - `ListaDeMensagens`: no lugar de `nomeDoOutro`, recebe `titulo: string`, `modo: ModoDaConversa`, `nomes: Record<string, string>` e `nomeDoDestinatario: string | null`;
  - `Balao`: no lugar de `nomeDoOutro`, recebe `modo: ModoDaConversa`, `nomeDoAutor: string` e `nomeDoDestinatario: string | null`;
  - `CaixaDeTexto`: `nomeDoOutro` vira `destino: string`.

- [ ] **Passo 1: `page.tsx`**

Chama primeiro `rpc("info_grupo", { id_chat: id })`. Se vier uma linha, `dados = { tipo: "grupo", grupo }`. Senão, faz `info_chat` como hoje e monta `dados = { tipo: "direto", outro }`. Erro nas duas, ou nenhuma linha: `notFound()`.

- [ ] **Passo 2: Hooks**

- `useGrupo`:
  - com `inicial` nulo (chat a dois), não faz nada;
  - ao montar, carrega `listarMembros`, menos no Avisos, que pode ter a empresa inteira;
  - `recarregar()` busca `buscarInfoGrupo` (e os membros, fora do Avisos); se vier `null`, liga `saiu`.
- `useMensagens`: quando chega pelo tempo real um INSERT com `tipo === "sistema"`, chama `aoChegarSistema`. Guarde a função num `useRef`, para não refazer a assinatura do canal a cada render.
- `useNomes`: guarda os nomes já conhecidos e busca, com `buscarNomes`, só os ids que faltam. Ids iguais em outra ordem não podem disparar busca nova.

- [ ] **Passo 3: `Conversa.tsx`**

- `modo` é `"direto"` no chat a dois e `modoDe(grupo.tipo)` nos grupos.
- `useGrupo(chatId, dados.tipo === "grupo" ? dados.grupo : null)` e `useMensagens(chatId, recarregar)`.
- `nomes = useNomes(…)`, com os autores das mensagens que não são minhas nem de sistema. No chat a dois, a lista é vazia.
- Se `saiu`, faz `router.replace("/home")`. Quando um envio falha num grupo, chama `recarregar()` antes de mostrar o erro: quem foi removido volta para a home em vez de ver a mensagem crua da RLS (Foco da revisão, item 5).
- Topo: `Cabecalho` no chat a dois, como hoje. Nos grupos, `CabecalhoDoGrupo`, cujo `resumo` é:
  - no Avisos, `"<membros> membros"`;
  - nos outros, `resumoDosMembros` dos nomes dos outros membros, por ordem de entrada.
- Embaixo: `CaixaDeTexto` (`destino` é o nome da pessoa ou do grupo) quando posso enviar (sempre no chat a dois, `possoEnviar(grupo)` nos grupos). Quando não posso, um `<p className={styles.bloqueado}>` com:
  - no Avisos, `Só ${grupo.responsavel ?? "o responsável"} envia avisos`;
  - nos outros, "Só admins podem enviar mensagens".

- [ ] **Passo 4: Lista, balão e caixa de texto**

- **`ListaDeMensagens`:**
  - `aria-label` com `Mensagens com ${titulo}`;
  - lista vazia: "Nenhuma mensagem ainda. Diga oi para X!" no chat a dois, "Nenhuma mensagem ainda." nos grupos;
  - mensagem `sistema` vira `<li className={styles.sistema}>` com o texto centralizado em cinza, sem hora;
  - as outras vão para `Balao`, com `nomeDoAutor = nomes[autor_id] ?? ""`.
- **`Balao`:** quando `modo !== "direto"` e a mensagem não é minha, mostra o nome do autor (`styles.autor`) acima do conteúdo. Até a Tarefa 9, passa para `ArquivoDaMensagem` `nomeDoOutro={nomeDoDestinatario ?? nomeDoAutor}`.
- **`CaixaDeTexto`:** placeholder `Mensagem para ${destino}`.
- **CSS:** classes `sistema`, `autor`, `bloqueado`, `resumo` e `dadosDoGrupo` (o botão do cabeçalho), reusando as variáveis de cor do `layout.module.css`.

- [ ] **Passo 5: Conferir**

Run: `npx tsc --noEmit` e depois `npm run build`
Esperado: os dois sem erros.

- [ ] **Passo 6: Commit**

```bash
git add app/home/chat
git commit -m "Conversa em grupo: cabeçalho, autor nos balões, mensagens de sistema e bloqueio de envio"
```

---

### Task 9: Arquivos na tela

**Arquivos:**
- Criar: `app/home/chat/[id]/Previa.tsx`, `app/home/chat/[id]/ArquivoDoAvisos.tsx`
- Alterar: `app/home/chat/[id]/ArquivoDaMensagem.tsx`, `Balao.tsx`, `Conversa.tsx`, `chat.module.css`

**Interfaces:**
- Consome: `estadoDoArquivo`, `horasRestantes`, `concluirDownload`, `linkDoArquivo`, `baixarArquivo`, `salvarNoComputador`, `disponivelAte` e `andamentoDoEnvio`.
- Produz:
  - `Previa({ tipo, endereco, nome, aoCarregar })`, saído de `ArquivoDaMensagem`. Imagem com `loading="lazy"` e vídeo com `preload="metadata"`;
  - `ArquivoDaMensagem({ mensagem; minha; modo: "direto" | "grupo"; nomeDoAutor: string; nomeDoDestinatario: string | null; arquivoEnviado?; aoCarregarMidia; aoConcluirDownload; aoReenviar })`;
  - `ArquivoDoAvisos({ mensagem: Mensagem; aoCarregarMidia: () => void })`.

- [ ] **Passo 1: `ArquivoDaMensagem.tsx`**

Comentário do topo atualizado. A situação, por quem vê:

| Quem | Condição | Mostra |
|---|---|---|
| recebe | baixou agora | "Salvo na pasta Downloads." + "salvar de novo" (igual a hoje) |
| recebe | `meu_download_em` (no chat a dois, também `baixado_em`) | "Você baixou em {dataEHora}. Está na pasta Downloads do computador onde baixou." |
| recebe | disponível | botão "baixar para ver" + "Disponível por mais N h" |
| recebe | senão | "O prazo de 30 horas acabou sem o download. Peça para {nomeDoAutor} reenviar." |
| enviou, direto | disponível / baixado / expirado | os três textos de hoje, com `nomeDoDestinatario` |
| enviou, grupo | disponível | `andamentoDoEnvio(baixados, destinatarios, horasRestantes)` |
| enviou, grupo | baixado | "Todos baixaram" |
| enviou, grupo | expirado | "Nem todos baixaram em 30 horas e o arquivo foi apagado." + "reenviar" |

- [ ] **Passo 2: `ArquivoDoAvisos.tsx`**

Para quem enviou e para quem recebe, igual:
- **Disponível** (`estadoDoArquivo(mensagem, true)`):
  - ao montar, busca `linkDoArquivo` e mostra `Previa` com o link;
  - botão "baixar", que faz `baixarArquivo` e `salvarNoComputador`, sem confirmar download nem tirar do servidor;
  - texto "Disponível até {disponivelAte}".
  - Se a mídia der erro de carga (o link de 1 hora venceu), busca o link de novo uma vez.
- **Senão:** "Arquivo removido por ser antigo."

- [ ] **Passo 3: `Balao.tsx` e `Conversa.tsx`**

`Balao` usa `ArquivoDoAvisos` quando `modo === "avisos"`, e `ArquivoDaMensagem` nos outros casos.

`Conversa.aoConcluirDownload`, depois de `concluirDownload` dar certo, atualiza a mensagem local:
- `meu_download_em` com a hora atual;
- se `todosBaixaram`, também `arquivo_path: null` e `baixado_em` com a hora atual.

- [ ] **Passo 4: Conferir**

Run: `npx tsc --noEmit` e depois `npm run build`
Esperado: os dois sem erros.

- [ ] **Passo 5: Commit**

```bash
git add app/home/chat
git commit -m "Arquivos: andamento por grupo e arquivos do Avisos visíveis sem baixar"
```

---

### Task 10: Dados do grupo

**Arquivos:**
- Criar: `app/home/chat/[id]/DadosDoGrupo.tsx`
- Alterar: `app/home/chat/[id]/Conversa.tsx`, `chat.module.css`

**Interfaces:**
- Consome: `adicionarMembros`, `removerMembro`, `sairDoGrupo`, `definirAdmin`, `renomearGrupo`, `definirSoAdminsEnviam`, `EscolherPessoas` e `nomeDe`.
- Produz: `DadosDoGrupo({ chatId: string; meuId: string; grupo: InfoGrupo; membros: Membro[]; aoMudar: () => Promise<void>; aoFechar: () => void })`.

- [ ] **Passo 1: `DadosDoGrupo.tsx`**

O painel ocupa o lugar da lista de mensagens enquanto estiver aberto. É uma decisão minha: não cria rota nova e não derruba a assinatura do tempo real. Tem o botão "voltar à conversa".

**Grupo e setor:**
- O nome. Admin edita, com "salvar" chamando `renomearGrupo`.
- "N membros" e a lista: nome, marca "admin", "(você)".
- Para admin, em cada outro membro: "remover" (com `confirm`) e "tornar admin" ou "tirar admin". Na própria linha: "deixar de ser admin".
- Para admin: "adicionar membros", com `EscolherPessoas` excluindo quem já é membro, e a chave "só admins enviam".
- Para todos: "sair do grupo" (com `confirm`) e, se der certo, `router.replace("/home")`.
- Depois de cada ação que deu certo, `await aoMudar()`. Erro: a frase, com `role="alert"`.

**Avisos:** "Responsável: {responsavel ?? "ainda não definido"}" e "{membros} membros", sem nenhuma ação.

- [ ] **Passo 2: Ligar na `Conversa`**

O botão do `CabecalhoDoGrupo` liga `dadosAbertos`. Com ele ligado, a `Conversa` mostra `DadosDoGrupo` no lugar da `ListaDeMensagens`, com `aoMudar={recarregar}`.

- [ ] **Passo 3: Conferir**

Run: `npx tsc --noEmit` e depois `npm run build`
Esperado: os dois sem erros.

- [ ] **Passo 4: Commit**

```bash
git add app/home/chat
git commit -m "Dados do grupo: membros, admins, nome, só admins enviam e sair"
```

---

### Task 11: Verificação final e publicação

**Arquivos:** nenhum, a não ser que algo falhe aqui.

- [ ] **Passo 1: Tudo verde**

Run: `npm test`, `npx tsc --noEmit`, `npm run build` e `deno check supabase/functions/limpar-arquivos/index.ts`
Esperado: zero falhas nos quatro. Anote quantos testes rodaram.

- [ ] **Passo 2: Perguntar antes de publicar**

Aplicar a migração muda o banco do projeto Supabase e não tem desfazer simples. Pergunte ao dono do projeto se pode, e se existe backup. Com o OK, nesta ordem e sem intervalo entre a migração e o app: o app antigo e o banco novo, ou o contrário, não combinam na sequência de download.
1. Aplicar `supabase/migrations/20261201120000_grupos.sql` (SQL Editor ou `supabase db push`).
2. Publicar a Edge Function `limpar-arquivos`. O agendamento de hora em hora não muda.
3. Rodar `supabase/setup/grupos.sql` com os emails reais: responsável do Avisos e setores.
4. Publicar o app.

- [ ] **Passo 3: Roteiro com três contas (A = responsável do Avisos, B e C)**

1. Todos veem o Avisos no topo da home. A escreve e envia uma imagem; B recebe na hora e vê a imagem sem baixar, com "disponível até dd/mm/aaaa"; "baixar" salva e a imagem continua lá.
2. Para B, a caixa de texto do Avisos dá lugar a "Só {A} envia avisos". Antes do passo 3 da publicação, o texto é "Só o responsável envia avisos".
3. B cria o grupo "Teste" com C e cai na conversa. A home de C mostra o grupo na hora, com "grupo".
4. Os balões recebidos têm o nome do autor; "b criou o grupo" aparece centralizado, em cinza.
5. B envia uma imagem e vê "0 de 1 baixaram · 30 h restantes". C baixa, e B passa a ver "Todos baixaram".
6. B adiciona A. A vê a conversa só a partir de "b adicionou a".
7. B liga "só admins enviam": a caixa de C some e aparece "Só admins podem enviar mensagens". B desliga e a caixa volta.
8. Com a conversa aberta em C, B remove C. C tenta enviar e volta para a home, sem texto de "row-level security".
9. Um setor criado pelo `setup/grupos.sql` aparece na hora para o supervisor, com "setor".
10. Chat a dois: enviar uma imagem a um contato, baixar e ver "baixou em…", como antes.

- [ ] **Passo 4: Relatar**

Diga o que passou, o que falhou (com a saída) e o que não foi feito (por exemplo, a publicação, se não houve OK).
