// Frases e buscas do chat em grupo. Sem imports, para o Node rodar os testes direto.

// Quem está no grupo, para o topo da conversa: até 3 nomes aparecem todos
export function resumoDosMembros(nomes: string[]): string {
    if (nomes.length === 0) return "Só você";
    if (nomes.length === 1) return nomes[0];
    if (nomes.length === 2) return `${nomes[0]} e ${nomes[1]}`;
    if (nomes.length === 3) return `${nomes[0]}, ${nomes[1]} e ${nomes[2]}`;
    return `${nomes[0]}, ${nomes[1]} e mais ${nomes.length - 2}`;
}

// Quem escreveu a mensagem, para o balão do grupo. Autor nulo = a conta foi apagada pelo painel
// (a mensagem fica). Nome ainda não carregado aparece vazio por um instante.
export function nomeDoAutor(autorId: string | null, nomes: Record<string, string>): string {
    if (autorId === null) return "Conta removida";
    return nomes[autorId] ?? "";
}

// Quantos já baixaram o arquivo que eu enviei, e quanto tempo falta
export function andamentoDoEnvio(baixados: number, destinatarios: number, horas: number): string {
    const verbo = baixados === 1 ? "baixou" : "baixaram";
    const restante = horas === 1 ? "restante" : "restantes";
    return `${baixados} de ${destinatarios} ${verbo} · ${horas} h ${restante}`;
}

// Tira maiúsculas, acentos e espaços das pontas
function simplificar(texto: string): string {
    return texto.trim().toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

// A pessoa aparece na busca? Compara login e email; busca vazia mostra todos
export function combinaComBusca(pessoa: { login: string | null; email: string | null }, termo: string): boolean {
    const busca = simplificar(termo);
    if (!busca) return true;
    return simplificar(pessoa.login ?? "").includes(busca) || simplificar(pessoa.email ?? "").includes(busca);
}

// O que a lista de conversas mostra embaixo do nome: a última mensagem, com quem escreveu
// ("Você: ok", "Ana: bom dia" nos grupos) ou o ícone do arquivo. Mensagem de sistema vai como está.
const ARQUIVOS: Record<string, string> = { imagem: "📷 Imagem", video: "🎥 Vídeo", audio: "🎤 Áudio" };

export function previaDaConversa(c: {
    tipo: string;
    ultima_tipo: string | null;
    ultima_texto: string | null;
    ultima_minha: boolean;
    ultima_autor: string | null;
}): string {
    if (!c.ultima_tipo) return "";
    if (c.ultima_tipo === "sistema") return c.ultima_texto ?? "";

    const conteudo = ARQUIVOS[c.ultima_tipo] ?? c.ultima_texto ?? "";

    if (c.ultima_minha) return `Você: ${conteudo}`;
    // no chat a dois só existe a outra pessoa: o nome já está no título
    if (c.tipo !== "direto" && c.ultima_autor) return `${c.ultima_autor}: ${conteudo}`;
    return conteudo;
}

// Soma das não lidas, sem a conversa que está aberta (essa a pessoa já está lendo)
export function totalDeNaoLidas(conversas: { chat_id: string; nao_lidas: number }[], aberta: string | null): number {
    return conversas.reduce((total, c) => (c.chat_id === aberta ? total : total + c.nao_lidas), 0);
}

export function tituloDaAba(total: number): string {
    return total > 0 ? `(${total}) Intranet` : "Intranet";
}
