"use client";

// O arquivo (imagem, vídeo, áudio) de uma mensagem.
//
// Quem RECEBE:
//   disponível -> vê só o nome, o tamanho e o prazo; para ver, precisa baixar.
//                 Ao baixar: vai para a pasta Downloads, aparece aqui e sai do servidor.
//   baixado    -> está no computador onde foi baixado
//   expirado   -> passou de 30 horas; só se quem enviou reenviar
//
// Quem ENVIA:
//   logo depois de enviar -> vê o arquivo (já está no computador dele)
//   depois                -> vê a situação: aguardando, baixado ou expirado (com "reenviar")
import { useEffect, useRef, useState } from "react";
import styles from "./chat.module.css";
import {
    baixarArquivo,
    dataEHora,
    estadoDoArquivo,
    horasRestantes,
    rotuloDoTipo,
    salvarNoComputador,
    tamanho,
    type Mensagem,
} from "../../../lib/chat";

type Props = {
    mensagem: Mensagem;
    minha: boolean;
    nomeDoOutro: string;
    arquivoEnviado?: File;
    aoCarregarMidia: () => void;
    aoConcluirDownload: (mensagem: Mensagem) => Promise<void>;
    aoReenviar: (arquivo: File) => void;
};

export default function ArquivoDaMensagem({ mensagem, minha, nomeDoOutro, arquivoEnviado, aoCarregarMidia, aoConcluirDownload, aoReenviar }: Props) {

    // O arquivo que baixei agora (só na memória, até fechar ou recarregar a página)
    const [baixadoAgora, setBaixadoAgora] = useState<Blob | null>(null);
    const [baixando, setBaixando] = useState(false);
    const [erro, setErro] = useState("");
    const reenvioRef = useRef<HTMLInputElement>(null);

    // Só existe algo para mostrar se baixei agora ou se enviei agora
    const arquivoNaMemoria = baixadoAgora ?? arquivoEnviado ?? null;
    const endereco = useEnderecoTemporario(arquivoNaMemoria);

    const nome = mensagem.arquivo_nome ?? "arquivo";
    const estado = estadoDoArquivo(mensagem);


    async function baixar() {

        setBaixando(true);
        setErro("");

        const resultado = await baixarArquivo(mensagem);

        if (!resultado.ok) {
            setErro(resultado.erro);
            setBaixando(false);
            return;
        }

        salvarNoComputador(resultado.dados, nome);  // 1. obrigatório: vai para a pasta Downloads
        setBaixadoAgora(resultado.dados);           // 2. só agora aparece na tela
        setBaixando(false);
        await aoConcluirDownload(mensagem);         // 3. sai do servidor

    }


    // ===== O que aparece em cima: o arquivo ou só o nome =====

    const conteudo = arquivoNaMemoria && endereco ? (
        <Previa tipo={mensagem.tipo} endereco={endereco} nome={nome} aoCarregar={aoCarregarMidia} />
    ) : (
        <p className={styles.arquivoInfo}>
            <strong>{nome}</strong>
            <span>{rotuloDoTipo(mensagem.tipo)} · {tamanho(mensagem.arquivo_tamanho)}</span>
        </p>
    );


    // ===== A situação embaixo, com os botões =====

    let situacao: React.ReactNode;

    if (!minha && baixadoAgora && endereco) {
        situacao = (
            <p className={styles.situacao}>
                Salvo na pasta Downloads. <a href={endereco} download={nome} className={styles.salvar}>salvar de novo</a>
            </p>
        );
    } else if (!minha && estado === "disponivel") {
        situacao = (
            <>
                <button type="button" className={styles.baixar} onClick={baixar} disabled={baixando}>
                    {baixando ? "baixando..." : "baixar para ver"}
                </button>
                <p className={styles.situacao}>Disponível por mais {horasRestantes(mensagem)} h</p>
            </>
        );
    } else if (!minha && estado === "baixado") {
        situacao = (
            <p className={styles.situacao}>
                Você baixou em {dataEHora(mensagem.baixado_em!)}. Está na pasta Downloads do computador onde baixou.
            </p>
        );
    } else if (!minha) {
        situacao = (
            <p className={styles.situacao}>O prazo de 30 horas acabou sem o download. Peça para {nomeDoOutro} reenviar.</p>
        );
    } else if (estado === "disponivel") {
        situacao = <p className={styles.situacao}>Aguardando {nomeDoOutro} baixar · {horasRestantes(mensagem)} h restantes</p>;
    } else if (estado === "baixado") {
        situacao = <p className={styles.situacao}>{nomeDoOutro} baixou em {dataEHora(mensagem.baixado_em!)}</p>;
    } else {
        situacao = (
            <>
                <p className={styles.situacao}>{nomeDoOutro} não baixou em 30 horas e o arquivo foi apagado.</p>
                <button type="button" className={styles.baixar} onClick={() => reenvioRef.current?.click()}>
                    reenviar
                </button>
                <input
                    ref={reenvioRef}
                    type="file"
                    accept="image/*,video/*,audio/*"
                    className={styles.escondido}
                    tabIndex={-1}
                    aria-hidden="true"
                    onChange={(event) => {
                        const arquivo = event.target.files?.[0];
                        event.target.value = "";
                        if (arquivo) aoReenviar(arquivo);
                    }}
                />
            </>
        );
    }

    return (
        <div className={styles.arquivo}>
            {conteudo}
            {situacao}
            {erro && <p className={styles.erroArquivo} role="alert">{erro}</p>}
        </div>
    );

}


// Mostra imagem, vídeo ou áudio a partir de um endereço temporário
function Previa({ tipo, endereco, nome, aoCarregar }: { tipo: Mensagem["tipo"]; endereco: string; nome: string; aoCarregar: () => void }) {
    if (tipo === "imagem") return <img src={endereco} alt={nome} className={styles.midia} onLoad={aoCarregar} />;
    if (tipo === "video") return <video src={endereco} controls className={styles.midia} onLoadedMetadata={aoCarregar} />;
    return <audio src={endereco} controls className={styles.audio} />;
}


// Cria um endereço temporário (blob:...) para o navegador mostrar um arquivo que está na memória,
// e libera a memória quando o arquivo muda ou o balão sai da tela
function useEnderecoTemporario(arquivo: Blob | null): string | null {

    const [endereco, setEndereco] = useState<string | null>(null);

    useEffect(() => {
        if (!arquivo) return;
        const novo = URL.createObjectURL(arquivo);
        setEndereco(novo);
        return () => URL.revokeObjectURL(novo);
    }, [arquivo]);

    return arquivo ? endereco : null;

}
