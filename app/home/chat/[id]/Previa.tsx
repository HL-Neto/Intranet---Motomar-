// Mostra imagem, vídeo ou áudio a partir de um endereço (temporário ou assinado).
// Os dois componentes de arquivo usam esta peça. "aoCarregar" avisa a lista quando a mídia
// termina de carregar, para ela manter a posição da rolagem.
import styles from "./chat.module.css";
import type { Mensagem } from "../../../lib/chat";

type Props = {
    tipo: Mensagem["tipo"];
    endereco: string;
    nome: string;
    aoCarregar: () => void;
    aoFalhar?: () => void;   // "?" = só quem precisa tratar o erro de carga passa
};

export default function Previa({ tipo, endereco, nome, aoCarregar, aoFalhar }: Props) {
    if (tipo === "imagem") return <img src={endereco} alt={nome} loading="lazy" className={styles.midia} onLoad={aoCarregar} onError={aoFalhar} />;
    if (tipo === "video") return <video src={endereco} controls preload="metadata" className={styles.midia} onLoadedMetadata={aoCarregar} onError={aoFalhar} />;
    return <audio src={endereco} controls className={styles.audio} onError={aoFalhar} />;
}
