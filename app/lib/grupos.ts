// Tudo o que as telas de grupo pedem ao banco. As regras (quem pode o quê) ficam no banco;
// aqui só chamamos as funções e devolvemos o resultado num formato simples.
import type { Outro, TipoChat } from "./chat";
import { falha, sucesso, type Resultado } from "./erros";
import { getSupabaseBrowserClient } from "./supabase/browser-client";
import type { Database } from "./supabase/database.types";

// Dados de um grupo, setor ou Avisos (função info_grupo do banco).
// responsavel: nome de quem escreve no Avisos; vazio nos outros.
export type InfoGrupo = Omit<Database["public"]["Functions"]["info_grupo"]["Returns"][number], "tipo"> & {
    tipo: Exclude<TipoChat, "direto">;
};

// Uma pessoa do grupo (função listar_membros do banco)
export type Membro = Database["public"]["Functions"]["listar_membros"]["Returns"][number];

// O que a tela da conversa precisa saber: a outra pessoa (chat a dois) ou os dados do grupo
export type DadosDaConversa =
    | { tipo: "direto"; outro: Outro }
    | { tipo: "grupo"; grupo: InfoGrupo };

// Vem vazio quando a conversa não é grupo ou eu não faço parte dela
export async function buscarInfoGrupo(chatId: string): Promise<Resultado<InfoGrupo | null>> {
    const { data, error } = await getSupabaseBrowserClient().rpc("info_grupo", { id_chat: chatId });
    return error ? falha(error) : sucesso((data[0] as InfoGrupo | undefined) ?? null);
}

// Admins primeiro, depois por ordem de entrada
export async function listarMembros(chatId: string): Promise<Resultado<Membro[]>> {
    const { data, error } = await getSupabaseBrowserClient().rpc("listar_membros", { id_chat: chatId });
    return error ? falha(error) : sucesso(data);
}

// Devolve o id do chat novo. Quem cria vira admin.
export async function criarGrupo(nome: string, membros: string[]): Promise<Resultado<string>> {
    const { data, error } = await getSupabaseBrowserClient().rpc("criar_grupo", { nome_do_grupo: nome, membros });
    return error ? falha(error) : sucesso(data);
}

export async function adicionarMembros(chatId: string, membros: string[]): Promise<Resultado<null>> {
    const { error } = await getSupabaseBrowserClient().rpc("adicionar_membros", { id_chat: chatId, membros });
    return error ? falha(error) : sucesso(null);
}

export async function removerMembro(chatId: string, usuario: string): Promise<Resultado<null>> {
    const { error } = await getSupabaseBrowserClient().rpc("remover_membro", { id_chat: chatId, usuario });
    return error ? falha(error) : sucesso(null);
}

export async function sairDoGrupo(chatId: string): Promise<Resultado<null>> {
    const { error } = await getSupabaseBrowserClient().rpc("sair_do_grupo", { id_chat: chatId });
    return error ? falha(error) : sucesso(null);
}

export async function definirAdmin(chatId: string, usuario: string, eAdmin: boolean): Promise<Resultado<null>> {
    const { error } = await getSupabaseBrowserClient().rpc("definir_admin", { id_chat: chatId, usuario, e_admin: eAdmin });
    return error ? falha(error) : sucesso(null);
}

export async function renomearGrupo(chatId: string, nome: string): Promise<Resultado<null>> {
    const { error } = await getSupabaseBrowserClient().rpc("renomear_grupo", { id_chat: chatId, novo_nome: nome });
    return error ? falha(error) : sucesso(null);
}

export async function definirSoAdminsEnviam(chatId: string, ligado: boolean): Promise<Resultado<null>> {
    const { error } = await getSupabaseBrowserClient().rpc("definir_so_admins_enviam", { id_chat: chatId, ligado });
    return error ? falha(error) : sucesso(null);
}

// Só esconde o campo de escrever; quem barra de verdade é o banco
export function possoEnviar(grupo: InfoGrupo): boolean {
    return !grupo.so_admins_enviam || grupo.sou_admin;
}
