// A coluna da esquerda: quem está logado (para o menu) e a barra com a lista de conversas.
// Também liga o vigia da sessão, uma vez só para toda a área logada.
import BarraLateral from "./BarraLateral";
import VigiaDaSessao from "../VigiaDaSessao";
import { lerSessao } from "../sessao";
import styles from "./coluna.module.css";

export default async function Coluna() {

    const { meuId, nome, email } = await lerSessao();

    return (
        <>
            <VigiaDaSessao meuId={meuId} />
            <BarraLateral meuId={meuId} nome={nome} email={email} />
        </>
    );

}

// Enquanto a sessão carrega: a faixa preta e algumas linhas cinza no lugar das conversas
export function ColunaCarregando() {
    return (
        <div className={styles.barra} aria-busy="true">
            <div className={styles.topo}>
                <span className={styles.marca}>Intranet Motomar</span>
            </div>
            <ul className={styles.esqueleto} aria-label="Carregando conversas">
                {[0, 1, 2, 3, 4].map((i) => (
                    <li key={i}><span /><span /></li>
                ))}
            </ul>
        </div>
    );
}
