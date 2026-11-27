// Tudo o que a tela de contatos pede ao banco. As regras (quem pode o quê) ficam no banco;
// aqui só chamamos as funções e devolvemos o resultado num formato simples.
import { falha, sucesso, type Resultado } from "./erros";
import { getSupabaseBrowserClient } from "./supabase/browser-client";
import type { Database } from "./supabase/database.types";

// Uma linha da lista de contatos (o formato vem da função listar_contatos do banco)
export type Contato = Database["public"]["Functions"]["listar_contatos"]["Returns"][number];

export async function listarContatos(): Promise<Resultado<Contato[]>> {
    const { data, error } = await getSupabaseBrowserClient().rpc("listar_contatos");
    return error ? falha(error) : sucesso(data);
}

// Devolve o id da linha criada em contatos
export async function adicionarContato(email: string): Promise<Resultado<string>> {
    const { data, error } = await getSupabaseBrowserClient().rpc("adicionar_contato", { email_contato: email.trim() });
    return error ? falha(error) : sucesso(data);
}

// Abre (ou cria, na primeira vez) o chat com um contato. Devolve o id do chat, que é o mesmo para os dois.
export async function abrirChat(idContato: string): Promise<Resultado<string>> {
    const { data, error } = await getSupabaseBrowserClient().rpc("abrir_chat", { id_contato: idContato });
    return error ? falha(error) : sucesso(data);
}

// Nome para mostrar: o login, ou o email se não tiver login
export function nomeDe(pessoa: { login: string | null; email: string | null }): string {
    return pessoa.login || pessoa.email || "Sem nome";
}
