import { Suspense } from "react";
import { lerSessao } from "./sessao";
import styles from "./home.module.css";

// A tela à direita quando nenhuma conversa está aberta (no celular, /home mostra só a lista).
// O nome vem da sessão, que lê os cookies: por isso fica dentro do Suspense (exigência do cacheComponents).
export default function Home() {
  return (
    <section className={styles.boasVindas}>
      <div className={styles.cena} aria-hidden="true">
        <span className={styles.recebida} />
        <span className={styles.enviada} />
      </div>
      <Suspense fallback={<h1 className={styles.saudacao}>Olá!</h1>}>
        <Saudacao />
      </Suspense>
      <p className={styles.convite}>Escolha uma conversa na lista ou toque em ✎ para começar uma.</p>
      <p className={styles.rodape}>Arquivos ficam no servidor até serem baixados, por no máximo 30 horas.</p>
    </section>
  );
}

async function Saudacao() {
  const { nome } = await lerSessao();
  return <h1 className={styles.saudacao}>Olá, {nome}!</h1>;
}
