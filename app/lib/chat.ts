// Tudo o que o chat pede ao banco e ao Storage, mais as regras de exibição dos arquivos.
//
// Regras dos arquivos (imagem, vídeo, áudio):
//   * quem recebe só vê o arquivo depois de baixar para o computador (pasta Downloads)
//   * ao baixar, o arquivo é apagado do servidor
//   * se ninguém baixar em 30 horas, o servidor apaga sozinho; aí só reenviando
//   * nada fica guardado no navegador: depois de fechar a página, o arquivo está só no computador
import { falha, sucesso, type Resultado } from "./erros";
import { getSupabaseBrowserClient } from "./supabase/browser-client";
import type { Database, Tables } from "./supabase/database.types";

// ===== Tipos =====

export type TipoMensagem = "texto" | "imagem" | "video" | "audio";
export type TipoArquivo = Exclude<TipoMensagem, "texto">;

// Uma mensagem como vem do banco, mas com "tipo" restrito aos quatro valores possíveis
export type Mensagem = Omit<Tables<"mensagens">, "tipo"> & { tipo: TipoMensagem };

// A outra pessoa do chat (função info_chat do banco)
export type Outro = Database["public"]["Functions"]["info_chat"]["Returns"][number];

// Uma linha da lista de conversas (função listar_conversas do banco)
export type ItemConversa = Database["public"]["Functions"]["listar_conversas"]["Returns"][number];

// Situação do arquivo de uma mensagem
//   disponivel = está no servidor esperando o destinatário baixar
//   baixado    = o destinatário baixou (saiu do servidor)
//   expirado   = passou de 30 horas sem ninguém baixar (saiu do servidor)
export type EstadoDoArquivo = "disponivel" | "baixado" | "expirado";

// ===== Regras =====

export const BUCKET = "chat-arquivos";
export const MENSAGENS_POR_VEZ = 50;
export const LIMITE_DO_ARQUIVO = 50 * 1024 * 1024; // 50 MB, o mesmo limite do bucket
export const HORAS_PARA_BAIXAR = 30;              // o mesmo prazo do banco

const UMA_HORA = 60 * 60 * 1000;

// O banco devolve "tipo" como texto qualquer; aqui dizemos ao TypeScript que é um dos quatro
function comoMensagem(linha: Tables<"mensagens">): Mensagem {
    return linha as Mensagem;
}

// ===== Conversas =====

export async function listarConversas(): Promise<Resultado<ItemConversa[]>> {
    const { data, error } = await getSupabaseBrowserClient().rpc("listar_conversas");
    return error ? falha(error) : sucesso(data);
}

// ===== Mensagens =====

// As mais recentes; com "antesDe", as que vêm antes dessa data (para "carregar anteriores").
// Vêm da mais nova para a mais antiga.
export async function buscarMensagens(chatId: string, antesDe?: string): Promise<Resultado<Mensagem[]>> {

    let consulta = getSupabaseBrowserClient()
        .from("mensagens")
        .select("*")
        .eq("chat_id", chatId)
        .order("created_at", { ascending: false })
        .limit(MENSAGENS_POR_VEZ);

    if (antesDe) {
        consulta = consulta.lt("created_at", antesDe);
    }

    const { data, error } = await consulta;
    return error ? falha(error) : sucesso(data.map(comoMensagem));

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

// Busca o arquivo no servidor. O Storage só entrega para quem é do chat e dentro das 30 horas.
export async function baixarArquivo(mensagem: Mensagem): Promise<Resultado<Blob>> {

    if (!mensagem.arquivo_path) {
        return falha("Este arquivo não está mais no servidor.");
    }

    const { data, error } = await getSupabaseBrowserClient().storage.from(BUCKET).download(mensagem.arquivo_path);

    if (error || !data) {
        return falha(estaVencido(mensagem) ? "O prazo para baixar acabou." : "Não foi possível baixar. Tente de novo.");
    }

    return sucesso(new Blob([data], { type: mensagem.arquivo_mime ?? data.type }));

}

// O destinatário já salvou o arquivo: apaga do servidor e marca a mensagem como baixada.
// Se der errado, o arquivo fica no servidor até a limpeza das 30 horas.
export async function concluirDownload(mensagem: Mensagem): Promise<Resultado<null>> {

    if (!mensagem.arquivo_path) {
        return sucesso(null);
    }

    const supabase = getSupabaseBrowserClient();

    const remocao = await supabase.storage.from(BUCKET).remove([mensagem.arquivo_path]);
    if (remocao.error) {
        return falha(remocao.error);
    }

    const { error } = await supabase.rpc("confirmar_download", { id_mensagem: mensagem.id });
    return error ? falha(error) : sucesso(null);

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

export function estaVencido(mensagem: Mensagem, agora = Date.now()): boolean {
    return agora - Date.parse(mensagem.created_at) >= HORAS_PARA_BAIXAR * UMA_HORA;
}

export function estadoDoArquivo(mensagem: Mensagem, agora = Date.now()): EstadoDoArquivo {
    if (mensagem.baixado_em) return "baixado";
    if (mensagem.expirado_em || !mensagem.arquivo_path || estaVencido(mensagem, agora)) return "expirado";
    return "disponivel";
}

// Quantas horas faltam para o prazo acabar (arredondado para cima: "falta menos de 1 h" vira 1)
export function horasRestantes(mensagem: Mensagem, agora = Date.now()): number {
    const fim = Date.parse(mensagem.created_at) + HORAS_PARA_BAIXAR * UMA_HORA;
    return Math.max(0, Math.ceil((fim - agora) / UMA_HORA));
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
    const rotulos: Record<TipoMensagem, string> = { texto: "Texto", imagem: "Imagem", video: "Vídeo", audio: "Áudio" };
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
