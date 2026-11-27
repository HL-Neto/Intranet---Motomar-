// Resultado de qualquer operação com o banco: ou deu certo (ok: true, com os dados)
// ou deu errado (ok: false, com a frase de erro para o usuário).
//
// Quem chama faz:
//     const resultado = await listarContatos();
//     if (!resultado.ok) { mostrar(resultado.erro); return; }
//     usar(resultado.dados);   // aqui o TypeScript já sabe que os dados existem
export type Resultado<T> =
    | { ok: true; dados: T }
    | { ok: false; erro: string; codigo: string };

export function sucesso<T>(dados: T): Resultado<T> {
    return { ok: true, dados };
}

// "erro" pode ser o erro do Supabase (que tem .message) ou uma frase pronta
export function falha<T = never>(erro: { message: string } | string): Resultado<T> {
    const codigo = typeof erro === "string" ? erro : erro.message;
    return { ok: false, erro: textoDoErro(codigo), codigo };
}

// As funções do banco avisam o erro com um código (raise exception 'contato_ja_existe').
// Aqui cada código vira uma frase para o usuário. Erro sem código conhecido aparece como veio.
const frases: Record<string, string> = {
    nao_logado: "Sua sessão expirou. Entre de novo.",
    usuario_nao_encontrado: "Nenhum usuário cadastrado com esse email.",
    contato_e_voce: "Esse é o seu próprio email.",
    contato_ja_existe: "Esse usuário já está nos seus contatos.",
    contato_nao_encontrado: "Esse contato não existe mais.",
    mensagem_nao_encontrada: "Essa mensagem não existe mais.",
    voce_enviou: "Você enviou este arquivo; só quem recebe precisa baixar.",
    sem_arquivo: "Essa mensagem não tem arquivo.",
};

export function textoDoErro(codigo: string): string {
    return frases[codigo] ?? codigo;
}
