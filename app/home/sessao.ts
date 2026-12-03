// Quem está logado, para as partes do servidor da área logada (coluna, boas-vindas, conversa).
// O cache do React faz a coluna e a página do mesmo pedido lerem a sessão e o perfil uma vez só.
import { cache } from "react";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "../lib/supabase/server-client";
import { nomeDe } from "../lib/contatos";

export const lerSessao = cache(async () => {

    const supabase = await createSupabaseServerClient();

    // getClaims lê quem está logado direto do token, sem chamar o servidor do Supabase
    const { data: sessao } = await supabase.auth.getClaims();
    const meuId = sessao?.claims.sub;

    if (!meuId) {
        redirect("/login");
    }

    // o nome vem de perfis (que só o painel altera), não do que a pessoa digitou no cadastro
    const { data: perfil } = await supabase.from("perfis").select("login, email").eq("id", meuId).maybeSingle();
    const emailDoToken = typeof sessao.claims.email === "string" ? sessao.claims.email : null;

    return {
        meuId,
        nome: perfil ? nomeDe(perfil) : (emailDoToken ?? "Sem nome"),
        email: perfil?.email ?? emailDoToken,
    };

});
