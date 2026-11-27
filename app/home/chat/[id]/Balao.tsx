// Um balão de mensagem: texto ou arquivo, e a hora embaixo.
// A minha fica à direita (vermelha); a recebida, à esquerda (branca).
import styles from "./chat.module.css";
import ArquivoDaMensagem from "./ArquivoDaMensagem";
import { hora, type Mensagem } from "../../../lib/chat";

type Props = {
    mensagem: Mensagem;
    minha: boolean;
    nomeDoOutro: string;
    arquivoEnviado?: File;   // "?" = pode não vir (só existe para arquivos que enviei nesta visita)
    aoCarregarMidia: () => void;
    aoConcluirDownload: (mensagem: Mensagem) => Promise<void>;
    aoReenviar: (arquivo: File) => void;
};

export default function Balao({ mensagem, minha, ...resto }: Props) {
    return (
        <li className={minha ? styles.minha : styles.recebida}>
            <div className={styles.balao}>

                {mensagem.tipo === "texto" ? (
                    <p className={styles.texto}>{mensagem.texto}</p>
                ) : (
                    <ArquivoDaMensagem mensagem={mensagem} minha={minha} {...resto} />
                )}

                <span className={styles.rodape}>{hora(mensagem.created_at)}</span>

            </div>
        </li>
    );
}
