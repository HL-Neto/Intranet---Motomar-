"use client";

// Onde se escreve: clipe para anexar arquivo, campo de várias linhas e botão de enviar.
// No computador, Enter envia e Shift+Enter quebra a linha; no celular (tela de toque), Enter quebra
// a linha e envia-se pelo botão, como no app. Só cuida do que foi digitado; quem envia é a Conversa.
import { useLayoutEffect, useRef, useState } from "react";
import styles from "./chat.module.css";
import { IconeClipe, IconeEnviar } from "../../Icones";

// O campo cresce até esta altura (umas 6 linhas) e depois rola
const ALTURA_MAXIMA = 160;

type Props = {
    destino: string;
    enviando: boolean;
    aoEnviarTexto: (texto: string) => Promise<boolean>;
    aoEnviarArquivos: (arquivos: File[]) => void;
};

export default function CaixaDeTexto({ destino, enviando, aoEnviarTexto, aoEnviarArquivos }: Props) {

    const [texto, setTexto] = useState("");
    const formRef = useRef<HTMLFormElement>(null);
    const campoRef = useRef<HTMLTextAreaElement>(null);
    const arquivoRef = useRef<HTMLInputElement>(null);

    // Ajusta a altura ao texto: volta ao mínimo e cresce até caber (ou até o máximo)
    useLayoutEffect(() => {
        const campo = campoRef.current;
        if (!campo) return;
        campo.style.height = "auto";
        campo.style.height = `${Math.min(campo.scrollHeight, ALTURA_MAXIMA)}px`;
    }, [texto]);

    async function enviar(event: React.SubmitEvent<HTMLFormElement>) {

        event.preventDefault();

        const conteudo = texto.trim();
        if (!conteudo || enviando) return;

        // só limpa se enviou; se deu erro, o texto continua para tentar de novo
        if (await aoEnviarTexto(conteudo)) {
            setTexto("");
        }

    }

    function aoTeclar(event: React.KeyboardEvent<HTMLTextAreaElement>) {
        if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
        // tela de toque: Enter é quebra de linha
        if (window.matchMedia("(pointer: coarse)").matches) return;
        event.preventDefault();
        formRef.current?.requestSubmit();
    }

    return (

        <form ref={formRef} className={styles.escrever} onSubmit={enviar}>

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
                    if (arquivo) aoEnviarArquivos([arquivo]);
                }}
            />
            <button type="button" className={styles.anexar} onClick={() => arquivoRef.current?.click()} disabled={enviando} aria-label="Enviar imagem, vídeo ou áudio" title="Anexar">
                <IconeClipe />
            </button>

            <label htmlFor="nova-mensagem" className={styles.escondido}>Mensagem</label>
            <textarea
                ref={campoRef}
                id="nova-mensagem"
                className={styles.campo}
                rows={1}
                autoComplete="off"
                maxLength={4000}
                value={texto}
                onChange={(event) => setTexto(event.target.value)}
                onKeyDown={aoTeclar}
                placeholder={`Mensagem para ${destino}`}
            />

            <button type="submit" className={styles.enviar} disabled={enviando || !texto.trim()} aria-label={enviando ? "Enviando" : "Enviar"} title="Enviar">
                <IconeEnviar />
            </button>

        </form>

    );

}
