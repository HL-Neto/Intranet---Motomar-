import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { Database } from "./database.types";

function getEnvironmentVariables() {

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
        throw new Error(
            "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY"
        );
    }

    return { supabaseUrl, supabaseAnonKey };

}

export async function createSupabaseServerClient() {

    const { supabaseUrl, supabaseAnonKey } = getEnvironmentVariables();

    // O Supabase lê a hora atual (validade da sessão) e chama a rede, então tudo
    // que usa este cliente só pode rodar na hora do pedido, nunca no pré-render
    await connection();

    const cookieStore = await cookies();

    return createServerClient<Database>(supabaseUrl, supabaseAnonKey, {

        cookies: {

            getAll() {
                return cookieStore.getAll();
            },

            setAll(cookiesToSet) {
                try {
                    cookiesToSet.forEach(({ name, value, options }) =>
                        cookieStore.set(name, value, options)
                    );
                } catch {
                    // Server Components não podem gravar cookies; esse erro é esperado
                    // ali e pode ser ignorado. A sessão é renovada em Server Actions,
                    // Route Handlers ou no proxy.
                }
            },

        },

    });

}
