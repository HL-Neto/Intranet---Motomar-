"use client";

// O login fica nos cookies, que são os mesmos para todas as abas do navegador.
// Se outra aba entrar com outra conta (ou sair), esta aba continuaria mostrando a pessoa antiga,
// mas falando com o banco como a nova: as mensagens sairiam em nome da conta errada.
// Este componente percebe a troca e recarrega a home, que volta com a conta certa (ou vai para o login).
import { useEffect } from "react";
import { getSupabaseBrowserClient } from "../lib/supabase/browser-client";

export default function VigiaDaSessao({ meuId }: { meuId: string }) {

    useEffect(() => {

        const supabase = getSupabaseBrowserClient();

        function recarregar() {
            window.location.replace("/home");
        }

        // Outra aba entrou com outra conta ou saiu (o Supabase avisa as abas abertas)
        const { data } = supabase.auth.onAuthStateChange((evento, sessao) => {
            if (evento === "SIGNED_OUT" || (sessao && sessao.user.id !== meuId)) {
                recarregar();
            }
        });

        // Ao voltar para esta aba, confere os cookies de novo
        // (cobre o botão "sair", que roda no servidor e não avisa as outras abas)
        async function aoVoltarParaAba() {
            if (document.visibilityState !== "visible") return;
            const { data: atual } = await supabase.auth.getSession();
            if (atual.session?.user.id !== meuId) {
                recarregar();
            }
        }

        document.addEventListener("visibilitychange", aoVoltarParaAba);

        return () => {
            data.subscription.unsubscribe();
            document.removeEventListener("visibilitychange", aoVoltarParaAba);
        };

    }, [meuId]);

    return null;

}
