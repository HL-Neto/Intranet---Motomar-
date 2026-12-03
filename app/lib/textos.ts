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
