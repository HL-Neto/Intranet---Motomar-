# Chat em grupo — desenho

Data: 01/12/2026 · Branch de partida: `chat-e-contatos` (commit 396ddfa)

## 1. Intenção

A intranet hoje só tem conversa entre duas pessoas. A empresa precisa de três tipos de grupo:

- **Avisos**: o canal oficial da empresa. Todo mundo recebe; só uma pessoa escreve.
- **Setor**: a conversa de cada equipe, administrada pelo supervisor do setor.
- **Grupo livre**: qualquer pessoa cria um grupo para o que precisar.

Setor e grupo livre funcionam como grupos do WhatsApp. O Avisos é a exceção.

## 2. Objetivos

### Avisos
- Existe um único grupo de Avisos.
- Todo usuário é membro automaticamente: os já cadastrados entram quando a migração rodar, e os novos entram no cadastro.
- Só um usuário específico envia mensagens. Ele é o único admin do grupo e é definido no painel do Supabase.
- Ninguém sai, adiciona, remove, renomeia nem muda as configurações do Avisos pelo app.
- **O Avisos mostra o histórico inteiro para todos**, inclusive para quem entrou depois: funciona como um mural. É a principal diferença em relação à regra dos outros grupos (ver "Mensagens em grupo").
- **Arquivos do Avisos ficam 6 meses no servidor** e só então são excluídos pela limpeza automática, **mesmo que todos já tenham baixado**. Vale para imagem, vídeo e áudio (o pedido falou em "fotos"; estendi aos três tipos que o chat aceita) *(interpretação minha)*.
- No Avisos, o arquivo **aparece direto na conversa**, sem precisar baixar antes; o botão baixar continua para quem quiser guardar uma cópia no computador. Como o arquivo fica no servidor de qualquer jeito, exigir o download para ver só encheria a pasta Downloads da empresa inteira *(decisão minha)*.
- No Avisos não há contagem de downloads ("N de M baixaram"): o arquivo não depende disso para sair do servidor *(decisão minha)*.
- Passados os 6 meses, o balão mostra que o arquivo foi removido por ser antigo.

### Setor
- É criado no painel do Supabase, com nome e supervisor. O supervisor entra como admin.
- Depois de criado, funciona exatamente como um grupo livre: o supervisor nomeia outros admins, e os membros podem sair.

### Grupo livre (e setor, depois de criado)
- Qualquer usuário cria pelo app, com um nome e pelo menos um outro membro, escolhendo entre todos os usuários da intranet.
- Quem cria vira admin.
- Admins podem: adicionar membros, remover membros, tornar alguém admin, tirar o admin de alguém, renomear o grupo e ligar/desligar "só admins enviam mensagens".
- Qualquer membro pode sair.
- Se o último admin sair, o membro mais antigo (menor data de entrada) vira admin.
- Se o último membro sair, o grupo é apagado com as mensagens. Os arquivos que ainda estiverem no Storage ficam sem mensagem e são apagados pela limpeza de arquivos soltos, que já existe. *(decisão minha)*

### Mensagens em grupo
- Cada balão recebido mostra o nome de quem escreveu (vindo de `perfis`).
- Mudanças no grupo aparecem como mensagens de sistema no meio da conversa: criou o grupo, adicionou, removeu, saiu, tornou admin, deixou de ser admin, renomeou, ligou/desligou "só admins enviam" e "X agora é admin" (promoção automática).
- Quem entra num grupo ou setor vê só as mensagens a partir da sua entrada. O Avisos é a exceção: todos veem tudo.
- Quem sai ou é removido perde o acesso ao grupo inteiro: o grupo some da sua lista e o banco não entrega mais nada dele.
- As mensagens de quem saiu continuam no grupo, com o nome da pessoa. *(decisão minha)*

### Arquivos (imagem, vídeo, áudio)
- A regra é uma só para todos os chats, **menos o Avisos** (ver acima): **o arquivo sai do servidor quando todos os destinatários baixarem, ou depois de 30 horas, o que vier primeiro.**
- Destinatários: os membros do chat no momento do envio, menos quem enviou, que continuam membros. Quem sai antes de baixar deixa de contar.
- Quem recebe continua seguindo a regra de hoje: só vê o arquivo depois de baixar para o computador.
- Quem enviou vê o andamento: "2 de 6 baixaram · 28 h restantes", depois "Todos baixaram" ou, se o prazo acabar, o aviso de expiração com o botão reenviar.
- No chat de duas pessoas, "todos" é uma pessoa só, então o comportamento continua igual ao de hoje.

### Chat de duas pessoas
- Para o usuário, nada muda: contatos, abrir chat, mensagens, arquivos, tempo real.
- Todas as conversas e arquivos existentes continuam lá depois da migração.

## 3. Fora do escopo (fica para depois)

Foto e descrição do grupo; menções com @; responder mensagem; tiques de leitura; apagar mensagem para todos; silenciar; link de convite; criar setor pelo app; trocar o responsável do Avisos pelo app; contagem de não lidas; atualizar o guia em PDF.

## 4. O que tornaria isto um fracasso mesmo funcionando

- Alguma regra de permissão existir só na tela (decisão D1 do guia).
- O chat de duas pessoas mudar de comportamento ou perder mensagens, contatos ou arquivos na migração.
- Alguém conseguir escrever no Avisos, virar admin ou entrar num grupo pelo console.
- Um ex-membro continuar lendo um grupo ou baixando arquivos dele.
- Um novo membro de grupo ou setor ler mensagens ou baixar arquivos enviados antes da sua entrada (no Avisos isso é permitido de propósito).
- Um arquivo sair do servidor antes de todos os destinatários baixarem, a não ser pelo prazo das 30 horas.
- Um arquivo do Avisos sair do servidor antes dos 6 meses, ou ficar depois deles.

## 5. Restrições

- A stack continua a mesma: Next.js 16 com `cacheComponents`, Supabase (Auth, Postgres com RLS, Storage, Realtime, Edge Function + pg_cron) e TypeScript.
- Mudanças no banco vão numa migração nova (`supabase/migrations/2026120…_grupos.sql`), sem editar as antigas. Os testes PGlite rodam todas as migrações em ordem.
- `app/lib/supabase/database.types.ts` é mantido à mão e precisa acompanhar.
- O bucket `chat-arquivos`, o caminho `<chat_id>/<id da mensagem>`, o limite de 50 MB e os tipos imagem/vídeo/áudio continuam.
- Os nomes mostrados vêm de `perfis`, que ninguém altera pelo app.
- As telas falam com o banco só por `app/lib/`, e os erros do banco viram frases em `erros.ts`.

## 6. Abordagens

| | Como funciona | Troca | |
|---|---|---|---|
| **A. Todo chat ganha uma lista de membros** | Uma tabela de membros vale para todos os chats. O chat a dois vira um chat com dois membros. Avisos, setor e livre usam as mesmas tabelas, o mesmo Storage, a mesma limpeza e a mesma tela, e diferem só em tipo, nome e "só admins enviam". | Reescreve as regras e funções que já funcionam para o chat a dois; os 34 testes atuais pegam regressões. | **Escolhida** |
| B. Sistema de grupos separado | Tabelas, regras, Storage, limpeza e telas próprios para grupos; o chat a dois não é tocado. | Tudo fica em dobro, e cada correção futura precisa ser feita duas vezes. | |
| C. Mesmas tabelas, duas regras lado a lado | Grupos entram em `chats`/`mensagens`, mas o chat a dois mantém `user_a`/`user_b`; cada regra tem um ramo para cada caso. | Mexe menos nos dados existentes, mas toda regra fica com dois ramos para sempre. | |

Escolhida a **A** porque é a única com uma regra só para tudo. O Avisos sai quase de graça: é um grupo com "só admins enviam" ligado e um único admin.

## 7. O desenho

### 7.1 Banco

**`chats`** ganha:
- `tipo`: `'direto' | 'grupo' | 'setor' | 'avisos'`, com padrão `'direto'`.
- `nome`: obrigatório e não vazio quando o tipo não é `'direto'`.
- `so_admins_enviam boolean not null default false`.
- `user_a` e `user_b` passam a aceitar nulo. No `'direto'`, os dois são obrigatórios e continuam com `user_a < user_b` e `unique (user_a, user_b)`; nos grupos, os dois são nulos.
- No máximo um chat `'avisos'` (índice único parcial).

**`chat_membros`** (nova): `chat_id`, `user_id`, `admin boolean`, `entrou_em timestamptz`, com chave `(chat_id, user_id)`, cascata ao apagar o chat ou o usuário e índice por `user_id`.
- Migração: cada chat direto existente ganha os dois membros com `entrou_em = chats.created_at`, para continuarem vendo todo o histórico.
- `abrir_chat` passa a criar os dois membros junto com o chat (mesma assinatura e mesma resposta).

**`mensagens`**:
- `tipo` passa a aceitar `'sistema'`: texto obrigatório, sem arquivo, criado só pelas funções do banco.
- Ganha `destinatarios int` e `baixados int`, usados só por mensagens com arquivo fora do Avisos. `destinatarios` é preenchido pelo banco no envio: membros do chat menos o autor. `baixados` começa em 0. Os dois chegam a quem enviou pelo `UPDATE` do tempo real.
- `baixado_em` passa a significar "todos baixaram e o arquivo saiu do servidor". No chat a dois, é igual a hoje.
- Migração: as mensagens com arquivo existentes ficam com `destinatarios = 1` e `baixados = 1` se `baixado_em` estiver preenchido (senão 0).

**`downloads`** (nova): `mensagem_id`, `user_id`, `baixado_em`, com chave `(mensagem_id, user_id)`. Registra quem baixou, impede que a mesma pessoa conte duas vezes e responde "você baixou em…". Migração: um registro para cada mensagem existente com `baixado_em`, em nome do outro membro do chat direto.

**Entrada automática no Avisos**: a migração cria o chat "Avisos" e coloca todos os usuários existentes. Um gatilho no cadastro (junto do que já cria o perfil) coloca cada novo usuário. O gatilho não pode travar o cadastro: se o Avisos não existir, não faz nada.

**Painel do Supabase**: um arquivo em `supabase/setup/` (fora das migrações, como o `agendar-limpeza.sql`) com os comandos para marcar o admin do Avisos e criar um setor com o seu supervisor. As funções de apoio, se existirem, não podem ser chamadas por `authenticated`.

### 7.2 Regras de segurança (RLS e Storage)

Todas passam a se basear em `chat_membros`:

- **`chats`**: lê quem é membro.
- **`chat_membros`**: lê quem é membro do mesmo chat (para a lista de membros e "Ana, Bruno e mais 4"). Ninguém escreve direto; só pelas funções.
- **`mensagens`, leitura**: membro do chat e, se o chat não for o Avisos, `created_at >= entrou_em`.
- **`mensagens`, envio**: em nome próprio; tipo diferente de `'sistema'`; sem `baixado_em`; `baixados` em 0; num chat do qual é membro; e, se `so_admins_enviam`, só admin.
- **`downloads`**: cada um lê só os próprios registros. Ninguém escreve direto.
- **Storage, envio**: membro do chat da pasta e com permissão de enviar naquele chat (mesma regra do "só admins").
- **Storage, download**: membro do chat da pasta e existe uma mensagem apontando para o arquivo. No Avisos, a mensagem precisa ter menos de 6 meses. Nos outros chats, menos de 30 horas e criada depois da entrada da pessoa no chat.
- **Storage, remoção** (fica mais restrita que hoje): fora do Avisos, só quando a mensagem do arquivo já tem `baixados >= destinatarios`. No Avisos, nunca pelo app: só a limpeza automática, depois dos 6 meses. Em qualquer chat, também quando nenhuma mensagem aponta para o arquivo e quem remove é quem o enviou (o "desfazer" do envio que falhou). Isso fecha o ponto de atenção do guia, em que quem enviou podia apagar o arquivo antes do download.

### 7.3 Funções do banco (todas `security definer`, conferindo tudo por conta própria)

| Função | Quem pode | Faz |
|---|---|---|
| `criar_grupo(nome, membros[])` | qualquer logado | Cria um grupo `'grupo'`, com o criador como admin e pelo menos um outro membro, e registra a mensagem de sistema. |
| `adicionar_membros(chat, membros[])` | admin de grupo/setor | Adiciona (ignora quem já é membro), com `entrou_em = now()`, e registra a mensagem de sistema. |
| `remover_membro(chat, usuario)` | admin de grupo/setor | Remove alguém que não seja ele mesmo e registra a mensagem de sistema. |
| `sair_do_grupo(chat)` | membro de grupo/setor | Sai; promove o membro mais antigo se não sobrar admin; apaga o grupo se não sobrar ninguém. |
| `definir_admin(chat, usuario, sim/não)` | admin de grupo/setor | Recusa tirar o último admin. |
| `renomear_grupo(chat, nome)` | admin de grupo/setor | Renomeia. |
| `definir_so_admins_enviam(chat, sim/não)` | admin de grupo/setor | Liga ou desliga "só admins enviam". |
| `confirmar_download(mensagem)` | destinatário, fora do Avisos | Registra o download (uma vez por pessoa), soma em `baixados` e diz se todos os destinatários já baixaram. Destinatário é quem era membro no momento do envio. |
| `abrir_chat`, `info_chat`, `listar_conversas` | como hoje | Passam a usar `chat_membros`. `info_chat` (ou uma função irmã) também entrega o que a tela de grupo precisa: tipo, nome, se sou admin, `so_admins_enviam` e quantidade de membros. `listar_conversas` inclui os grupos com nome e tipo. |

- Todas recusam operar no Avisos.
- Quando alguém sai ou é removido, as mensagens com arquivo ainda no servidor em que essa pessoa era destinatária e não tinha baixado têm `destinatarios` diminuído.
- As mensagens de sistema e a mudança de membros acontecem na mesma transação. Como `now()` é igual nas duas, quem acabou de entrar vê o "Ana adicionou Bruno".
- Códigos de erro novos, com frase em `erros.ts`: `nao_e_membro`, `nao_e_admin`, `so_admins_enviam`, `ultimo_admin`, `operacao_no_avisos`, `nome_vazio`, `grupo_sem_membros`.

### 7.4 Saída do arquivo do servidor e limpeza

- **Sequência no último download** (o arquivo só sai depois que o último destinatário o salvou): baixa → salva no computador → mostra → `confirmar_download` → se todos baixaram, remove do Storage → marca a mensagem (`arquivo_path = null`, `baixado_em = now()`). A ordem exata das chamadas fica com quem constrói, desde que respeite a regra de remoção do Storage (7.2).
- **Limpeza de hora em hora**: `arquivos_vencidos()` passa a listar:
  - fora do Avisos, os arquivos com mais de 30 horas (como hoje) e as mensagens com `baixados >= destinatarios` que ainda têm arquivo (falha no meio da sequência, ou alguém que saiu e completou a conta). Essas últimas são marcadas como baixadas, não como expiradas;
  - no Avisos, só os arquivos com mais de 6 meses, marcados como expirados;
  - os arquivos soltos, como hoje.
  A Edge Function acompanha se o formato da resposta mudar.
- **Valores que andam juntos**: os 6 meses aparecem na regra de download do Storage, em `arquivos_vencidos()` e na constante usada pela tela para exibir o prazo. Mudar um exige mudar os três.
- **Espaço no Storage**: os arquivos do Avisos acumulam por até 6 meses (até 50 MB cada). Fica registrado como custo aceito.

### 7.5 Telas

- **Lista de conversas (home)**: o Avisos fica fixo no topo, mesmo sem mensagens *(decisão minha)*. Os grupos aparecem com nome, avatar com a inicial e a indicação "grupo" ou "setor", assim que a pessoa vira membro, mesmo sem mensagens; por exemplo, um setor recém-criado no painel já aparece para o supervisor *(decisão minha)*. Só o chat a dois continua escondido até a primeira mensagem, como hoje.
- **Novo grupo**: um botão "novo grupo" na home abre um painel com o nome do grupo, a busca por nome ou email entre todos os usuários (`perfis`), a escolha dos membros e o botão criar, que leva à conversa.
- **Conversa** (a mesma rota `/home/chat/[id]`):
  - Cabeçalho: nome do grupo, "Ana, Bruno e mais 4" e o botão "dados do grupo". No chat a dois, igual a hoje.
  - Balões recebidos com o nome do autor; mensagens de sistema centralizadas, em cinza.
  - Quando a pessoa não pode enviar ("só admins enviam" e ela não é admin), a caixa de texto dá lugar a um aviso ("Só admins podem enviar mensagens"; no Avisos, "Só <nome do responsável> envia avisos").
  - Arquivo, fora do Avisos: para quem enviou, o andamento ("2 de 6 baixaram · 28 h restantes"); para quem recebe, igual a hoje, usando o próprio download.
  - Arquivo no Avisos: aparece direto (imagem, vídeo ou áudio), com "baixar" opcional e "disponível até dd/mm/aaaa". Depois dos 6 meses, "arquivo removido por ser antigo".
  - Ao chegar uma mensagem de sistema, os dados do grupo (nome, membros, admin, "só admins") são recarregados.
- **Dados do grupo**: nome (editável por admin); lista de membros com a marca "admin"; para admins, em cada membro, remover e tornar/tirar admin; adicionar membros; a chave "só admins enviam"; e "sair do grupo". No Avisos, mostra só o responsável e a quantidade de membros, sem ações *(decisão minha)*.
- **Quem foi removido com o grupo aberto**: o banco corta o acesso na hora; a tela dessa pessoa se atualiza no próximo envio ou carregamento *(decisão minha: o tempo real do Supabase não filtra avisos de remoção)*.

### 7.6 Testes

- Um arquivo novo em `supabase/tests/` para grupos, cobrindo: Avisos (entrada automática de antigos e novos, quem entra depois vê o histórico inteiro, só o responsável envia, ninguém sai nem altera, arquivo continua baixável depois de 30 horas e de todos baixarem, recusado e listado para limpeza depois de 6 meses, ninguém o remove pelo app); criar grupo; permissões de admin; sair, com promoção do mais antigo e grupo apagado quando vazio; quem entra não vê nem baixa o que veio antes; quem sai perde o acesso; contagem de downloads, saída do servidor quando todos baixam e ajuste quando um destinatário sai; nova regra de remoção do Storage; e os novos códigos de erro.
- Os testes atuais do chat a dois continuam passando. Onde a sequência de download mudar, o teste muda junto, mas o comportamento visto pelo usuário é o mesmo.
- A migração é testada com dados antigos: um banco com chats, mensagens e downloads criados antes dela continua igual para os dois usuários depois dela.

## 8. Ficam com quem constrói

- A ordem exata das chamadas no último download, respeitando 7.2 e 7.4.
- Se `info_chat` cresce ou ganha uma função irmã para grupos.
- O texto exato das mensagens de sistema.
- Se "dados do grupo" é um painel lateral ou uma página filha de `/home/chat/[id]`.
- Os nomes de componentes e arquivos novos, seguindo a regra de "mora perto de quem usa".
- Limites razoáveis de tamanho do nome do grupo.

## 9. Decidido na revisão

- **Avisos para quem acabou de entrar**: o Avisos mostra o histórico inteiro para todos e é tratado como um caso especial, diferente dos outros grupos.
- **Arquivos do Avisos**: ficam 6 meses no servidor e só então são excluídos, mesmo que todos já tenham baixado.
