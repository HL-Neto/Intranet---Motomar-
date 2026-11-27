"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "../lib/supabase/server-client";

// Encerra a sessão deste aparelho (os outros continuam logados), apaga os cookies e volta para o login
export async function sair() {

    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut({ scope: "local" });

    redirect("/login");

}
