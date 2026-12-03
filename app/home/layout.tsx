import { Suspense } from "react";
import ProvedorDeConversas from "./ProvedorDeConversas";
import ProvedorDePaineis from "./ProvedorDePaineis";
import Coluna, { ColunaCarregando } from "./coluna/Coluna";
import styles from "./moldura.module.css";

// Moldura de todas as páginas de quem está logado: a lista de conversas à esquerda fica montada
// enquanto se navega, e a página aberta (boas-vindas ou conversa) entra à direita.
// A coluna lê os cookies (quem está logado), então carrega dentro do Suspense (exigência do cacheComponents).
// Os provedores guardam a lista de conversas e os painéis abertos para as duas colunas.
export default function LayoutLogado({ children }: LayoutProps<"/home">) {
  return (
    <ProvedorDePaineis>
      <ProvedorDeConversas>
        <div className={styles.moldura}>

          <div className={styles.coluna}>
            <Suspense fallback={<ColunaCarregando />}>
              <Coluna />
            </Suspense>
          </div>

          <main className={styles.principal}>{children}</main>

        </div>
      </ProvedorDeConversas>
    </ProvedorDePaineis>
  );
}
