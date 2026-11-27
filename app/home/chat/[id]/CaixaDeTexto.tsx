"use client";

// Onde se escreve: clipe para anexar arquivo, campo de texto e botão de enviar.
// Só cuida do que foi digitado; quem envia de verdade é a Conversa.
import { useRef, useState } from "react";
import styles from "./chat.module.css";

type Props = {
    nomeDoOutro: string;
    enviando: boolean;
    aoEnviarTexto: (texto: string) => Promise<boolean>;
    aoEnviarArquivo: (arquivo: File) => void;
};

export default function CaixaDeTexto({ nomeDoOutro, enviando, aoEnviarTexto, aoEnviarArquivo }: Props) {

    const [texto, setTexto] = useState("");
    const arquivoRef = useRef<HTMLInputElement>(null);

    async function enviar(event: React.SubmitEvent<HTMLFormElement>) {

        event.preventDefault();

        const conteudo = texto.trim();
        if (!conteudo) return;

        // só limpa se enviou; se deu erro, o texto continua para tentar de novo
        if (await aoEnviarTexto(conteudo)) {
            setTexto("");
        }

    }

    return (

        <form className={styles.escrever} onSubmit={enviar}>

            {/* o campo de arquivo fica escondido; o botão do clipe abre ele */}
            <input
                ref={arquivoRef}
                type="file"
                accept="image/*,video/*,audio/*"
                className={styles.escondido}
                tabIndex={-1}
                aria-hidden="true"
                onChange={(event) => {
                    const arquivo = event.target.files?.[0];
                    event.target.value = ""; // permite escolher o mesmo arquivo de novo
                    if (arquivo) aoEnviarArquivo(arquivo);
                }}
            />
            <button type="button" className={styles.anexar} onClick={() => arquivoRef.current?.click()} disabled={enviando} aria-label="Enviar imagem, vídeo ou áudio">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5" />
                </svg>
            </button>

            <label htmlFor="nova-mensagem" className={styles.escondido}>Mensagem</label>
            <input
                id="nova-mensagem"
                type="text"
                autoComplete="off"
                maxLength={4000}
                value={texto}
                onChange={(event) => setTexto(event.target.value)}
                placeholder={`Mensagem para ${nomeDoOutro}`}
            />

            <button type="submit" className={styles.enviar} disabled={enviando || !texto.trim()}>
                {enviando ? "enviando..." : "enviar"}
            </button>

        </form>

    );

}
