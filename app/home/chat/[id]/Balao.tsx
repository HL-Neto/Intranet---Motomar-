// Um balão de mensagem: texto ou arquivo, e a hora dentro dele, no canto de baixo.
// A minha fica à direita (vermelha); a recebida, à esquerda (branca).
// Mensagens seguidas do mesmo autor ficam juntas: só a primeira mostra o autor e a "ponta".
import styles from "./chat.module.css";
import ArquivoDaMensagem from "./ArquivoDaMensagem";
import ArquivoDoAvisos from "./ArquivoDoAvisos";
import { hora, type Mensagem, type ModoDaConversa } from "../../../lib/chat";

type Props = {
    mensagem: Mensagem;
    minha: boolean;
    primeiraDaSequencia: boolean;
    modo: ModoDaConversa;
    nomeDoAutor: string;
    nomeDoDestinatario: string | null;
    arquivoEnviado?: File;   // "?" = pode não vir (só existe para arquivos que enviei nesta visita)
    aoCarregarMidia: () => void;
    aoConcluirDownload: (mensagem: Mensagem) => Promise<void>;
    aoReenviar: (arquivo: File) => void;
};

export default function Balao({ mensagem, minha, primeiraDaSequencia, modo, nomeDoAutor, nomeDoDestinatario, ...resto }: Props) {

    const classes = [minha ? styles.minha : styles.recebida, primeiraDaSequencia ? styles.inicio : ""].join(" ");
    const eTexto = mensagem.tipo === "texto";

    return (
        <li className={classes}>
            <div className={`${styles.balao} ${eTexto ? "" : styles.balaoDeArquivo}`}>

                {/* nos grupos, quem escreveu aparece em cima (menos nas minhas), só no começo da sequência */}
                {modo !== "direto" && !minha && primeiraDaSequencia && <span className={styles.autor}>{nomeDoAutor}</span>}

                {eTexto ? (
                    // o espaço no fim guarda lugar para a hora na última linha
                    <p className={styles.texto}>{mensagem.texto}<span className={styles.espacoDaHora} aria-hidden="true" /></p>
                ) : modo === "avisos" ? (
                    // no Avisos o arquivo aparece direto, sem baixar
                    <ArquivoDoAvisos mensagem={mensagem} aoCarregarMidia={resto.aoCarregarMidia} />
                ) : (
                    <ArquivoDaMensagem mensagem={mensagem} minha={minha} modo={modo} nomeDoAutor={nomeDoAutor} nomeDoDestinatario={nomeDoDestinatario} {...resto} />
                )}

                <span className={styles.rodape}>{hora(mensagem.created_at)}</span>

            </div>
        </li>
    );

}
