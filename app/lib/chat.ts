// Tudo o que o chat pede ao banco e ao Storage, mais as regras de exibição dos arquivos.
//
// Regras dos arquivos (imagem, vídeo, áudio):
//   * quem recebe só vê o arquivo depois de baixar para o computador (pasta Downloads)
//   * em chat a dois, ao baixar o arquivo é apagado do servidor; em grupo, só quando todos os destinatários baixam
//   * se não baixarem em 30 horas, o servidor apaga sozinho; aí só reenviando
//   * no Avisos o arquivo fica 6 meses e pode ser visto sem baixar
//   * nada fica guardado no navegador: depois de fechar a página, o arquivo está só no computador
import { falha, sucesso, type Resultado } from "./erros";
import { getSupabaseBrowserClient } from "./supabase/browser-client";
import { horasAte, prazoDoArquivo } from "./prazos";
import type { Database, Tables } from "./supabase/database.types";

// ===== Tipos =====

// "sistema" é o aviso automático do grupo ("Fulano entrou"): não tem arquivo
export type TipoMensagem = "texto" | "imagem" | "video" | "audio" | "sistema";
export type TipoArquivo = "imagem" | "video" | "audio";

// Os tipos de conversa do banco, e o modo de tela de cada um (setor funciona como grupo)
export type TipoChat = "direto" | "grupo" | "setor" | "avisos";
export type ModoDaConversa = "direto" | "grupo" | "avisos";

export function modoDe(tipo: TipoChat): ModoDaConversa {
    if (tipo === "direto") return "direto";
    if (tipo === "avisos") return "avisos";
    return "grupo";
}

// Uma mensagem como vem do banco, mas com "tipo" restrito aos cinco valores possíveis.
// meu_download_em: quando EU baixei (vem da tabela downloads; não vem pelo tempo real)
export type Mensagem = Omit<Tables<"mensagens">, "tipo"> & { tipo: TipoMensagem; meu_download_em?: string | null };

// A outra pessoa do chat (função info_chat do banco)
export type Outro = Database["public"]["Functions"]["info_chat"]["Returns"][number];

// Uma linha da lista de conversas (função listar_conversas do banco)
export type ItemConversa = Omit<Database["public"]["Functions"]["listar_conversas"]["Returns"][number], "tipo"> & { tipo: TipoChat };

// Situação do arquivo de uma mensagem
//   disponivel = está no servidor esperando o destinatário baixar
//   baixado    = baixaram (saiu do servidor)
//   expirado   = passou do prazo sem baixarem (saiu do servidor)
export type EstadoDoArquivo = "disponivel" | "baixado" | "expirado";

// ===== Regras =====

export const BUCKET = "chat-arquivos";
export const MENSAGENS_POR_VEZ = 50;
export const LIMITE_DO_ARQUIVO = 50 * 1024 * 1024; // 50 MB, o mesmo limite do bucket

// O banco devolve "tipo" como texto qualquer; aqui dizemos ao TypeScript que é um dos cinco
function comoMensagem(linha: Tables<"mensagens">): Mensagem {
    return linha as Mensagem;
}

// ===== Conversas =====

export async function listarConversas(): Promise<Resultado<ItemConversa[]>> {
    const { data, error } = await getSupabaseBrowserClient().rpc("listar_conversas");
    return error ? falha(error) : sucesso(data as ItemConversa[]);
}

// Marca a conversa como lida até "ate": a data da mensagem mais nova que a tela mostrou.
// (Não "agora": uma mensagem que chegou depois e ainda não apareceu continuaria não lida.)
export async function marcarComoLida(chatId: string, ate: string): Promise<Resultado<null>> {
    const { error } = await getSupabaseBrowserClient().rpc("marcar_como_lida", { id_chat: chatId, ate });
    return error ? falha(error) : sucesso(null);
}

// ===== Mensagens =====

// As mais recentes; com "antesDe", as que vêm antes dessa data (para "carregar anteriores").
// Vêm da mais nova para a mais antiga.
export async function buscarMensagens(chatId: string, antesDe?: string): Promise<Resultado<Mensagem[]>> {

    let consulta = getSupabaseBrowserClient()
        .from("mensagens")
        .select("*, downloads(baixado_em)")
        .eq("chat_id", chatId)
        .order("created_at", { ascending: false })
        .limit(MENSAGENS_POR_VEZ);

    if (antesDe) {
        consulta = consulta.lt("created_at", antesDe);
    }

    const { data, error } = await consulta;
    if (error) return falha(error);

    // A regra de acesso de downloads só devolve a minha linha: se existe, eu já baixei
    return sucesso(data.map(({ downloads, ...linha }) => ({
        ...comoMensagem(linha),
        meu_download_em: downloads[0]?.baixado_em ?? null,
    })));

}

export async function enviarTexto(chatId: string, texto: string): Promise<Resultado<Mensagem>> {

    const { data, error } = await getSupabaseBrowserClient()
        .from("mensagens")
        .insert({ chat_id: chatId, tipo: "texto", texto })
        .select()
        .single();

    return error ? falha(error) : sucesso(comoMensagem(data));

}

// Sobe o arquivo para o servidor e cria a mensagem que aponta para ele
export async function enviarArquivo(chatId: string, arquivo: File): Promise<Resultado<Mensagem>> {

    const tipo = tipoDoArquivo(arquivo.type);

    if (!tipo) {
        return falha("Só dá para enviar imagem, vídeo ou áudio.");
    }

    if (arquivo.size > LIMITE_DO_ARQUIVO) {
        return falha("O arquivo passa de 50 MB.");
    }

    const supabase = getSupabaseBrowserClient();
    const id = novoId();
    const caminho = `${chatId}/${id}`; // a pasta é o chat: é assim que o Storage sabe quem pode ver

    const envio = await supabase.storage.from(BUCKET).upload(caminho, arquivo, { contentType: arquivo.type });

    if (envio.error) {
        return falha(`Não foi possível enviar o arquivo: ${envio.error.message}`);
    }

    const { data, error } = await supabase
        .from("mensagens")
        .insert({
            id,
            chat_id: chatId,
            tipo,
            arquivo_path: caminho,
            arquivo_nome: arquivo.name,
            arquivo_mime: arquivo.type,
            arquivo_tamanho: arquivo.size,
        })
        .select()
        .single();

    if (error) {
        // desfaz o envio para não deixar arquivo solto (se falhar, a limpeza das 30 horas pega)
        await supabase.storage.from(BUCKET).remove([caminho]);
        return falha(error);
    }

    return sucesso(comoMensagem(data));

}

// ===== Arquivos: baixar e tirar do servidor =====

// Busca o arquivo no servidor. O Storage só entrega para quem é do chat e dentro do prazo.
// noAvisos: no Avisos o arquivo dura 6 meses, então "o prazo acabou" não serve de explicação.
export async function baixarArquivo(mensagem: Mensagem, noAvisos = false): Promise<Resultado<Blob>> {

    if (!mensagem.arquivo_path) {
        return falha("Este arquivo não está mais no servidor.");
    }

    const { data, error } = await getSupabaseBrowserClient().storage.from(BUCKET).download(mensagem.arquivo_path);

    if (error || !data) {
        return falha(estaVencido(mensagem, noAvisos) ? "O prazo para baixar acabou." : "Não foi possível baixar. Tente de novo.");
    }

    return sucesso(new Blob([data], { type: mensagem.arquivo_mime ?? data.type }));

}

// O destinatário já salvou o arquivo. O banco registra o download e diz se TODOS já baixaram;
// só então o arquivo sai do servidor (em chat a dois, quem recebe é um só, então sai na hora).
// Se a limpeza falhar, ainda devolvemos sucesso: a limpeza de hora em hora termina o serviço.
export async function concluirDownload(mensagem: Mensagem): Promise<Resultado<{ todosBaixaram: boolean }>> {

    const supabase = getSupabaseBrowserClient();

    const { data: todosBaixaram, error } = await supabase.rpc("confirmar_download", { id_mensagem: mensagem.id });
    if (error) {
        return falha(error);
    }

    if (todosBaixaram && mensagem.arquivo_path) {
        const remocao = await supabase.storage.from(BUCKET).remove([mensagem.arquivo_path]);
        if (!remocao.error) {
            await supabase.rpc("marcar_arquivos_baixados", { ids: [mensagem.id] });
        }
    }

    return sucesso({ todosBaixaram });

}

// Link de 1 hora para ver o arquivo sem baixar (o Avisos mostra o arquivo direto na conversa)
export async function linkDoArquivo(mensagem: Mensagem): Promise<Resultado<string>> {

    if (!mensagem.arquivo_path) {
        return falha("Este arquivo não está mais no servidor.");
    }

    const { data, error } = await getSupabaseBrowserClient().storage.from(BUCKET).createSignedUrl(mensagem.arquivo_path, 3600);
    return error ? falha(error) : sucesso(data.signedUrl);

}

// Salva o arquivo na pasta Downloads do computador (é o navegador que escolhe a pasta)
export function salvarNoComputador(arquivo: Blob, nome: string) {
    const endereco = URL.createObjectURL(arquivo);
    const link = document.createElement("a");
    link.href = endereco;
    link.download = nome;
    document.body.appendChild(link);
    link.click();
    link.remove();
    // dá tempo do navegador começar a salvar antes de liberar a memória
    setTimeout(() => URL.revokeObjectURL(endereco), 60_000);
}

// ===== Situação do arquivo =====

export function estaVencido(mensagem: Mensagem, noAvisos = false, agora = Date.now()): boolean {
    return agora >= prazoDoArquivo(mensagem.created_at, noAvisos);
}

export function estadoDoArquivo(mensagem: Mensagem, noAvisos = false, agora = Date.now()): EstadoDoArquivo {
    if (mensagem.baixado_em) return "baixado";
    if (mensagem.expirado_em || !mensagem.arquivo_path || estaVencido(mensagem, noAvisos, agora)) return "expirado";
    return "disponivel";
}

// Quantas horas faltam para o prazo acabar (arredondado para cima: "falta menos de 1 h" vira 1)
export function horasRestantes(mensagem: Mensagem, agora = Date.now()): number {
    return horasAte(prazoDoArquivo(mensagem.created_at, false), agora);
}

// Até quando o arquivo do Avisos fica disponível, como dd/mm/aaaa
export function disponivelAte(mensagem: Mensagem): string {
    return new Date(prazoDoArquivo(mensagem.created_at, true)).toLocaleDateString("pt-BR");
}

// ===== Tempo real =====

// Avisa quando uma mensagem deste chat é criada ou alterada (baixada, expirada).
// Devolve uma função que para de ouvir (chamada quando a página fecha).
export function ouvirMensagens(chatId: string, aoMudar: (mensagem: Mensagem) => void): () => void {

    const supabase = getSupabaseBrowserClient();
    const filtro = { schema: "public", table: "mensagens", filter: `chat_id=eq.${chatId}` };

    // nome único por chamada para não colidir no modo de desenvolvimento do React
    const canal = supabase
        .channel(`chat:${chatId}:${Math.random().toString(36).slice(2)}`)
        .on("postgres_changes", { event: "INSERT", ...filtro }, (evento) => aoMudar(comoMensagem(evento.new as Tables<"mensagens">)))
        .on("postgres_changes", { event: "UPDATE", ...filtro }, (evento) => aoMudar(comoMensagem(evento.new as Tables<"mensagens">)))
        .subscribe();

    return () => { supabase.removeChannel(canal); };

}

// Avisa quando chega mensagem nova em qualquer conversa minha (o banco só envia as que eu posso ver)
export function ouvirTodasAsConversas(aoChegar: () => void): () => void {

    const supabase = getSupabaseBrowserClient();

    const canal = supabase
        .channel(`conversas:${Math.random().toString(36).slice(2)}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "mensagens" }, () => aoChegar())
        .subscribe();

    return () => { supabase.removeChannel(canal); };

}

// ===== Formatação =====

export function tipoDoArquivo(mime: string): TipoArquivo | null {
    if (mime.startsWith("image/")) return "imagem";
    if (mime.startsWith("video/")) return "video";
    if (mime.startsWith("audio/")) return "audio";
    return null;
}

export function rotuloDoTipo(tipo: TipoMensagem): string {
    const rotulos: Record<TipoMensagem, string> = { texto: "Texto", imagem: "Imagem", video: "Vídeo", audio: "Áudio", sistema: "Mensagem do grupo" };
    return rotulos[tipo];
}

export function tamanho(bytes: number | null): string {
    if (!bytes) return "";
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

export function hora(iso: string): string {
    return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export function dataEHora(iso: string): string {
    return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

// Id novo para a mensagem. crypto.randomUUID só existe em https ou localhost;
// pelo IP da rede (http://192.168...) usa o plano B, que gera o mesmo formato.
export function novoId(): string {
    if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
