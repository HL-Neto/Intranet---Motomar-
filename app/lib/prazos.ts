// Quanto tempo um arquivo do chat fica no servidor. Sem imports, para o Node rodar os testes direto.

// anda junto com pode_baixar_arquivo() e arquivos_vencidos() no banco
export const HORAS_PARA_BAIXAR = 30;

// anda junto com pode_baixar_arquivo() e arquivos_vencidos() no banco
export const MESES_NO_AVISOS = 6;

const UMA_HORA = 60 * 60 * 1000;

// Soma meses em UTC, como o Supabase. Se o dia não existe no mês de chegada
// (31 de agosto + 6 meses), para no último dia do mês, como o Postgres faz.
export function somarMeses(data: Date, meses: number): Date {
    const resultado = new Date(data);
    const dia = resultado.getUTCDate();
    resultado.setUTCDate(1);
    resultado.setUTCMonth(resultado.getUTCMonth() + meses);
    const ultimoDia = new Date(Date.UTC(resultado.getUTCFullYear(), resultado.getUTCMonth() + 1, 0)).getUTCDate();
    resultado.setUTCDate(Math.min(dia, ultimoDia));
    return resultado;
}

// Quando o arquivo vence, em milissegundos: 30 horas depois do envio, ou 6 meses no Avisos
export function prazoDoArquivo(criadoEm: string, noAvisos: boolean): number {
    const envio = new Date(criadoEm);
    if (noAvisos) return somarMeses(envio, MESES_NO_AVISOS).getTime();
    return envio.getTime() + HORAS_PARA_BAIXAR * UMA_HORA;
}

// Horas que faltam até o prazo (para cima: "falta menos de 1 h" vira 1); nunca negativo
export function horasAte(prazo: number, agora: number): number {
    return Math.max(0, Math.ceil((prazo - agora) / UMA_HORA));
}
