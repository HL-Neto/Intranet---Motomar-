// Edge Function "limpar-arquivos" (roda na nuvem do Supabase, em Deno, não no Next.js).
//
// De hora em hora o pg_cron chama esta função (veja supabase/setup/agendar-limpeza.sql). Ela:
//   1. pergunta ao banco quais arquivos devem sair do Storage:
//      - vencidos: mais de 30 horas sem todos baixarem (fora do Avisos) ou 6 meses (no Avisos)
//      - baixados: todos os destinatários já baixaram, mas o arquivo ficou no servidor
//      - soltos: restos de envios que falharam no meio
//   2. apaga esses arquivos do Storage
//   3. marca as mensagens: as vencidas como expiradas (o app mostra "expirou, peça para
//      reenviar") e as baixadas como baixadas por todos
//
// Usa a chave service_role, que o Supabase entrega sozinho para toda Edge Function.
// Ela ignora as regras de segurança (RLS), por isso só existe aqui no servidor, nunca no navegador.
//
// Não recebe nenhum dado de quem chama: chamar a mais só repete a mesma limpeza.

import { createClient } from "jsr:@supabase/supabase-js@2";

type ArquivoVencido = {
    mensagem_id: string | null;
    caminho: string;
    motivo: "vencido" | "baixado" | "solto";
};

Deno.serve(async () => {

    const supabase = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // 1. o que deve sair do Storage: vencidos, baixados e soltos (no máximo 500 por vez; o resto fica para a próxima hora)
    const { data, error } = await supabase.rpc("arquivos_vencidos");

    if (error) {
        return Response.json({ erro: error.message }, { status: 500 });
    }

    const vencidos = (data ?? []) as ArquivoVencido[];

    if (vencidos.length === 0) {
        return Response.json({ apagados: 0, expirados: 0, baixados: 0 });
    }

    // 2. apaga do Storage (arquivo que já não existe não dá erro)
    const remocao = await supabase.storage
        .from("chat-arquivos")
        .remove(vencidos.map((v) => v.caminho));

    if (remocao.error) {
        return Response.json({ erro: remocao.error.message }, { status: 500 });
    }

    // 3. só depois de apagar, marca as mensagens (arquivos soltos não têm mensagem)
    const idsDe = (motivo: ArquivoVencido["motivo"]) =>
        vencidos
            .filter((v) => v.motivo === motivo)
            .map((v) => v.mensagem_id)
            .filter((id): id is string => id !== null);

    const expirados = idsDe("vencido");
    const baixados = idsDe("baixado");

    if (expirados.length > 0) {
        const marcacao = await supabase.rpc("marcar_arquivos_expirados", { ids: expirados });
        if (marcacao.error) {
            return Response.json({ erro: marcacao.error.message }, { status: 500 });
        }
    }

    if (baixados.length > 0) {
        const marcacao = await supabase.rpc("marcar_arquivos_baixados", { ids: baixados });
        if (marcacao.error) {
            return Response.json({ erro: marcacao.error.message }, { status: 500 });
        }
    }

    return Response.json({
        apagados: vencidos.length,
        expirados: expirados.length,
        baixados: baixados.length,
    });

});
