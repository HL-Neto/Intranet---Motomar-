import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { createSupabaseServerClient } from "../../../lib/supabase/server-client";
import Conversa from "./Conversa";
import type { DadosDaConversa, InfoGrupo } from "../../../lib/grupos";
import VigiaDaSessao from "../../VigiaDaSessao";
import styles from "./chat.module.css";

// O id do chat e a sessão só existem na hora do pedido, então tudo carrega dentro do Suspense
export default function PaginaChat({ params }: PageProps<"/home/chat/[id]">) {
  return (
    <Suspense fallback={<p className={styles.aviso}>Carregando conversa...</p>}>
      <ChatCarregado params={params} />
    </Suspense>
  );
}

async function ChatCarregado({ params }: { params: Promise<{ id: string }> }) {

  const { id } = await params;
  const supabase = await createSupabaseServerClient();

  const { data: sessao } = await supabase.auth.getClaims();
  const meuId = sessao?.claims.sub;

  if (!meuId) {
    redirect("/login");
  }

  // Grupo, setor ou Avisos: só devolve linha se eu for membro
  const { data: dadosDoGrupo, error: erroDoGrupo } = await supabase.rpc("info_grupo", { id_chat: id });
  const grupo = dadosDoGrupo?.[0];

  let dados: DadosDaConversa;

  if (!erroDoGrupo && grupo) {
    dados = { tipo: "grupo", grupo: { ...grupo, tipo: grupo.tipo as InfoGrupo["tipo"] } };
  } else {
    // Chat a dois: só devolve dados se eu for um dos dois; id inválido ou chat de outros vira 404
    const { data, error } = await supabase.rpc("info_chat", { id_chat: id });
    const outro = data?.[0];

    if (error || !outro) {
      notFound();
    }

    dados = { tipo: "direto", outro };
  }

  return (
    <>
      <VigiaDaSessao meuId={meuId} />
      <Conversa chatId={id} meuId={meuId} dados={dados} />
    </>
  );

}
