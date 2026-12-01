// Os usuários cadastrados (tabela perfis), para escolher quem entra num grupo e mostrar nomes.
import { nomeDe } from "./contatos";
import { falha, sucesso, type Resultado } from "./erros";
import { getSupabaseBrowserClient } from "./supabase/browser-client";
import type { Tables } from "./supabase/database.types";

export type Perfil = Pick<Tables<"perfis">, "id" | "login" | "email">;

// Todos os usuários, em ordem de login
export async function listarPerfis(): Promise<Resultado<Perfil[]>> {
    const { data, error } = await getSupabaseBrowserClient()
        .from("perfis")
        .select("id, login, email")
        .order("login");
    return error ? falha(error) : sucesso(data);
}

// id da pessoa -> nome para mostrar (login, ou email, ou "Sem nome")
export async function buscarNomes(ids: string[]): Promise<Resultado<Record<string, string>>> {
    const { data, error } = await getSupabaseBrowserClient()
        .from("perfis")
        .select("id, login, email")
        .in("id", ids);

    if (error) return falha(error);

    const nomes: Record<string, string> = {};
    for (const pessoa of data) {
        nomes[pessoa.id] = nomeDe(pessoa);
    }
    return sucesso(nomes);
}
