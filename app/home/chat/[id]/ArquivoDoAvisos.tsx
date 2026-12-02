"use client";

// O arquivo de uma mensagem do Avisos.
//
// Aqui o arquivo aparece direto, sem baixar: fica 6 meses no servidor e ninguém "conclui" download.
// Para quem enviou e para quem recebe é igual:
//   disponível -> mostra a mídia, o botão "baixar" (só salva uma cópia) e até quando fica
//   senão      -> "Arquivo removido por ser antigo."
import { useEffect, useRef, useState } from "react";
import styles from "./chat.module.css";
import Previa from "./Previa";
import {
    baixarArquivo,
    disponivelAte,
    estadoDoArquivo,
    linkDoArquivo,
    rotuloDoTipo,
    salvarNoComputador,
    tamanho,
    type Mensagem,
} from "../../../lib/chat";

type Props = {
    mensagem: Mensagem;
    aoCarregarMidia: () => void;
};

export default function ArquivoDoAvisos({ mensagem, aoCarregarMidia }: Props) {

    const [link, setLink] = useState<string | null>(null);
    const [semLink, setSemLink] = useState(false);       // o link não veio ou a mídia falhou de novo
    const [tentativa, setTentativa] = useState(0);       // sobe para 1 para buscar um link novo
    const [baixando, setBaixando] = useState(false);
    const [erro, setErro] = useState("");

    const nome = mensagem.arquivo_nome ?? "arquivo";
    const disponivel = estadoDoArquivo(mensagem, true) === "disponivel";

    // Sempre a versão mais nova da mensagem, sem fazer o efeito rodar de novo a cada atualização dela
    const mensagemRef = useRef(mensagem);
    mensagemRef.current = mensagem;

    // Busca o link de 1 hora ao montar (e de novo se for outra mensagem, se o arquivo sair do servidor
    // ou se a mídia pedir outro). Uma atualização da mesma mensagem não busca link novo,
    // senão a imagem recarregaria e o vídeo pararia.
    useEffect(() => {
        if (!disponivel) return;

        let ativo = true;   // vira false se o balão sair da tela ou a mensagem mudar antes da resposta

        linkDoArquivo(mensagemRef.current).then((resultado) => {
            if (!ativo) return;
            if (resultado.ok) {
                setLink(resultado.dados);
                setSemLink(false);
            } else {
                setSemLink(true);
            }
        });

        return () => { ativo = false; };
    }, [mensagem.id, mensagem.arquivo_path, disponivel, tentativa]);

    // O link de 1 hora pode ter vencido: busca outro uma vez; no segundo erro desiste, sem repetir
    function aoFalharMidia() {
        if (tentativa === 0) {
            setLink(null);
            setTentativa(1);
        } else {
            setSemLink(true);
        }
    }

    async function baixar() {

        setBaixando(true);
        setErro("");

        const resultado = await baixarArquivo(mensagem, true);

        if (!resultado.ok) {
            setErro(resultado.erro);
            setBaixando(false);
            return;
        }

        salvarNoComputador(resultado.dados, nome);   // só salva uma cópia: o arquivo continua no servidor
        setBaixando(false);

    }

    if (!disponivel) {
        return (
            <div className={styles.arquivo}>
                <p className={styles.situacao}>Arquivo removido por ser antigo.</p>
            </div>
        );
    }

    return (
        <div className={styles.arquivo}>
            {link && !semLink ? (
                <Previa tipo={mensagem.tipo} endereco={link} nome={nome} aoCarregar={aoCarregarMidia} aoFalhar={aoFalharMidia} />
            ) : (
                <p className={styles.arquivoInfo}>
                    <strong>{nome}</strong>
                    <span>{rotuloDoTipo(mensagem.tipo)} · {tamanho(mensagem.arquivo_tamanho)}</span>
                </p>
            )}
            {semLink && <p className={styles.situacao}>Não foi possível mostrar o arquivo agora.</p>}
            <button type="button" className={styles.baixar} onClick={baixar} disabled={baixando}>
                {baixando ? "baixando..." : "baixar"}
            </button>
            <p className={styles.situacao}>Disponível até {disponivelAte(mensagem)}</p>
            {erro && <p className={styles.erroArquivo} role="alert">{erro}</p>}
        </div>
    );

}
