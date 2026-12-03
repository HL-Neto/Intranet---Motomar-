"use client";

// A área rolável com os balões. Cuida só de mostrar e de rolar:
//   * mensagem nova (ou a primeira carga) -> rola até o fim
//   * "carregar anteriores" -> mantém o lugar onde a pessoa estava lendo
import { useLayoutEffect, useRef } from "react";
import styles from "./chat.module.css";
import Balao from "./Balao";
import type { Mensagem, ModoDaConversa } from "../../../lib/chat";
import { nomeDoAutor } from "../../../lib/textos";

type Props = {
    mensagens: Mensagem[];
    meuId: string;
    titulo: string;
    modo: ModoDaConversa;
    nomes: Record<string, string>;
    nomeDoDestinatario: string | null;
    carregando: boolean;
    temAnteriores: boolean;
    carregandoAnteriores: boolean;
    enviadosAgora: Record<string, File>;
    aoCarregarAnteriores: () => void;
    aoConcluirDownload: (mensagem: Mensagem) => Promise<void>;
    aoReenviar: (arquivo: File) => void;
};

export default function ListaDeMensagens(props: Props) {

    const { mensagens, meuId, titulo, modo, nomes, nomeDoDestinatario, carregando, temAnteriores, carregandoAnteriores, enviadosAgora } = props;

    const listaRef = useRef<HTMLDivElement>(null);

    // Como a lista estava na última vez que foi desenhada
    const antes = useRef({ primeira: null as string | null, ultima: null as string | null, altura: 0 });

    // useLayoutEffect roda depois de desenhar e antes de aparecer na tela: a rolagem não "pisca"
    useLayoutEffect(() => {

        const lista = listaRef.current;
        if (!lista) return;

        const primeira = mensagens[0]?.id ?? null;
        const ultima = mensagens.at(-1)?.id ?? null;

        if (ultima !== antes.current.ultima) {
            // chegou mensagem no fim: vai até ela
            lista.scrollTop = lista.scrollHeight;
        } else if (primeira !== antes.current.primeira) {
            // entraram mensagens no começo: compensa a altura que cresceu acima
            lista.scrollTop += lista.scrollHeight - antes.current.altura;
        }

        antes.current = { primeira, ultima, altura: lista.scrollHeight };

    }, [mensagens]);

    // Imagem ou vídeo que terminou de carregar aumenta a altura; se estava perto do fim, continua no fim
    function aoCarregarMidia() {
        const lista = listaRef.current;
        if (lista && lista.scrollHeight - lista.scrollTop - lista.clientHeight < 400) {
            lista.scrollTop = lista.scrollHeight;
        }
    }

    return (

        <div ref={listaRef} className={styles.mensagens} role="log" aria-label={`Mensagens com ${titulo}`}>

            {temAnteriores && (
                <button type="button" className={styles.anteriores} onClick={props.aoCarregarAnteriores} disabled={carregandoAnteriores}>
                    {carregandoAnteriores ? "carregando..." : "carregar mensagens anteriores"}
                </button>
            )}

            {carregando ? (
                <p className={styles.aviso}>Carregando mensagens...</p>
            ) : mensagens.length === 0 ? (
                <p className={styles.aviso}>
                    {modo === "direto" ? `Nenhuma mensagem ainda. Diga oi para ${titulo}!` : "Nenhuma mensagem ainda."}
                </p>
            ) : (
                <ol className={styles.lista}>
                    {mensagens.map((mensagem) => mensagem.tipo === "sistema" ? (
                        // aviso automático do grupo ("Fulano entrou"): centralizado, sem balão e sem hora
                        <li key={mensagem.id} className={styles.sistema}>{mensagem.texto}</li>
                    ) : (
                        <Balao
                            key={mensagem.id}
                            mensagem={mensagem}
                            minha={mensagem.autor_id === meuId}   // autor nulo (conta apagada) nunca é "minha"
                            modo={modo}
                            nomeDoAutor={nomeDoAutor(mensagem.autor_id, nomes)}
                            nomeDoDestinatario={nomeDoDestinatario}
                            arquivoEnviado={enviadosAgora[mensagem.id]}
                            aoCarregarMidia={aoCarregarMidia}
                            aoConcluirDownload={props.aoConcluirDownload}
                            aoReenviar={props.aoReenviar}
                        />
                    ))}
                </ol>
            )}

        </div>

    );

}
