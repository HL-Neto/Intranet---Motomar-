// Topo da conversa (chat a dois, grupo, setor e Avisos): voltar para a lista (só no celular),
// avatar, nome e, embaixo, o email da pessoa ou quem participa do grupo.
// Tocar no nome (ou no ⓘ) abre o painel de dados.
import Link from "next/link";
import styles from "./chat.module.css";
import Avatar, { type TipoDeAvatar } from "../../Avatar";
import { IconeInfo, IconeVoltar } from "../../Icones";

type Props = {
    titulo: string;
    subtitulo: string;
    avatar: TipoDeAvatar;
    rotuloDosDados: string;   // "Dados do grupo" ou "Dados do contato"
    aoAbrirDados: () => void;
};

export default function Cabecalho({ titulo, subtitulo, avatar, rotuloDosDados, aoAbrirDados }: Props) {
    return (

        <header className={styles.cabecalho}>

            <Link href="/home" className={`${styles.botaoIcone} ${styles.voltar}`} aria-label="Voltar para a lista de conversas">
                <IconeVoltar />
            </Link>

            <div className={styles.quem}>
                <Avatar nome={titulo} tipo={avatar} tamanho="pequeno" />
                <div className={styles.quemTexto}>
                    {/* o botão se estica por cima do avatar e do subtítulo: a área toda abre os dados */}
                    <h1><button type="button" className={styles.abrirDados} onClick={aoAbrirDados}>{titulo}</button></h1>
                    {subtitulo && <span className={styles.subtitulo}>{subtitulo}</span>}
                </div>
            </div>

            <button type="button" className={styles.botaoIcone} onClick={aoAbrirDados} aria-label={rotuloDosDados} title={rotuloDosDados}>
                <IconeInfo />
            </button>

        </header>

    );
}
