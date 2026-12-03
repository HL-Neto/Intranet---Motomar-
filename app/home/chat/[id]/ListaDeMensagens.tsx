"use client";

// A área rolável com os balões. Cuida de mostrar e de rolar:
//   * primeira carga, ou mensagem nova minha -> rola até o fim
//   * mensagem nova de outra pessoa -> só rola se eu já estava perto do fim;
//     senão aparece o botão ↓ com quantas chegaram (não atrapalha quem está lendo lá em cima)
//   * mensagens anteriores (carregam sozinhas ao chegar no topo) -> mantém o lugar da leitura
// Antes da primeira mensagem de cada dia vem o separador ("Hoje", "Ontem", "28 de novembro").
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import styles from "./chat.module.css";
import Balao from "./Balao";
import { IconeDescer } from "../../Icones";
import type { Mensagem, ModoDaConversa } from "../../../lib/chat";
import { inicioDeSequencia, mesmoDia, rotuloDoDia } from "../../../lib/datas";
import { nomeDoAutor } from "../../../lib/textos";

// Até esta distância do fim, a pessoa ainda está "no fim" e acompanha as mensagens novas
const PERTO_DO_FIM = 150;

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

    const { mensagens, meuId, titulo, modo, nomes, nomeDoDestinatario, carregando, temAnteriores, carregandoAnteriores, enviadosAgora, aoCarregarAnteriores } = props;

    const listaRef = useRef<HTMLDivElement>(null);
    const topoRef = useRef<HTMLDivElement>(null);

    // Como a lista estava na última vez que foi desenhada
    const antes = useRef({ primeira: null as string | null, ultima: null as string | null, altura: 0 });
    // Atualizado a cada rolagem: a mensagem nova chega sem rolar, então aqui fica o "antes" dela
    const pertoDoFim = useRef(true);
    const [novas, setNovas] = useState(0);

    // A função de carregar anteriores muda a cada desenho; o observador do topo usa sempre a mais nova
    const carregarAnterioresRef = useRef(aoCarregarAnteriores);
    useEffect(() => {
        carregarAnterioresRef.current = aoCarregarAnteriores;
    });


    function irParaOFim() {
        const lista = listaRef.current;
        if (lista) lista.scrollTop = lista.scrollHeight;
        setNovas(0);
    }

    function aoRolar() {
        const lista = listaRef.current;
        if (!lista) return;
        pertoDoFim.current = lista.scrollHeight - lista.scrollTop - lista.clientHeight < PERTO_DO_FIM;
        if (pertoDoFim.current) setNovas(0);
    }


    // useLayoutEffect roda depois de desenhar e antes de aparecer na tela: a rolagem não "pisca"
    useLayoutEffect(() => {

        const lista = listaRef.current;
        if (!lista) return;

        const primeira = mensagens[0]?.id ?? null;
        const ultima = mensagens.at(-1)?.id ?? null;
        const anterior = antes.current;

        if (ultima !== anterior.ultima) {
            const nova = mensagens.at(-1);
            if (anterior.ultima === null || pertoDoFim.current || nova?.autor_id === meuId) {
                lista.scrollTop = lista.scrollHeight;
                pertoDoFim.current = true;
                setNovas(0);
            } else {
                // quantas entraram depois da que era a última (se ela sumiu, conta uma)
                const posicao = mensagens.findIndex((m) => m.id === anterior.ultima);
                setNovas((n) => n + (posicao === -1 ? 1 : mensagens.length - 1 - posicao));
            }
        } else if (primeira !== anterior.primeira) {
            // entraram mensagens no começo: compensa a altura que cresceu acima
            lista.scrollTop += lista.scrollHeight - anterior.altura;
        }

        antes.current = { primeira, ultima, altura: lista.scrollHeight };

    }, [mensagens, meuId]);


    // Ao chegar no topo, carrega as anteriores sozinho (o botão continua para teclado e leitor de tela).
    // O observador é refeito quando muda o que ele precisa saber; ao ser criado ele já confere
    // se o topo está visível, o que encadeia cargas quando as mensagens não enchem a tela.
    useEffect(() => {

        const lista = listaRef.current;
        const topo = topoRef.current;
        if (!lista || !topo || carregando || !temAnteriores || carregandoAnteriores) return;

        const observador = new IntersectionObserver(
            (entradas) => {
                if (entradas.some((e) => e.isIntersecting)) carregarAnterioresRef.current();
            },
            { root: lista, rootMargin: "200px 0px 0px 0px" }
        );

        observador.observe(topo);
        return () => observador.disconnect();

    }, [carregando, temAnteriores, carregandoAnteriores]);


    // Imagem ou vídeo que terminou de carregar aumenta a altura; se eu estava no fim, continuo no fim
    function aoCarregarMidia() {
        if (pertoDoFim.current) {
            const lista = listaRef.current;
            if (lista) lista.scrollTop = lista.scrollHeight;
        }
    }

    return (

        <div className={styles.areaDasMensagens}>

            <div ref={listaRef} className={styles.mensagens} role="log" aria-label={`Mensagens com ${titulo}`} onScroll={aoRolar}>

                <div ref={topoRef} className={styles.marcadorDoTopo} />

                {temAnteriores && (
                    <button type="button" className={styles.anteriores} onClick={aoCarregarAnteriores} disabled={carregandoAnteriores}>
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
                        {mensagens.map((mensagem, i) => {

                            const anterior = mensagens[i - 1];
                            const novoDia = !anterior || !mesmoDia(anterior.created_at, mensagem.created_at);

                            return (
                                <Fragment key={mensagem.id}>

                                    {novoDia && <li className={styles.dia}>{rotuloDoDia(mensagem.created_at)}</li>}

                                    {mensagem.tipo === "sistema" ? (
                                        // aviso automático do grupo ("Fulano entrou"): centralizado, sem balão e sem hora
                                        <li className={styles.sistema}>{mensagem.texto}</li>
                                    ) : (
                                        <Balao
                                            mensagem={mensagem}
                                            minha={mensagem.autor_id === meuId}   // autor nulo (conta apagada) nunca é "minha"
                                            primeiraDaSequencia={inicioDeSequencia(anterior, mensagem)}
                                            modo={modo}
                                            nomeDoAutor={nomeDoAutor(mensagem.autor_id, nomes)}
                                            nomeDoDestinatario={nomeDoDestinatario}
                                            arquivoEnviado={enviadosAgora[mensagem.id]}
                                            aoCarregarMidia={aoCarregarMidia}
                                            aoConcluirDownload={props.aoConcluirDownload}
                                            aoReenviar={props.aoReenviar}
                                        />
                                    )}

                                </Fragment>
                            );

                        })}
                    </ol>
                )}

            </div>

            {novas > 0 && (
                <button type="button" className={styles.descer} onClick={irParaOFim} aria-label="Ir para as mensagens novas">
                    <IconeDescer />
                    <span className={styles.contadorDeNovas}>{novas > 99 ? "99+" : novas}</span>
                </button>
            )}

        </div>

    );

}
