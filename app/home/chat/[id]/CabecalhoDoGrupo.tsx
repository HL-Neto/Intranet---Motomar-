// Topo da conversa em grupo: voltar, nome do grupo, resumo de quem participa
// e o botão que abre os dados do grupo.
import Image from "next/image";
import Link from "next/link";
import styles from "./chat.module.css";
import type { InfoGrupo } from "../../../lib/grupos";

type Props = {
    grupo: InfoGrupo;
    resumo: string;
    aoAbrirDados: () => void;
};

export default function CabecalhoDoGrupo({ grupo, resumo, aoAbrirDados }: Props) {
    return (

        <header className={styles.cabecalho}>

            <Link href="/home" className={styles.voltar} aria-label="Voltar para o início">
                <Image src="/icones/seta-voltar.svg" alt="" width={20} height={20} />
            </Link>

            <span className={styles.avatar} aria-hidden="true">{grupo.nome.charAt(0).toUpperCase()}</span>

            <div className={styles.quem}>
                <h1>{grupo.nome}</h1>
                <span className={styles.resumo}>{resumo}</span>
            </div>

            <button type="button" className={styles.dadosDoGrupo} onClick={aoAbrirDados}>
                dados do grupo
            </button>

        </header>

    );
}
