# Visual no jeito do WhatsApp — desenho

Data: 03/12/2026 · Branch de partida: `chat-em-grupo` (commit f832039)

## 1. Intenção

A parte logada da intranet (home e conversa) passa a ter o jeito do WhatsApp Web, porque o pessoal da empresa já sabe usar o WhatsApp. O objetivo é que ninguém precise aprender nada para conversar, criar grupo ou mandar arquivo.

O login fica como está.

## 2. Objetivos

### Tela
- Duas colunas no computador: lista de conversas à esquerda, conversa aberta à direita. No celular, uma tela de cada vez: a lista, e ao tocar numa conversa, a conversa ocupando a tela toda.
- Os painéis de "nova conversa", "novo contato" e "novo grupo" deslizam por cima da lista, como no WhatsApp Web.
- "Dados do grupo" (e o novo "dados do contato") abrem num painel ao lado da conversa, sem esconder as mensagens.
- Cores: **vermelho, branco e preto** (as da Motomar e do login), com a organização do WhatsApp. *(decidido pela pessoa)*

### Nada se perde
Todas as funções de hoje continuam, com as mesmas regras e os mesmos textos de situação. A seção 8 lista cada uma e onde ela fica na tela nova.

### Acréscimos só na tela (sem mexer no banco)
- Busca na lista de conversas e no painel "nova conversa", por nome ou email.
- Filtros na lista: **Tudo · Não lidas · Grupos** *(decisão minha: vem quase de graça com as não lidas)*.
- Hora da última mensagem em cada conversa da lista: `14:32` (hoje), `Ontem`, dia da semana (até 6 dias), `28/11` (antes disso), `28/11/2025` (outro ano).
- Separador de dia dentro da conversa: "Hoje", "Ontem", "segunda-feira", "28 de novembro", "28 de novembro de 2025".
- Balões em sequência: mensagens seguidas do mesmo autor no mesmo dia ficam juntas; o nome do autor (nos grupos) e a "ponta" do balão aparecem só na primeira.
- Caixa de texto de várias linhas: cresce até umas 6 linhas e depois rola. No computador, Enter envia e Shift+Enter quebra a linha. No celular (tela de toque), Enter quebra a linha e envia-se pelo botão, como no app.
- Rolagem que não atrapalha quem está lendo: a conversa só desce sozinha quando a mensagem é minha ou quando eu já estava perto do fim. Se eu estiver lendo mais para cima, aparece um botão "descer" com a quantidade de mensagens novas.
- Mensagens anteriores carregam sozinhas ao chegar no topo da conversa. O botão "carregar mensagens anteriores" continua lá, para quem usa teclado ou leitor de tela.
- Arrastar arquivos para a conversa e colar imagem com Ctrl+V enviam o arquivo. Vários arquivos de uma vez são enviados um depois do outro.
- Esc fecha o painel que estiver aberto.
- O título da aba mostra o total de não lidas: "(3) Intranet".
- Tela de boas-vindas no computador quando nenhuma conversa está aberta: "Olá, {nome}", o convite para escolher ou começar uma conversa e, no rodapé, a regra dos arquivos ("Arquivos ficam no servidor até serem baixados, por no máximo 30 horas").

### Acréscimos com mudança no banco
- **Prévia da última mensagem** em cada conversa da lista: "bom dia", "Você: ok", "Ana: chego às 10" (nos grupos), "📷 Imagem", "🎥 Vídeo", "🎤 Áudio", ou o texto da mensagem de sistema do jeito que está gravado no banco e aparece hoje na conversa ("ana adicionou carla"; não vira "você" para a Carla *(decisão minha: personalizar exigiria guardar quem fez o quê a quem em todas as funções de grupo)*).
- **Não lidas**: contador vermelho na conversa, nome e hora em destaque, filtro "Não lidas" e total no título da aba. Para isso o banco guarda até onde cada pessoa leu em cada conversa.

## 3. Fora do escopo (fica para depois)

Marca de "lida" (✓✓) nas minhas mensagens; "digitando..."; "online" e "visto por último"; apagar, editar e responder mensagem; divisória "3 mensagens não lidas" dentro da conversa; notificações do navegador; silenciar, arquivar e fixar conversas (o Avisos continua fixo por regra do banco); foto de perfil e de grupo; seletor de emoji (o do sistema operacional funciona); tema escuro; atualizar os guias em PDF.

✓✓, "digitando" e "visto por último" ficam de fora também por escolha: num grupo da empresa, saber quando cada colega leu vira cobrança.

## 4. O que tornaria isto um fracasso mesmo funcionando

- Alguma função da seção 8 sumir, ficar escondida demais para ser achada, ou mudar de regra.
- A prévia ou o contador mostrar ou contar mensagem que a pessoa não pode ler: as anteriores à sua entrada num grupo ou setor, ou de um grupo do qual saiu.
- Logo depois da migração, todo mundo abrir a home com uma pilha de "não lidas" de mensagens antigas.
- Alguém conseguir descobrir, pela tela ou pelo console, até onde um colega leu uma conversa.
- Parecer o WhatsApp a ponto de confundir com ele: nada de logo, nome, ícones, verde ou desenho de fundo deles.
- O celular não funcionar direito: layout quebrado, teclado cobrindo a caixa de texto, zoom automático no iPhone.
- A lista ficar desatualizada depois de uma ação feita na própria tela (sair do grupo, adicionar contato, criar grupo, ler uma conversa).

## 5. Restrições

- A stack continua: Next.js 16 com `cacheComponents` (o que lê cookies fica dentro de `<Suspense>`), Supabase e TypeScript. Nenhuma biblioteca nova; ícones em SVG escritos no próprio código *(decisão minha)*.
- As telas falam com o banco só por `app/lib/`; os erros do banco viram frases em `app/lib/erros.ts`.
- Mudança no banco vai numa migração nova (`supabase/migrations/20261203…_leitura_e_previa.sql`), sem editar as antigas. Os testes PGlite rodam todas em ordem. `app/lib/supabase/database.types.ts` é mantido à mão e acompanha.
- As regras de permissão continuam no banco (decisão D1 do guia); a tela só esconde o que o banco já recusaria.
- `app/login/` não muda. As fontes Barlow e Barlow Condensed continuam.
- Os endereços continuam: `/home` e `/home/chat/[id]`. Conversa que não é minha continua dando 404.
- Acessibilidade de hoje continua: rótulos, `role="log"` na lista de mensagens, `role="alert"` nos erros, foco visível, campos com 16 px (sem zoom no iPhone).
- O código segue o jeito do projeto: nomes e comentários em português, comentários explicando o porquê, componentes morando perto de quem usa.

## 6. Abordagens

| | Como funciona | Troca | |
|---|---|---|---|
| **A. A lista mora na moldura** | A coluna da esquerda vai para `app/home/layout.tsx` e fica montada enquanto se navega. À direita entra a página: `/home` (boas-vindas) ou `/home/chat/[id]` (conversa). | Os endereços, o 404 e o botão voltar continuam iguais. A lista precisa de um jeito de ser avisada quando a conversa muda algo (ver 7.8). | **Escolhida** |
| B. Rotas paralelas do Next (`@lista`, `@conversa`) | Duas "fatias" de página lado a lado. | Faz o mesmo que A com mais peças e sem ganho aqui. | |
| C. Uma página só, sem endereço por conversa | A home troca de conversa por estado. | Perde o link de cada conversa e o botão voltar, e obriga a refazer as verificações que hoje rodam no servidor. | |
| D. Manter as duas páginas e só trocar o visual | Sem colunas. | Não dá a lista ao lado da conversa, que é o que define o WhatsApp Web. | |

## 7. O desenho

### 7.1 Moldura e rotas

- `app/home/layout.tsx` (servidor) monta: um componente cliente que guarda a lista de conversas e a entrega por contexto (7.8), envolvendo a moldura de duas colunas. A coluna da esquerda lê a sessão e o perfil (nome, email), então fica dentro de `<Suspense>` com um esqueleto de lista como espera. A direita é o `children`.
- `VigiaDaSessao` passa a ficar só na moldura (hoje está repetida nas duas páginas).
- `app/home/page.tsx` vira a tela de boas-vindas (some no celular, onde `/home` mostra só a lista). Continua lendo o nome do perfil, como hoje.
- `app/home/chat/[id]/page.tsx` continua igual, menos a `VigiaDaSessao`.
- A moldura sabe se há conversa aberta pelo segmento da rota (por exemplo `useSelectedLayoutSegment`) e marca isso num atributo, que o CSS usa no celular para mostrar uma coluna ou a outra.
- O botão "sair" continua sendo o `sair()` de `app/home/actions.ts`, agora no menu da coluna.
- Saem: `Contatos.tsx`, `Conversas.tsx`, `NovoGrupo.tsx`, `home.module.css`, `layout.module.css`, `chat.module.css` (substituídos pelos novos). `EscolherPessoas.tsx` continua, com visual novo.

### 7.2 Cores e tipografia

Distribuição *(decisão minha; os tons exatos ficam com quem constrói)*:
- **Preto** (`#16181c`, o do topo de hoje): as faixas de cabeçalho da coluna, da conversa e dos painéis, com texto branco.
- **Branco**: a lista, os painéis, os balões recebidos e a caixa de texto.
- **Vermelho** (`#d42020`): o balão enviado (texto branco, como na cena do login), o botão de enviar, o contador de não lidas e a hora de quem tem não lidas, os botões principais e o foco.
- **Cinzas neutros**: o fundo da conversa (cinza bem claro com um padrão próprio e discreto, feito em CSS ou SVG), linhas divisórias, textos secundários e mensagens de sistema.
- Barlow no texto; Barlow Condensed em títulos e na marca, como hoje.

### 7.3 Coluna da esquerda

```
┌──────────────────────────────┐
│ ● Intranet Motomar   [✎] [⋮] │  ← faixa preta
│ [🔍 Pesquisar conversa      ] │
│ (Tudo) (Não lidas) (Grupos)   │
│ 📢 Avisos              09:10 📌│
│    Responsável: reunião às... │
│ (A) Ana                 14:32 │
│    Você: ok                   │
│ (F) Financeiro          13:05 │
│    Bruno: segue a planilha (3)│
└──────────────────────────────┘
```

- **Cabeçalho**: a marca "Intranet Motomar" com a bolinha vermelha (como hoje); botão **Nova conversa** (✎); menu **⋮** com o nome e o email de quem está logado, "Novo grupo" e "Sair".
- **Busca** filtra a lista por nome do grupo ou nome e email da pessoa (mesma regra de `combinaComBusca`: sem acento e sem maiúscula).
- **Filtros**: Tudo; Não lidas (conversas com contador > 0); Grupos (grupo e setor). O Avisos aparece em Tudo e, se tiver não lidas, em Não lidas.
- **Cada conversa**: avatar com a inicial (o Avisos com um ícone de megafone, em vermelho); nome; hora da última mensagem; prévia em uma linha, cortada com "…"; contador. Com não lidas, o nome fica em negrito e a hora em vermelho. A conversa aberta fica destacada. O Avisos continua no topo, com o ícone de fixado.
- **Vazio**: "Nenhuma conversa ainda. Toque em ✎ para começar uma." Busca sem resultado: "Nenhuma conversa encontrada." Erro e carregando, como hoje.
- **Painel Nova conversa** (desliza por cima da lista, com "← Nova conversa" no topo):
  - busca nos contatos;
  - linhas fixas **Novo grupo** e **Novo contato**;
  - "Contatos (N)" e a lista, recarregada toda vez que o painel abre (como hoje). Tocar num contato faz o que o "conversar" faz hoje (`abrirChat` e vai para a conversa), mostrando "abrindo..." no contato e travando os outros. O painel fecha ao abrir a conversa.
  - Vazio: "Você ainda não tem contatos." e o atalho para Novo contato.
- **Painel Novo contato**: campo "Email do usuário" e botão "Adicionar", com as mesmas mensagens de hoje (erro do banco ou "{email} foi adicionado aos seus contatos."). Depois de adicionar, limpa o campo e a lista de contatos é recarregada.
- **Painel Novo grupo**, em dois passos como no WhatsApp:
  1. "Adicionar participantes": `EscolherPessoas` (busca por nome ou email, caixinhas, contador "N selecionadas") e, em cima, os escolhidos como etiquetas que se tiram com um toque. Botão de seguir (→) só com pelo menos uma pessoa.
  2. "Novo grupo": nome (até 60 caracteres, com contador) e botão de criar (✓), que leva à conversa. Voltar ao passo 1 mantém a escolha. Erro do banco aparece aqui.

### 7.4 Conversa

```
┌────────────────────────────────────────────┐
│ ← (F) Financeiro                  [ⓘ]      │ ← faixa preta (← só no celular)
│      Ana, Bruno e mais 4                   │
├────────────────────────────────────────────┤
│              ( Hoje )                      │
│   ┌ Bruno ─────────────┐                   │
│   │ segue a planilha   │                   │
│   └────────────── 13:05┘                   │
│       ( Ana adicionou Carla )              │
│                  ┌──────────────────────┐  │
│                  │ obrigado        13:07│  │ ← vermelho
│                  └──────────────────────┘  │
│                                    [↓ 2]   │
├────────────────────────────────────────────┤
│ [📎] [ Mensagem para Financeiro      ] [➤] │
└────────────────────────────────────────────┘
```

- **Cabeçalho**: "←" para a lista (só no celular); avatar; nome; embaixo, o email (chat a dois, quando a pessoa tem login, como hoje), o resumo dos membros (grupo e setor, como hoje) ou "N membros" (Avisos). Tocar no nome ou no botão ⓘ abre o painel de dados (7.5).
- **Faixa "Não está nos seus contatos"**: no chat a dois com quem não está nos meus contatos, logo abaixo do cabeçalho, com o botão "Adicionar aos contatos" (substitui o botão que hoje fica no cabeçalho). Some depois de adicionar.
- **Mensagens**:
  - separador de dia centralizado;
  - minha à direita (vermelha), recebida à esquerda (branca); a hora fica dentro do balão, no canto de baixo;
  - nos grupos e no Avisos, o nome do autor na primeira mensagem da sequência (inclusive "Conta removida");
  - mensagem de sistema: etiqueta centralizada, cinza, sem hora (como hoje);
  - vazio: os mesmos textos de hoje ("Nenhuma mensagem ainda. Diga oi para {nome}!" / "Nenhuma mensagem ainda.").
- **Arquivos**: as mesmas situações e textos de `ArquivoDaMensagem` e `ArquivoDoAvisos` (baixar para ver, prazo, "N de M baixaram", "Todos baixaram", expirado e reenviar, "Salvo na pasta Downloads", Avisos visível sem baixar e "Disponível até"). Só o visual muda: um cartão dentro do balão com o ícone do tipo, o nome, o tamanho e o botão.
- **Rolagem**: abre no fim. Desce sozinha quando a mensagem é minha ou quando eu estava a menos de ~150 px do fim; senão, aparece o botão ↓ com a quantidade de novas, que leva ao fim e some. "Carregar anteriores" mantém o lugar de leitura (como hoje). Mídia que termina de carregar continua levando ao fim se eu estava perto dele (como hoje).
- **Caixa de texto**: clipe (imagem, vídeo ou áudio, como hoje); campo de várias linhas, até 4000 caracteres, placeholder "Mensagem para {nome}"; botão de enviar redondo vermelho, desligado sem texto ou enquanto envia. Se o envio falhar, o texto continua no campo (como hoje). O erro aparece logo acima da caixa.
- **Arrastar e colar**: ao arrastar arquivo sobre a conversa, aparece uma camada "Solte para enviar". Colar com Ctrl+V um arquivo envia o arquivo; colar texto continua colando texto. Tipos não aceitos mostram o erro que já existe ("Só dá para enviar imagem, vídeo ou áudio."). Só funciona quando posso enviar.
- **Sem permissão para enviar**: a faixa da caixa de texto dá lugar ao aviso de hoje ("Só {responsável} envia avisos" / "Só admins podem enviar mensagens"), e arrastar ou colar não fazem nada.
- **Removido do grupo com a conversa aberta**: volta para `/home`, como hoje, e a lista se atualiza (7.8).

### 7.5 Painel de dados

Abre à direita da conversa (em tela larga, a conversa encolhe; em tela média, o painel fica por cima dela; no celular, ocupa a tela). Faixa preta com "✕" e o título. Esc fecha. Abrir outra conversa fecha.

- **Grupo e setor** ("Dados do grupo"): avatar grande; nome (admin vê um lápis que vira campo + "salvar", com até 60 caracteres); "Grupo · N membros" ou "Setor · N membros". Para admin: a chave **Só admins enviam**, e a linha **Adicionar membros**, que abre `EscolherPessoas` dentro do painel (sem quem já é membro) com "adicionar" e "cancelar". Lista de membros: avatar, nome, "(você)", selo "admin". Para admin, em cada membro: "tornar admin"/"tirar admin" e "remover"; em si mesmo (se admin): "deixar de ser admin". As confirmações de hoje continuam ("Remover {nome} do grupo?", "Sair deste grupo? Você deixa de receber as mensagens."). No fim, **Sair do grupo** em vermelho. Enquanto uma ação roda, os botões travam (como hoje). Erro no topo do painel.
- **Avisos** ("Dados do grupo"): nome, "Responsável: {nome}" (ou "ainda não definido"), "N membros". Nenhuma ação.
- **Chat a dois** ("Dados do contato", novo): avatar grande, nome, email e, se a pessoa não estiver nos meus contatos, "Adicionar aos contatos".

### 7.6 Celular (até ~760 px)

- `/home` mostra só a coluna da esquerda; `/home/chat/[id]` mostra só a conversa, com "←" para voltar.
- Os painéis da coluna e o painel de dados ocupam a tela inteira.
- A altura usa `100dvh`, para a caixa de texto ficar acima do teclado; campos com 16 px.
- **Voltar fecha o painel**, como no app: com um painel aberto (Nova conversa, Novo contato, os dois passos do Novo grupo, o painel de dados), o botão ou gesto de voltar do celular fecha esse painel (no Novo grupo, o passo 2 volta ao passo 1, mantendo a escolha) em vez de sair da página e perder o que foi preenchido. Vale também para o voltar do navegador no computador. Para isso, abrir um painel cria uma entrada no histórico do navegador *(decisão minha; o mecanismo fica com quem constrói, desde que conviva com o roteador do Next e os endereços de 6 continuem)*.

### 7.7 Banco: prévia e não lidas

Migração nova `supabase/migrations/20261203120000_leitura_e_previa.sql`:

- **Tabela nova `leituras`** (`chat_id`, `user_id`, `lida_ate timestamptz not null`), com chave `(chat_id, user_id)` e chave estrangeira para `chat_membros (chat_id, user_id)` com cascata: quem sai do grupo perde a linha, e quem volta começa de novo.
  - **Ninguém lê essa tabela direto**, nem a própria linha: RLS ligado e nenhum grant para `anon` ou `authenticated`. Só as funções do banco (`security definer`) a usam. Assim ninguém descobre pelo console até onde um colega leu (não pode ficar em `chat_membros`, que todo membro do chat consegue ler). *(decisão minha)*
  - **Sem linha, vale a data de entrada** (`entrou_em`): quem entra depois (cadastro no Avisos, `abrir_chat`, `criar_grupo`, `adicionar_membros`, `criar_setor`) só conta o que chegou depois da entrada, sem precisar mexer nessas funções. No Avisos, o histórico anterior ao cadastro continua visível, mas não conta como não lido.
  - **A migração cria uma linha com a hora da migração para cada membro que já existe**: ninguém começa com uma pilha de não lidas antigas.
  - Daqui em diante, `lida_ate` neste documento quer dizer `coalesce(leituras.lida_ate, chat_membros.entrou_em)`.
- **`marcar_como_lida(id_chat uuid, ate timestamptz)`** (`security definer`, para `authenticated`): grava na minha linha de `leituras` (cria se não existir) `greatest(lida_ate, least(ate, now()))`. Nunca volta atrás nem vai para o futuro. Sem login: `nao_logado`. Sem ser membro: `nao_e_membro`. Funciona também no Avisos (ler não é alterar o Avisos).
  - `ate` é a data da mensagem mais nova que a tela mostrou, não `now()`: assim uma mensagem que chegou entre a tela carregar e a chamada não é marcada como lida sem ter aparecido.
- **`listar_conversas()`** ganha colunas, mantendo as atuais e a ordem (Avisos primeiro, depois a mais recente):
  - `ultima_tipo text`: tipo da última mensagem que eu posso ler (inclui sistema); nulo se não houver.
  - `ultima_texto text`: o texto dela (texto ou sistema), cortado em 200 caracteres; nulo para arquivo.
  - `ultima_minha boolean`: se fui eu que escrevi.
  - `ultima_autor text`: nome do autor (`nome_de`) quando não é minha nem de sistema; "Conta removida" quando o autor é nulo e não é de sistema; nulo nos outros casos.
  - `nao_lidas int`: mensagens que eu posso ler, criadas depois de `lida_ate`, que não são de sistema e não são minhas (as de conta apagada contam).
  - "Que eu posso ler" é a mesma regra da leitura de mensagens: em grupo e setor, só a partir da minha entrada; no chat a dois e no Avisos, todas. A prévia e o contador nunca podem enxergar além disso.
  - `drop` e `create` (o tipo de retorno muda) e refazer os grants, como na migração de grupos.
- `app/lib/chat.ts` ganha `marcarComoLida(chatId, ate)`. `database.types.ts` acompanha (a tabela `leituras`, as colunas novas de `listar_conversas`, a função nova). Nenhum código de erro novo.
- A migração e o app novo sobem juntos, como na migração de grupos.

### 7.8 Manter a lista em dia

O componente cliente da moldura guarda a lista e oferece, por contexto, a lista, `recarregar()` e "esta conversa foi lida".

- **Recarrega**: ao montar; a cada mensagem nova em qualquer conversa minha (tempo real, como hoje); ao mudar de página; ao voltar para a aba; e quando a própria tela avisa (adicionar contato, criar grupo, sair do grupo, ler). Recargas em sequência podem ser juntadas numa só.
- **Conversa aberta**: não mostra contador. A tela marca como lida ao abrir (depois de carregar as mensagens), quando chega mensagem nova com a aba visível e ao voltar para a aba; depois zera o contador dela na lista na hora, sem esperar a recarga.
- **Título da aba**: "(N) Intranet", com N = soma das não lidas, menos a conversa aberta; "Intranet" quando é zero.
- Ler no celular não atualiza na hora a lista aberta no computador; ela se acerta na próxima recarga (por exemplo, ao voltar para a aba). Fica registrado como aceito.

### 7.9 Testes

- **Banco** (`supabase/tests/leitura.test.mjs`, novo):
  - depois da migração, quem já tinha conversas começa com zero não lidas (montado com dados antigos, como em `migracao-grupos.test.mjs`);
  - mensagem do outro conta; minha não conta; de sistema não conta; de conta apagada conta;
  - `marcar_como_lida` zera, não volta atrás e não passa de agora; sem login é recusado; quem não é membro recebe `nao_e_membro`;
  - nenhum usuário logado nem visitante consegue ler `leituras` (nem a própria linha);
  - quem sai de um grupo e é adicionado de novo começa a contar da nova entrada;
  - quem entra num grupo não tem na prévia nem no contador as mensagens de antes da entrada;
  - novo cadastro não tem o histórico do Avisos como não lido, e a prévia do Avisos mostra o último aviso;
  - prévia: texto, arquivo (tipo, sem texto), sistema, nome do autor no grupo, "Conta removida", `ultima_minha`.
- **Funções da tela sem dependências** (`app/lib/*.test.mjs`, como `textos` e `prazos`): hora da lista, rótulo do separador de dia, texto da prévia e o agrupamento de balões em sequência.
- Os testes atuais continuam passando, e `next build` passa sem erros de tipo.
- Conferência no navegador, no computador e no celular, de cada linha da seção 8.

## 8. Mapa: onde fica cada função de hoje

| Função de hoje | Onde fica |
|---|---|
| Saudação "Olá, {nome}" | Tela de boas-vindas (computador) e menu ⋮ com nome e email |
| Sair | Menu ⋮ da coluna |
| Recarregar ao trocar de conta em outra aba | `VigiaDaSessao` na moldura |
| Adicionar contato por email, com as mensagens de ok e erro | Painel Novo contato |
| Lista de contatos, recarregada a cada abertura | Painel Nova conversa |
| "Conversar" (abrir ou criar o chat a dois) | Tocar no contato, no painel Nova conversa |
| Lista de conversas com tempo real | Coluna da esquerda |
| Avisos fixo no topo | Coluna, com ícone de fixado |
| Legenda grupo / setor / avisos da empresa | Avatar e prévia; tipo e contagem no painel de dados *(a legenda some da lista)* |
| Email do contato na lista | Cabeçalho da conversa e painel de dados *(a lista mostra a prévia no lugar)* |
| "Não está nos seus contatos" + adicionar, na lista | Faixa na conversa e painel de dados do contato *(sai da lista)* |
| Novo grupo: nome até 60, busca, caixinhas, contador | Painel Novo grupo, em dois passos |
| Cabeçalho com email / resumo dos membros | Cabeçalho da conversa |
| Adicionar aos contatos no cabeçalho | Faixa abaixo do cabeçalho e painel de dados do contato |
| Carregar anteriores, mantendo o lugar | Automático no topo + botão |
| Nome do autor nos grupos, "Conta removida" | Primeira mensagem da sequência |
| Mensagens de sistema centralizadas | Etiqueta centralizada |
| Todas as situações de arquivo (`ArquivoDaMensagem`, `ArquivoDoAvisos`) | Iguais, dentro do balão |
| Envio por clipe; reenviar arquivo expirado | Iguais |
| Texto fica no campo se o envio falhar | Igual |
| Aviso no lugar da caixa quando não posso enviar | Igual |
| Removido do grupo → volta para a home, sem erro cru | Igual, e a lista se atualiza |
| Dados do grupo: renomear, admins, remover, adicionar, só admins enviam, sair, Avisos só informativo | Painel de dados à direita |
| Erros do banco em frases | Iguais (`erros.ts`) |

## 9. Ficam com quem constrói

- Os tons exatos, sombras, raios, ícones e animações, dentro da seção 7.2 e sem nada do WhatsApp.
- Os pontos exatos de quebra (celular, tela média, tela larga).
- Os nomes e a divisão dos componentes e arquivos CSS novos.
- Se as recargas da lista são juntadas e com que espera.
- Como o "Tudo / Não lidas / Grupos" e a busca se combinam (os dois filtram juntos é o esperado).
- A forma de mostrar as ações de admin em cada membro (botões na linha ou menu), desde que todas fiquem a um ou dois toques.
- O mecanismo de histórico que faz o voltar fechar painéis (7.6).
- Como o avatar diferencia grupo de pessoa (além do megafone do Avisos).

## 10. Decisões minhas para conferir

- Na lista, a prévia ocupa o lugar do email e da legenda "grupo/setor/avisos da empresa", e o "adicionar aos contatos" sai da lista e fica só dentro da conversa (faixa e painel de dados), como no WhatsApp.
- Filtros Tudo / Não lidas / Grupos.
- Painel "Dados do contato" para o chat a dois.
- Abrir a conversa conta como ler tudo, mesmo sem rolar até o fim.
- Quem já é membro começa com zero não lidas na migração; quem entra depois só conta o que chegou depois da entrada (também no Avisos).
- Mensagens de sistema aparecem na prévia, mas não contam como não lidas.
- Faixas de cabeçalho pretas, balão enviado vermelho com texto branco.
- O "até onde li" fica numa tabela que só as funções do banco enxergam, para ninguém saber quando um colega leu.
- Mensagens de sistema aparecem como estão gravadas ("ana adicionou carla"), sem virar "você".
- O voltar do celular (e do navegador) fecha o painel aberto em vez de sair da página.
