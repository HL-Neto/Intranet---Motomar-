"use client";

// Painel "Novo grupo", em dois passos como nos apps de conversa:
//   1. "Adicionar participantes": escolher as pessoas (seguir só com pelo menos uma)
//   2. "Novo grupo": dar o nome e criar. Voltar ao passo 1 mantém a escolha.
// O mesmo componente desenha os dois passos, para a escolha não se perder entre eles.
import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "../painel.module.css";
import Avatar from "../Avatar";
import EscolherPessoas from "../EscolherPessoas";
import { IconeConfirmar, IconeSeguir, IconeVoltar } from "../Icones";
import { useConversas } from "../ProvedorDeConversas";
import { criarGrupo } from "../../lib/grupos";

const LIMITE_DO_NOME = 60;

type Props = {
    meuId: string;
    passo: "participantes" | "nome";
    aoVoltar: () => void;
    aoSeguir: () => void;
};

export default function PainelNovoGrupo({ meuId, passo, aoVoltar, aoSeguir }: Props) {

    const router = useRouter();
    const { recarregar } = useConversas();
    const idNome = useId();
    const [membros, setMembros] = useState<string[]>([]);
    const [nome, setNome] = useState("");
    const [criando, setCriando] = useState(false);
    const [erro, setErro] = useState("");


    async function criar() {

        setCriando(true);
        setErro("");

        const resultado = await criarGrupo(nome.trim(), membros);

        if (!resultado.ok) {
            setErro(resultado.erro);
            setCriando(false);
            return;
        }

        // segue criando=true: a tela troca de página e o botão não pode ser clicado de novo
        recarregar();
        router.replace(`/home/chat/${resultado.dados}`);

    }


    const titulo = passo === "participantes" ? "Adicionar participantes" : "Novo grupo";

    return (

        <section className={styles.painel} aria-labelledby="titulo-novo-grupo">

            <header className={styles.cabecalho}>
                <button type="button" className={styles.botaoIcone} onClick={aoVoltar} aria-label="Voltar">
                    <IconeVoltar />
                </button>
                <h2 id="titulo-novo-grupo">{titulo}</h2>
            </header>

            <div className={styles.corpo}>

                {passo === "participantes" ? (
                    <>
                        <div className={styles.espacoDoBotao}>
                            <EscolherPessoas excluir={[meuId]} selecionados={membros} aoMudar={setMembros} />
                        </div>
                    </>
                ) : (
                    <>
                        <div className={`${styles.secao} ${styles.centro}`}>
                            <Avatar nome={nome || "G"} tipo="grupo" tamanho="grande" />
                        </div>

                        <form
                            className={styles.secao}
                            onSubmit={(e) => {
                                e.preventDefault();
                                if (nome.trim() && membros.length > 0 && !criando) criar();
                            }}
                        >
                            <label htmlFor={idNome} className={styles.rotulo}>nome do grupo</label>
                            <input
                                id={idNome}
                                className={styles.campo}
                                type="text"
                                value={nome}
                                maxLength={LIMITE_DO_NOME}
                                onChange={(e) => setNome(e.target.value)}
                                autoComplete="off"
                                autoFocus
                            />
                            <span className={styles.contadorDeLetras} aria-live="polite">{nome.length}/{LIMITE_DO_NOME}</span>
                            <p className={styles.textoFraco}>{membros.length} {membros.length === 1 ? "participante" : "participantes"} além de você</p>
                            {erro && <p className={styles.erro} role="alert">{erro}</p>}
                        </form>
                    </>
                )}

            </div>

            {/* o botão redondo fica fora da rolagem, sempre no pé do painel */}
            {passo === "participantes" ? (
                membros.length > 0 && (
                    <button type="button" className={styles.botaoRedondo} onClick={aoSeguir} aria-label="Seguir para o nome do grupo">
                        <IconeSeguir />
                    </button>
                )
            ) : (
                <button
                    type="button"
                    className={styles.botaoRedondo}
                    onClick={criar}
                    disabled={!nome.trim() || membros.length === 0 || criando}
                    aria-label={criando ? "Criando o grupo" : "Criar grupo"}
                >
                    <IconeConfirmar />
                </button>
            )}

        </section>

    );

}
