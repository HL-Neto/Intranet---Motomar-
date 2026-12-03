import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createSupabaseServerClient } from "../../../lib/supabase/server-client";
import Conversa from "./Conversa";
import type { DadosDaConversa, InfoGrupo } from "../../../lib/grupos";
import { lerSessao } from "../../sessao";
import styles from "./chat.module.css";

// O id do chat e a sessão só existem na hora do pedido, então tudo carrega dentro do Suspense.
// data-conversa: no celular, a moldura mostra a conversa (e esconde a lista) enquanto ela existe.
export default function PaginaChat({ params }: PageProps<"/home/chat/[id]">) {
  return (
    <Suspense fallback={<div className={styles.carregandoConversa} data-conversa><p className={styles.aviso}>Carregando conversa...</p></div>}>
      <ChatCarregado params={params} />
    </Suspense>
  );
}

async function ChatCarregado({ params }: { params: Promise<{ id: string }> }) {

  const { id } = await params;
  const { meuId } = await lerSessao();
  const supabase = await createSupabaseServerClient();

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

  // key: trocar de conversa monta tudo de novo (mensagens, rascunho e painel não passam de uma para outra)
  return <Conversa key={id} chatId={id} meuId={meuId} dados={dados} />;

}
