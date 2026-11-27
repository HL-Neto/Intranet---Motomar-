import Link from "next/link";
import { sair } from "./actions";
import styles from "./layout.module.css";

// Moldura de todas as páginas de quem está logado (home e chat): topo com o nome e o botão de sair
export default function LayoutLogado({ children }: LayoutProps<"/home">) {
  return (
    <div className={styles.container}>

      <header className={styles.topo}>
        <Link href="/home" className={styles.marca}>Intranet Motomar</Link>
        <form action={sair}>
          <button type="submit" className={styles.sair}>sair</button>
        </form>
      </header>

      <main className={styles.conteudo}>{children}</main>

    </div>
  );
}
