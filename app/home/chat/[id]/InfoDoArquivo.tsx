// O cartão com o ícone do tipo, o nome e o tamanho do arquivo, quando ele não aparece na tela
// (ainda não baixado, ou o link não veio). Os dois componentes de arquivo usam esta peça.
import styles from "./chat.module.css";
import { IconeAudio, IconeImagem, IconeVideo } from "../../Icones";
import { rotuloDoTipo, tamanho, type Mensagem } from "../../../lib/chat";

type Props = {
    tipo: Mensagem["tipo"];
    nome: string;
    bytes: number | null;
};

export default function InfoDoArquivo({ tipo, nome, bytes }: Props) {
    const icone = tipo === "video" ? <IconeVideo /> : tipo === "audio" ? <IconeAudio /> : <IconeImagem />;
    return (
        <p className={styles.arquivoInfo}>
            <span className={styles.iconeDoArquivo}>{icone}</span>
            <span className={styles.arquivoTexto}>
                <strong>{nome}</strong>
                <span>{rotuloDoTipo(tipo)} · {tamanho(bytes)}</span>
            </span>
        </p>
    );
}
