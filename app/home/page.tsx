import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "../lib/supabase/server-client";
import { nomeDe } from "../lib/contatos";
import Contatos from "./Contatos";
import Conversas from "./Conversas";
import VigiaDaSessao from "./VigiaDaSessao";
import styles from "./home.module.css";

// O topo (layout.tsx) sai pronto na hora; a parte que depende do usuário logado
// lê os cookies, então carrega dentro do Suspense (exigência do cacheComponents)
export default function Home() {
  return (
    <Suspense fallback={<p className={styles.aviso}>Carregando...</p>}>
      <Inicio />
    </Suspense>
  );
}

async function Inicio() {

  const supabase = await createSupabaseServerClient();

  // getClaims lê quem está logado direto do token, sem chamar o servidor do Supabase
  const { data: sessao } = await supabase.auth.getClaims();
  const meuId = sessao?.claims.sub;

  if (!meuId) {
    redirect("/login");
  }

  // o nome vem de perfis (que só o painel altera), não do que a pessoa digitou no cadastro
  const { data: perfil } = await supabase.from("perfis").select("login, email").eq("id", meuId).maybeSingle();
  const nome = perfil ? nomeDe(perfil) : sessao.claims.email;

  return (
    <>
      <VigiaDaSessao meuId={meuId} />
      <h1 className={styles.saudacao}>Olá, {nome}!</h1>
      <Contatos />
      <Conversas meuId={meuId} />
    </>
  );
}
