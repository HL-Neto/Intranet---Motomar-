# Visual no jeito do WhatsApp — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A home e a conversa passam a ter o jeito do WhatsApp Web (lista à esquerda, conversa à direita, uma tela por vez no celular), com prévia da última mensagem e não lidas, sem perder nenhuma função de hoje.

**Architecture:** A coluna da esquerda vai para `app/home/layout.tsx` e fica montada entre as páginas. Dois provedores cliente na moldura guardam a lista de conversas e a pilha de painéis abertos (no histórico do navegador, para o voltar fechar o painel). Uma migração nova cria `leituras` e amplia `listar_conversas`.

**Tech Stack:** Next.js 16.4 (App Router, `cacheComponents`), React 19.3, Supabase (Postgres/RLS/Realtime/Storage), TypeScript, CSS Modules, testes `node --test` + PGlite.

**Spec:** `docs/superpowers/specs/2026-12-03-visual-whatsapp-design.md` (ler junto: a seção 8 é a lista de conferência).

## Global Constraints

- **Não fazer commit.** O usuário faz os commits; cada tarefa termina com o código pronto e verificado.
- Nenhuma dependência nova. Ícones em SVG no próprio código (`app/home/Icones.tsx`).
- Cores: vermelho `#d42020` (escuro `#b11b1b`), preto `#16181c`, branco; cinzas neutros. Nada de verde, logo, nome, ícones ou fundo do WhatsApp.
- Fontes: Barlow (400/500/600) e Barlow Condensed (600) de `app/login/fonts/`, como hoje.
- `app/login/` não muda.
- Endereços continuam `/home` e `/home/chat/[id]`; conversa que não é minha continua dando 404.
- Telas falam com o banco só por `app/lib/`; erros do banco viram frase em `app/lib/erros.ts`.
- Com `cacheComponents`, o que lê cookies fica dentro de `<Suspense>`. `usePathname`/`useSelectedLayoutSegment(s)`/`useParams` **não** são usados na moldura (suspendem em `/home/chat/[id]`).
- Celular: até 760 px. Campos com `font-size: 16px`. Alturas com `100dvh`.
- Acessibilidade de hoje continua: rótulos, `role="log"` nas mensagens, `role="alert"` nos erros, `role="status"` nos avisos de ok, foco visível em vermelho.
- Código no jeito do projeto: nomes e comentários em português explicando o porquê; componentes com 4 espaços; um componente por arquivo, perto de quem usa.
- Textos de situação de hoje (arquivos, erros, vazios, confirmações) continuam idênticos, salvo onde o spec diz outro texto.
- `npm test` (101 testes hoje) e `npx next build` passam ao fim de cada tarefa.

## Review Focus

1. **Voltar com painel aberto** (celular e navegador): fecha só o painel do topo; nunca recarrega a página; voltar da conversa aberta pelo painel Nova conversa traz a lista com o painel como estava. → passos de verificação nas Tarefas 4 e 6.
2. **Texto sem espaços e nomes longos** (email de 60 caracteres, mensagem de 4000 letras sem espaço, nome de grupo de 60): nada vaza da coluna, do balão nem do cabeçalho (`overflow-wrap: anywhere`; cabeçalho e lista com reticências). → verificação nas Tarefas 3 e 5.
3. **Teclado do celular**: a caixa de texto fica acima do teclado; Enter no toque quebra linha; sem zoom ao tocar em campos. → verificação na Tarefa 5.
4. **Rajada de mensagens** (Avisos para a empresa toda): a lista não recarrega a cada evento (junta em uma recarga a cada 400 ms); a conversa aberta nunca mostra contador; o título da aba bate com a soma. → teste de `totalDeNaoLidas` na Tarefa 2 e verificação na Tarefa 3.
5. **Virada do dia e do ano** nos rótulos de hora e separadores (23:59 → 00:00, 31/12 → 01/01), e arquivo arrastado/colado que não é mídia, ou quando não posso enviar. → testes na Tarefa 2 e verificação na Tarefa 5.

---

### Task 1: Banco — leituras, prévia e não lidas

**Files:**
- Create: `supabase/migrations/20261203120000_leitura_e_previa.sql`
- Create: `supabase/tests/leitura.test.mjs`
- Modify: `app/lib/supabase/database.types.ts` (tabela `leituras`; `listar_conversas.Returns`; função `marcar_como_lida`)
- Modify: `app/lib/chat.ts` (nova `marcarComoLida`)

**Interfaces:**
- Produces (SQL): `public.leituras (chat_id uuid, user_id uuid, lida_ate timestamptz not null, primary key (chat_id, user_id), foreign key (chat_id, user_id) references public.chat_membros on delete cascade)`; RLS ligado, `revoke all ... from public, anon, authenticated`.
- Produces (SQL): `public.marcar_como_lida(id_chat uuid, ate timestamptz) returns void` — `security definer`, `set search_path = ''`, grant só para `authenticated`. Erros `nao_logado`, `nao_e_membro`. Grava `greatest(<lida_ate efetiva>, least(ate, now()))` com `insert ... on conflict do update`. Lida efetiva = `coalesce(leituras.lida_ate, chat_membros.entrou_em)`.
- Produces (SQL): `public.listar_conversas()` com as colunas atuais **mais** `ultima_tipo text, ultima_texto text, ultima_minha boolean, ultima_autor text, nao_lidas int` (nesta ordem, no fim).
- Produces (TS): `marcarComoLida(chatId: string, ate: string): Promise<Resultado<null>>` em `app/lib/chat.ts`. `ItemConversa` passa a ter as cinco colunas novas (vem do tipo gerado).

- [ ] **Step 1: Escrever `supabase/tests/leitura.test.mjs`**

Usa `criarBanco`, `cadastrar`, `ANA`, `BRUNO`, `CARLA`, `DIEGO` de `./ajuda.mjs`. O relógio do PGlite repete horários: antes de contar, recuar a entrada e a leitura com um helper `recuar(chat)` que faz, como admin, `update chat_membros set entrou_em = entrou_em - interval '1 hour'` e `update leituras set lida_ate = lida_ate - interval '1 hour'` no chat. Para ordenar mensagens, use o `envelhecer` de `grupos.test.mjs`. Helper `linha(quem, chat)` = `select * from public.listar_conversas() where chat_id = $1`.

Testes (nome → asserções):
- `"quem já tinha conversa começa sem não lidas"`: `criarBanco({ cadastrarAntesDe: "20261203120000", depoisDeCadastrar })` com Bruno adicionando Ana, abrindo o chat e mandando `'oi Ana'` antes da migração → `nao_lidas === 0` para Ana e Bruno; a prévia de Ana é `{ ultima_tipo: "texto", ultima_texto: "oi Ana", ultima_minha: false, ultima_autor: "bruno" }`. (Banco próprio neste teste.)
- `"mensagem do outro conta; a minha e a de sistema não"`: num grupo Ana+Bruno recuado, Bruno manda 2 textos e Ana 1 → Ana `nao_lidas === 2`, Bruno `nao_lidas === 1`; mensagem de sistema (ex.: `renomear_grupo` pela Ana) não muda o contador de Bruno.
- `"marcar como lida zera, não volta atrás e não passa de agora"`: Ana chama `marcar_como_lida(grupo, now())` → `nao_lidas === 0`; chamar com `now() - interval '2 hours'` não muda a linha em `leituras` (lida como admin); chamar com `now() + interval '1 day'` grava `lida_ate <= now()`.
- `"marcar como lida exige login e ser membro"`: `erroComo(null, ...)` → `"nao_logado"`; `erroComo(CARLA, ...)` num grupo dela não → `"nao_e_membro"`; `marcar_como_lida` no Avisos funciona para qualquer membro.
- `"ninguém lê a tabela de leituras"`: `select * from public.leituras` como `ANA` e como anônimo → erro `/permission denied/`.
- `"quem entra no grupo não vê nem conta o que veio antes"`: grupo Ana+Bruno com `'segredo'` envelhecido; Ana adiciona Carla → para Carla, `ultima_texto` não é `'segredo'` (é o sistema "ana adicionou carla") e `nao_lidas === 0`.
- `"quem sai e volta conta a partir da nova entrada"`: Carla marca como lida, sai (`sair_do_grupo`), a linha dela em `leituras` some (admin), Ana a adiciona de novo → `nao_lidas` de Carla conta só mensagens depois da nova entrada.
- `"cadastro novo não herda o Avisos como não lido"`: com uma mensagem no Avisos (responsável definido por `definir_responsavel_do_avisos(ANA)` como admin), `cadastrar(banco, DIEGO, ...)` → linha do Avisos de Diego tem `nao_lidas === 0` e `ultima_texto` igual ao último aviso.
- `"prévia de arquivo, de conta apagada e minha"`: mensagem `imagem` (insira o objeto em `storage.objects` antes, como em `arquivos.test.mjs`) → `ultima_tipo: "imagem"`, `ultima_texto: null`; mensagem de Bruno no grupo com a conta de Bruno apagada (`delete from auth.users`) vista pela Ana → `ultima_autor: "Conta removida"` e ainda conta como não lida; mensagem da própria Ana → `ultima_minha: true`, `ultima_autor: null`.
- `"texto longo vem cortado em 200"`: texto de 300 letras → `ultima_texto.length === 200`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test supabase/tests/leitura.test.mjs`
Expected: FAIL (`relation "public.leituras" does not exist` / função inexistente).

- [ ] **Step 3: Escrever a migração**

Ordem: tabela `leituras` + RLS + revoke; `insert into leituras select chat_id, user_id, now() from chat_membros`; `marcar_como_lida` + revoke/grant; `drop function public.listar_conversas()` + `create` + revoke/grant (padrão de `20261201120000_grupos.sql:271-301`). Comentários no estilo do arquivo de grupos.

O corpo de `listar_conversas` (o resto das colunas fica igual ao atual):

```sql
select c.id, c.tipo, c.nome, p.id, p.email, p.login,
       p.id is not null and exists (select 1 from public.contatos ct
                                    where ct.user_id = eu.user_id and ct.contato_user_id = p.id),
       coalesce(u.created_at, eu.entrou_em),
       u.tipo,
       case when u.tipo in ('texto', 'sistema') then left(u.texto, 200) end,
       coalesce(u.autor_id = eu.user_id, false),
       case when u.id is null or u.tipo = 'sistema' or u.autor_id = eu.user_id then null
            when u.autor_id is null then 'Conta removida'
            else public.nome_de(u.autor_id) end,
       (select count(*)::int from public.mensagens m
         where m.chat_id = c.id
           and m.created_at >= v.desde
           and m.created_at > coalesce(l.lida_ate, eu.entrou_em)
           and m.tipo <> 'sistema'
           and m.autor_id is distinct from eu.user_id)
from public.chat_membros eu
join public.chats c on c.id = eu.chat_id
cross join lateral (select case when c.tipo in ('grupo', 'setor') then eu.entrou_em
                                else '-infinity'::timestamptz end as desde) v
left join public.leituras l on l.chat_id = eu.chat_id and l.user_id = eu.user_id
left join public.chat_membros o on c.tipo = 'direto' and o.chat_id = c.id and o.user_id <> eu.user_id
left join public.perfis p on p.id = o.user_id
left join lateral (select m.id, m.tipo, m.texto, m.autor_id, m.created_at from public.mensagens m
                   where m.chat_id = c.id and m.created_at >= v.desde
                   order by m.created_at desc, m.id desc limit 1) u on true
where eu.user_id = (select auth.uid())
  and (c.tipo <> 'direto' or u.id is not null)
order by c.tipo = 'avisos' desc, coalesce(u.created_at, eu.entrou_em) desc;
```

- [ ] **Step 4: Rodar tudo**

Run: `npm test`
Expected: PASS em todos (101 antigos + os novos).

- [ ] **Step 5: Tipos e `app/lib`**

`database.types.ts`: tabela `leituras` (Row/Insert/Update/Relationships, no formato dos outros), as cinco colunas em `listar_conversas.Returns` (`ultima_tipo: string | null; ultima_texto: string | null; ultima_minha: boolean; ultima_autor: string | null; nao_lidas: number`), e `marcar_como_lida: { Args: { id_chat: string; ate: string }; Returns: undefined }`. Em `chat.ts`, `marcarComoLida` chama o RPC e devolve `sucesso(null)` ou `falha(error)`.

Run: `npx tsc --noEmit`
Expected: sem erros.

---

### Task 2: Funções puras de data, prévia e sequência

**Files:**
- Create: `app/lib/datas.ts` (sem imports)
- Create: `app/lib/datas.test.mjs`
- Modify: `app/lib/textos.ts`, `app/lib/textos.test.mjs`

**Interfaces:**
- Produces (`datas.ts`), todas no fuso local do navegador e com `agora` opcional (padrão `Date.now()`):
  - `horaNaLista(iso: string, agora?: number): string` — hoje `"14:32"`; ontem `"Ontem"`; de 2 a 6 dias atrás o dia da semana em minúsculas (`"segunda-feira"`); antes disso, mesmo ano `"28/11"`; outro ano `"28/11/2025"`.
  - `rotuloDoDia(iso: string, agora?: number): string` — `"Hoje"`, `"Ontem"`, dia da semana de 2 a 6 dias (`"segunda-feira"`), mesmo ano `"28 de novembro"`, outro ano `"28 de novembro de 2025"`.
  - `mesmoDia(a: string, b: string): boolean`.
  - `inicioDeSequencia(anterior: Balao | undefined, atual: Balao): boolean` com `type Balao = { autor_id: string | null; tipo: string; created_at: string }` — `true` se não há anterior, se algum dos dois é `"sistema"`, se o autor muda (nulo ≠ id) ou se muda o dia.
- Produces (`textos.ts`):
  - `previaDaConversa(c: { tipo: string; ultima_tipo: string | null; ultima_texto: string | null; ultima_minha: boolean; ultima_autor: string | null }): string`
  - `totalDeNaoLidas(conversas: { chat_id: string; nao_lidas: number }[], aberta: string | null): number`
  - `tituloDaAba(total: number): string` — `0` → `"Intranet"`; `n` → `"(n) Intranet"`.

- [ ] **Step 1: Escrever os testes**

`datas.test.mjs` (datas criadas com `new Date(ano, mes, dia, h, m)` locais; `agora = new Date(2026, 11, 3, 15, 0).getTime()`, uma quinta-feira):
- `"hora na lista"`: 14:32 do mesmo dia → `"14:32"`; 23:59 do dia 2 → `"Ontem"`; 00:00 do dia 3 → `"00:00"`; dia 30/11 → `"segunda-feira"`; dia 26/11 → `"26/11"`; 31/12/2025 → `"31/12/2025"`.
- `"rótulo do dia"`: mesmo dia → `"Hoje"`; dia 2 → `"Ontem"`; 30/11 → `"segunda-feira"`; 26/11 → `"26 de novembro"`; 31/12/2025 → `"31 de dezembro de 2025"`; com `agora` = 01/01/2027 00:05, 31/12/2026 23:50 → `"Ontem"`.
- `"sequência de balões"`: sem anterior → `true`; mesmo autor e dia → `false`; autor diferente → `true`; anterior sistema → `true`; atual sistema → `true`; mesmo autor, 23:59 e 00:01 → `true`; dois autores nulos seguidos → `false`.

`textos.test.mjs`, novo teste `"prévia da conversa"`:
- texto meu → `"Você: ok"`; texto do outro no direto → `"bom dia"`; texto do outro no grupo → `"Ana: chego às 10"`; `"Conta removida"` como autor no grupo → `"Conta removida: oi"`; imagem → `"📷 Imagem"`, vídeo → `"🎥 Vídeo"`, áudio → `"🎤 Áudio"` (com `"Você: "`/`"Ana: "` na frente pelas mesmas regras); sistema → o texto puro; sem mensagem (`ultima_tipo: null`) → `""`.

E `"não lidas no título da aba"`: `totalDeNaoLidas([{chat_id:"a",nao_lidas:2},{chat_id:"b",nao_lidas:3}], "b") === 2`; com `null` → `5`; `tituloDaAba(0) === "Intranet"`; `tituloDaAba(5) === "(5) Intranet"`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test app/lib/datas.test.mjs app/lib/textos.test.mjs`
Expected: FAIL (export inexistente).

- [ ] **Step 3: Implementar** — nomes dos dias e meses escritos no próprio arquivo (sem `Intl` com fuso, para o teste ser igual em qualquer máquina); comparação de dias pelo `getFullYear/getMonth/getDate` locais.

- [ ] **Step 4: Rodar**

Run: `npm test`
Expected: PASS.

---

### Task 3: Moldura de duas colunas e lista de conversas

**Files:**
- Modify: `app/home/layout.tsx`, `app/home/page.tsx`, `app/home/chat/[id]/page.tsx` (tirar `VigiaDaSessao`; fallback com `data-conversa`)
- Create: `app/home/moldura.module.css` (fontes, variáveis de cor, grade, celular)
- Create: `app/home/ProvedorDeConversas.tsx`
- Create: `app/home/Icones.tsx`
- Create: `app/home/coluna/Coluna.tsx` (servidor), `app/home/coluna/BarraLateral.tsx`, `app/home/coluna/ListaDeConversas.tsx`, `app/home/coluna/coluna.module.css`
- Rewrite: `app/home/home.module.css` (boas-vindas)
- Delete: `app/home/Contatos.tsx`, `app/home/Conversas.tsx`, `app/home/NovoGrupo.tsx`, `app/home/layout.module.css` (o conteúdo de contatos e novo grupo volta na Tarefa 4; até lá, o botão ✎ e o item "Novo grupo" do menu ficam sem ação)

**Interfaces:**
- Consumes: `listarConversas`, `ouvirTodasAsConversas` (`app/lib/chat.ts`); `previaDaConversa`, `totalDeNaoLidas`, `tituloDaAba`, `combinaComBusca` (`textos.ts`); `horaNaLista` (`datas.ts`); `nomeDe`; `sair` (`app/home/actions.ts`).
- Produces: `useConversas(): { conversas: ItemConversa[]; carregando: boolean; erro: string; aberta: string | null; definirAberta(id: string | null): void; recarregar(): void; zerarNaoLidas(chatId: string): void }` exportado de `ProvedorDeConversas.tsx`.
- Produces: `Icones.tsx` exporta componentes sem props obrigatórias (`aria-hidden`, `currentColor`, 24×24): `IconeVoltar, IconeFechar, IconeNovaConversa, IconeMenu, IconeBusca, IconeClipe, IconeEnviar, IconeDescer, IconeFixado, IconeMegafone, IconeGrupo, IconePessoa, IconeInfo, IconeLapis, IconeConfirmar, IconeSeguir, IconeImagem, IconeVideo, IconeAudio`. Desenhos próprios (traço simples), nada copiado.
- Produces: `moldura.module.css` define em `.moldura` as variáveis `--vermelho --vermelho-escuro --preto --tinta --grafite --borda --linha --fundo --papel --fundo-conversa` usadas por todos os CSS da home. Marcador para o celular: qualquer elemento com o atributo `data-conversa` dentro de `.principal`.

- [ ] **Step 1: Provedor** — `ProvedorDeConversas` carrega ao montar; ouve `ouvirTodasAsConversas`; recarrega ao voltar para a aba (`visibilitychange`) e quando `aberta` muda; junta recargas pedidas em menos de 400 ms numa só; ignora respostas que chegam depois de uma mais nova. `zerarNaoLidas` muda só o estado local. Efeito que põe `document.title = tituloDaAba(totalDeNaoLidas(conversas, aberta))`.

- [ ] **Step 2: Moldura** — `layout.tsx`: `<ProvedorDeConversas><div className={moldura}><Suspense fallback={esqueleto da coluna}><Coluna /></Suspense><main className={principal}>{children}</main></div></ProvedorDeConversas>`. Sem hooks de rota. No CSS, até 760 px: `.moldura:has(.principal [data-conversa]) .coluna { display: none }` e `.moldura:not(:has(.principal [data-conversa])) .principal { display: none }`. No computador: coluna com 30% da largura (mínimo 320 px, máximo 460 px), altura `100dvh`, sem rolagem da página.

- [ ] **Step 3: Coluna** — `Coluna` (servidor, async): `getClaims` (sem sessão → `redirect("/login")`), perfil (`login, email`), renderiza `<VigiaDaSessao meuId />` e `<BarraLateral nome email />`. `BarraLateral` (cliente): faixa preta com a marca "Intranet Motomar" (bolinha vermelha), botão ✎ (`aria-label="Nova conversa"`), menu ⋮ (`aria-haspopup="menu"`, fecha com Esc e clique fora) com nome, email, "Novo grupo" e o `<form action={sair}>` "Sair"; campo `type="search"` "Pesquisar conversa" (`aria-label`); filtros Tudo / Não lidas / Grupos como botões com `aria-pressed`; `<ListaDeConversas>`.

- [ ] **Step 4: Lista** — cada item é um `<Link href="/home/chat/{id}">` com avatar (inicial em preto; grupo/setor com `IconeGrupo`; Avisos com `IconeMegafone` em vermelho), nome, `horaNaLista(ultima_em)`, prévia (`previaDaConversa`, uma linha com reticências), contador (`nao_lidas`, oculto na conversa `aberta`) e `IconeFixado` no Avisos. Com não lidas: nome em negrito, hora em vermelho. `aria-current="page"` e destaque na `aberta`. Filtro e busca combinam; busca usa `combinaComBusca` com `{ login: nome, email }`. Vazio, busca sem resultado, carregando e erro com os textos do spec 7.3.

- [ ] **Step 5: Boas-vindas** — `page.tsx` mantém o `Suspense` + leitura do nome e mostra "Olá, {nome}!", "Escolha uma conversa na lista ou toque em ✎ para começar uma." e o rodapé "Arquivos ficam no servidor até serem baixados, por no máximo 30 horas." Sem `data-conversa`.

- [ ] **Step 6: Verificar**

Run: `npm test` e `npx next build`
Expected: PASS e build sem erros (o build falha se algum hook de rota escapar do `Suspense`).

Run: `npm run dev`, entrar com dois usuários em janelas diferentes.
Expected: a lista mostra prévia, hora e contador; mensagem nova sobe a conversa e o contador; o título da aba mostra o total; no celular (DevTools 390 px) `/home` mostra só a lista; nome de 60 caracteres e email longo não vazam da coluna (Review Focus 2); enviar 20 mensagens seguidas no Avisos não gera 20 recargas (aba Network) (Review Focus 4).

---

### Task 4: Painéis da coluna e voltar que fecha painel

**Files:**
- Create: `app/home/ProvedorDePaineis.tsx`
- Create: `app/home/painel.module.css` (cabeçalho preto de painel, corpo rolável, linhas, campos, botões principal/perigo, avisos de erro e ok)
- Create: `app/home/coluna/PainelNovaConversa.tsx`, `PainelNovoContato.tsx`, `PainelNovoGrupo.tsx`
- Modify: `app/home/EscolherPessoas.tsx` (+ etiquetas dos escolhidos); Create `app/home/EscolherPessoas.module.css`
- Modify: `app/home/layout.tsx` (envolver com `ProvedorDePaineis`), `app/home/coluna/BarraLateral.tsx` (abrir painéis)

**Interfaces:**
- Consumes: `listarContatos`, `adicionarContato`, `abrirChat`, `nomeDe` (`contatos.ts`); `criarGrupo`; `listarPerfis`; `useConversas().recarregar`.
- Produces: `type Painel = "nova-conversa" | "novo-contato" | "novo-grupo" | "novo-grupo-nome" | "dados"` e `usePaineis(): { pilha: Painel[]; abrir(p: Painel): void; fechar(p: Painel): void; fecharTopo(): void }` de `ProvedorDePaineis.tsx`.
- Produces: `EscolherPessoas` mantém as props `{ excluir: string[]; selecionados: string[]; aoMudar(ids: string[]): void }`.

- [ ] **Step 1: Confirmar como o Next 16.4.6 trata `history.pushState`** — ler `node_modules/next/dist/client/components/app-router.js` (procurar `pushState` e `popstate`): o `pushState` do app deve copiar `__NA` e a árvore interna para o objeto passado, e o `popstate` sem `__NA` recarrega a página. Se não copiar, passar a usar `?painel=` com `pushState` (mesma interface de `usePaineis`).

- [ ] **Step 2: `ProvedorDePaineis`** — a pilha mora em `history.state.paineis` (array). `abrir` faz `history.pushState({ ...history.state, paineis: [...pilha, p] }, "")`; `fecharTopo` faz `history.back()`; `fechar(p)` faz `history.back()` se `p` é o topo, senão `history.replaceState` sem `p`. Ouve `popstate` e, ao montar, lê `history.state?.paineis ?? []`. Esc chama `fecharTopo` quando a pilha não está vazia. Navegar com `router.push` cria uma entrada sem `paineis` (pilha vazia), e voltar restaura a pilha anterior: é o comportamento desejado.

- [ ] **Step 3: Painéis** — conteúdo, textos e travas conforme spec 7.3 (Nova conversa com busca nos contatos, linhas Novo grupo e Novo contato, contatos recarregados a cada abertura, "abrindo..." e trava ao tocar; Novo contato com as mensagens de hoje e `role="status"`/`role="alert"`; Novo grupo em dois passos: `novo-grupo` (participantes, → só com ≥1) e `novo-grupo-nome` (nome `maxLength={60}` com contador "n/60", ✓ desligado sem nome ou criando). Depois de `abrirChat`/`criarGrupo` dar certo: `recarregar()` e `router.push` para a conversa. Os painéis deslizam da esquerda por cima da lista (animação desligada com `prefers-reduced-motion`).

- [ ] **Step 4: `EscolherPessoas`** — mesmo comportamento de hoje (busca, caixinhas, contador "N selecionadas", "Ninguém encontrado.") e, acima da lista, etiquetas dos escolhidos com nome e botão "×" (`aria-label="Tirar {nome}"`).

- [ ] **Step 5: Verificar**

Run: `npm test` e `npx next build`
Expected: PASS.

Run: `npm run dev` (DevTools 390 px e desktop).
Expected: adicionar contato (ok e erro, inclusive "Esse é o seu próprio email."); tocar num contato abre a conversa; criar grupo leva à conversa e ele aparece na lista; **voltar** do navegador com Novo grupo passo 2 aberto volta ao passo 1 com as mesmas pessoas marcadas, e de novo fecha o painel, sem recarregar a página; voltar da conversa aberta pela Nova conversa mostra a lista com o painel aberto (Review Focus 1).

---

### Task 5: Conversa

**Files:**
- Modify: `app/home/chat/[id]/Conversa.tsx`, `Cabecalho.tsx` (passa a servir aos dois tipos), `ListaDeMensagens.tsx`, `Balao.tsx`, `CaixaDeTexto.tsx`, `ArquivoDaMensagem.tsx` e `ArquivoDoAvisos.tsx` (só classes de CSS), `page.tsx` (fallback)
- Create: `app/home/chat/[id]/FaixaNaoContato.tsx`
- Delete: `app/home/chat/[id]/CabecalhoDoGrupo.tsx`; `public/icones/seta-voltar.svg` se ninguém mais usar
- Rewrite: `app/home/chat/[id]/chat.module.css`

**Interfaces:**
- Consumes: `useConversas()` (`definirAberta`, `recarregar`, `zerarNaoLidas`); `usePaineis()` (`abrir("dados")`); `marcarComoLida`; `rotuloDoDia`, `inicioDeSequencia`; `enviarTexto`, `enviarArquivo`, `concluirDownload` como hoje.
- Produces: `Cabecalho` props `{ titulo: string; subtitulo: string; avatar: "pessoa" | "grupo" | "avisos"; aoAbrirDados(): void }` ("←" para `/home` visível só até 760 px). `CaixaDeTexto` props `{ destino: string; enviando: boolean; aoEnviarTexto(texto: string): Promise<boolean>; aoEnviarArquivos(arquivos: File[]): void }`. `Conversa` guarda `eContato` (inicial `dados.outro.e_contato`) e a função `adicionarAosContatos()` que `FaixaNaoContato` e o painel de dados (Tarefa 6) usam; depois de adicionar, chama `recarregar()`.

- [ ] **Step 1: Ligações com a lista** — `Conversa`: `definirAberta(chatId)` ao montar e `definirAberta(null)` ao desmontar. Marca como lida (`marcarComoLida(chatId, created_at da mensagem mais nova)` + `zerarNaoLidas(chatId)`, erro ignorado) depois da primeira carga, a cada mensagem nova com `document.visibilityState === "visible"` e ao voltar para a aba. Sair do grupo / ser removido: comportamento de hoje (`router.replace("/home")`).

- [ ] **Step 2: Lista de mensagens** — separador `rotuloDoDia` antes da primeira mensagem de cada dia; `Balao` recebe `primeiraDaSequencia` (`inicioDeSequencia`) e só nela mostra o autor (grupos/Avisos, não nas minhas) e a ponta; hora dentro do balão. Rolagem: no fim ao abrir; desce sozinha se a última mensagem nova é minha ou se a distância ao fim era < 150 px antes dela chegar; senão conta as novas e mostra o botão ↓ com o número (`aria-label="Ir para as mensagens novas"`), que rola ao fim e zera. Um `IntersectionObserver` num marcador no topo chama `aoCarregarAnteriores` quando visível, `temAnteriores` e não carregando; o botão "carregar mensagens anteriores" continua. Manter o ajuste de rolagem de hoje ao entrar mensagens no começo e o `aoCarregarMidia`. A raiz da conversa e o fallback de `page.tsx` levam `data-conversa`.

- [ ] **Step 3: Caixa de texto** — `<textarea rows={1}>` que cresce até 6 linhas (`maxLength={4000}`), placeholder "Mensagem para {destino}"; Enter sem Shift envia só quando `matchMedia("(pointer: coarse)")` é falso; botão redondo vermelho com `IconeEnviar` (`aria-label="Enviar"`), desligado sem texto ou enviando; o clipe continua (`aria-label` de hoje). Texto continua no campo se o envio falhar.

- [ ] **Step 4: Arrastar e colar** — só quando `posso` enviar. `dragenter/dragover` com arquivos mostra a camada "Solte para enviar"; `drop` chama `aoEnviarArquivos`. `paste` com `clipboardData.files` não vazio previne o padrão e chama `aoEnviarArquivos`; texto colado segue normal. `Conversa.aoEnviarArquivos` envia um por vez, em ordem, pelo `aoEnviarArquivo` de hoje (tipos não aceitos dão o erro que já existe).

- [ ] **Step 5: Visual** — cabeçalho preto; `FaixaNaoContato` ("Não está nos seus contatos" + "Adicionar aos contatos", "adicionando...") abaixo dele no direto com `!eContato`; fundo `--fundo-conversa` com padrão próprio discreto; balão meu vermelho com texto branco, recebido branco; sistema como etiqueta cinza central; cartão de arquivo dentro do balão (ícone do tipo, nome, tamanho, botão), legível nos dois balões; aviso de bloqueio no lugar da caixa com os textos de hoje; erro acima da caixa.

- [ ] **Step 6: Verificar**

Run: `npm test` e `npx next build`
Expected: PASS.

Run: `npm run dev` com dois usuários.
Expected: cada linha da seção 8 do spec que fala da conversa; ler zera o contador na hora e o título da aba; rolar para cima e receber mensagem mostra ↓ com o número; mensagem de 4000 letras sem espaço não vaza (Review Focus 2); no celular (390 px, e num aparelho se possível) o teclado não cobre a caixa e Enter quebra linha (Review Focus 3); arrastar um PDF mostra "Só dá para enviar imagem, vídeo ou áudio."; num grupo com "só admins enviam", arrastar e colar não fazem nada (Review Focus 5); arquivos: baixar para ver, "N de M baixaram", reenviar, Avisos visível sem baixar.

---

### Task 6: Painel de dados (grupo, Avisos e contato)

**Files:**
- Modify: `app/home/chat/[id]/DadosDoGrupo.tsx` (visual e edição do nome pelo lápis; regras iguais)
- Create: `app/home/chat/[id]/DadosDoContato.tsx`
- Modify: `app/home/chat/[id]/Conversa.tsx` (painel ao lado, não no lugar da lista), `chat.module.css`

**Interfaces:**
- Consumes: `usePaineis()` (`pilha.includes("dados")`, `fechar("dados")`); funções de `grupos.ts` como hoje; `adicionarAosContatos` e `eContato` da `Conversa`.
- Produces: `DadosDoGrupo` props de hoje, trocando `aoFechar` pelo `fechar("dados")` do contexto. `DadosDoContato` props `{ outro: Outro; eContato: boolean; adicionando: boolean; aoAdicionar(): void }`.

- [ ] **Step 1: Encaixe** — com `"dados"` na pilha, a conversa ganha a terceira coluna: acima de 1200 px a conversa encolhe; de 761 a 1200 px o painel fica por cima da conversa (largura até 420 px); até 760 px ocupa a tela. Faixa preta com `IconeFechar` (`aria-label="Fechar"`) e o título "Dados do grupo" / "Dados do contato". Mensagens e caixa de texto continuam montadas por baixo (o rascunho não se perde).

- [ ] **Step 2: Conteúdo** — conforme spec 7.5. Admin: nome com lápis → campo (`maxLength={60}`) + "salvar" (desligado se vazio ou igual); chave "Só admins enviam" como `role="switch"` com `aria-checked`; "Adicionar membros" com `EscolherPessoas` (excluindo membros) + "adicionar"/"cancelar"; ações por membro com os textos de hoje e os `confirm()` de hoje; "Sair do grupo" em vermelho. Avisos: só nome, responsável e membros. Contato: avatar, nome, email, "Adicionar aos contatos" se `!eContato`.

- [ ] **Step 3: Verificar**

Run: `npm test` e `npx next build`
Expected: PASS.

Run: `npm run dev`.
Expected: todas as ações de admin funcionam e a lista acompanha (renomear muda o nome na lista; sair do grupo volta à home e o grupo some da lista); Avisos sem ações; contato não adicionado mostra o botão e ele some depois; Esc e o voltar do navegador fecham o painel (Review Focus 1); abrir outra conversa fecha o painel.

---

### Task 7: Conferência final

- [ ] **Step 1:** `npm test` → todos passam. `npx next build` → sem erros.
- [ ] **Step 2:** Percorrer a seção 8 do spec linha por linha no computador (1440 px e 1024 px) e no celular (390 px), anotando o resultado de cada uma.
- [ ] **Step 3:** Conferir que `app/login/` não mudou: `git status app/login` → nada.
- [ ] **Step 4:** Listar ao usuário o que mudou, o que foi verificado e o que não deu para verificar (por exemplo, aparelho físico), sem commit.
