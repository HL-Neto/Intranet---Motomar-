import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { createSupabaseServerClient } from "../../../lib/supabase/server-client";
import Conversa from "./Conversa";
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

  // Só devolve dados se eu for um dos dois do chat; id inválido ou chat de outros vira 404
  const { data, error } = await supabase.rpc("info_chat", { id_chat: id });
  const outro = data?.[0];

  if (error || !outro) {
    notFound();
  }

  return (
    <>
      <VigiaDaSessao meuId={meuId} />
      <Conversa chatId={id} meuId={meuId} outro={outro} />
    </>
  );

}
