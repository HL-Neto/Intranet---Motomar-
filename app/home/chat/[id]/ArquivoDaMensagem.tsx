"use client";

// O arquivo (imagem, vídeo, áudio) de uma mensagem.
//
// Quem RECEBE:
//   disponível -> vê só o nome, o tamanho e o prazo; para ver, precisa baixar.
//                 Ao baixar: vai para a pasta Downloads, aparece aqui e sai do servidor.
//   baixado    -> está no computador onde foi baixado (no grupo, cada um baixa o seu)
//   expirado   -> passou de 30 horas; só se quem enviou reenviar
//
// Quem ENVIA:
//   logo depois de enviar -> vê o arquivo (já está no computador dele)
//   depois, a dois        -> aguardando, baixado ou expirado (com "reenviar")
//   depois, em grupo      -> "N de M baixaram", "Todos baixaram" ou expirado (com "reenviar")
//
// O arquivo do Avisos é outro caso: ver ArquivoDoAvisos.
import { useEffect, useRef, useState } from "react";
import styles from "./chat.module.css";
import Previa from "./Previa";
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
import { andamentoDoEnvio } from "../../../lib/textos";

type Props = {
    mensagem: Mensagem;
    minha: boolean;
    modo: "direto" | "grupo";
    nomeDoAutor: string;                  // quem enviou (para "peça para ... reenviar")
    nomeDoDestinatario: string | null;    // só no chat a dois
    arquivoEnviado?: File;
    aoCarregarMidia: () => void;
    aoConcluirDownload: (mensagem: Mensagem) => Promise<void>;
    aoReenviar: (arquivo: File) => void;
};

export default function ArquivoDaMensagem({ mensagem, minha, modo, nomeDoAutor, nomeDoDestinatario, arquivoEnviado, aoCarregarMidia, aoConcluirDownload, aoReenviar }: Props) {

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
    } else if (!minha && (mensagem.meu_download_em || (modo === "direto" && estado === "baixado"))) {
        situacao = (
            <p className={styles.situacao}>
                Você baixou em {dataEHora((mensagem.meu_download_em ?? mensagem.baixado_em)!)}. Está na pasta Downloads do computador onde baixou.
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
    } else if (!minha) {
        // conta apagada (autor nulo): não há a quem pedir o reenvio
        situacao = (
            <p className={styles.situacao}>
                O prazo de 30 horas acabou sem o download.{mensagem.autor_id !== null && ` Peça para ${nomeDoAutor} reenviar.`}
            </p>
        );
    } else if (estado === "disponivel") {
        situacao = (
            <p className={styles.situacao}>
                {modo === "grupo"
                    ? andamentoDoEnvio(mensagem.baixados ?? 0, mensagem.destinatarios ?? 0, horasRestantes(mensagem))
                    : `Aguardando ${nomeDoDestinatario} baixar · ${horasRestantes(mensagem)} h restantes`}
            </p>
        );
    } else if (estado === "baixado") {
        situacao = (
            <p className={styles.situacao}>
                {modo === "grupo" ? "Todos baixaram" : `${nomeDoDestinatario} baixou em ${dataEHora(mensagem.baixado_em!)}`}
            </p>
        );
    } else {
        situacao = (
            <>
                <p className={styles.situacao}>{modo === "grupo" ? "Nem todos baixaram" : `${nomeDoDestinatario} não baixou`} em 30 horas e o arquivo foi apagado.</p>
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
