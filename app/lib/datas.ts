// Datas da lista de conversas e da conversa, no fuso de quem está usando (o do navegador).
// Sem imports, para o Node rodar os testes direto. Os nomes dos dias e meses ficam escritos aqui
// (sem Intl) para o resultado ser o mesmo em qualquer máquina.

const DIAS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

const duas = (n: number) => String(n).padStart(2, "0");

// Quantos dias de calendário separam a data de hoje (0 = hoje, 1 = ontem...).
// Conta pela meia-noite de cada um, não por blocos de 24 horas.
function diasAtras(data: Date, agora: number): number {
    const hoje = new Date(agora);
    const inicioDeHoje = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()).getTime();
    const inicioDoDia = new Date(data.getFullYear(), data.getMonth(), data.getDate()).getTime();
    // Math.round: o horário de verão pode deixar um dia com 23 ou 25 horas
    return Math.round((inicioDeHoje - inicioDoDia) / 86_400_000);
}

// A hora ao lado da conversa na lista: "14:32", "Ontem", "segunda-feira", "28/11" ou "28/11/2025"
export function horaNaLista(iso: string, agora = Date.now()): string {
    const data = new Date(iso);
    const dias = diasAtras(data, agora);
    if (dias <= 0) return `${duas(data.getHours())}:${duas(data.getMinutes())}`;
    if (dias === 1) return "Ontem";
    if (dias < 7) return DIAS[data.getDay()];
    const diaEMes = `${duas(data.getDate())}/${duas(data.getMonth() + 1)}`;
    return data.getFullYear() === new Date(agora).getFullYear() ? diaEMes : `${diaEMes}/${data.getFullYear()}`;
}

// O separador de dia dentro da conversa: "Hoje", "Ontem", "segunda-feira", "28 de novembro" ou "28 de novembro de 2025"
export function rotuloDoDia(iso: string, agora = Date.now()): string {
    const data = new Date(iso);
    const dias = diasAtras(data, agora);
    if (dias <= 0) return "Hoje";
    if (dias === 1) return "Ontem";
    if (dias < 7) return DIAS[data.getDay()];
    const diaEMes = `${data.getDate()} de ${MESES[data.getMonth()]}`;
    return data.getFullYear() === new Date(agora).getFullYear() ? diaEMes : `${diaEMes} de ${data.getFullYear()}`;
}

export function mesmoDia(a: string, b: string): boolean {
    const x = new Date(a);
    const y = new Date(b);
    return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
}

// O que a sequência de balões precisa saber de cada mensagem
type Balao = { autor_id: string | null; tipo: string; created_at: string };

// Esta mensagem começa uma sequência nova? (aí o balão mostra o autor e a "ponta")
// Seguidas do mesmo autor, no mesmo dia, ficam juntas; mensagem de sistema sempre separa.
export function inicioDeSequencia(anterior: Balao | undefined, atual: Balao): boolean {
    if (!anterior) return true;
    if (anterior.tipo === "sistema" || atual.tipo === "sistema") return true;
    if (anterior.autor_id !== atual.autor_id) return true;
    return !mesmoDia(anterior.created_at, atual.created_at);
}
