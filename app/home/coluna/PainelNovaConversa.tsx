"use client";

// Painel "Nova conversa": busca nos contatos, atalhos para novo grupo e novo contato,
// e a lista de contatos. Tocar num contato abre (ou cria, na primeira vez) o chat com ele.
// A lista é buscada de novo toda vez que o painel abre, para mostrar o que está no banco agora.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "../painel.module.css";
import Avatar from "../Avatar";
import { IconeBusca, IconeGrupo, IconeNovoContato, IconeVoltar } from "../Icones";
import { abrirChat, listarContatos, nomeDe, type Contato } from "../../lib/contatos";
import { combinaComBusca } from "../../lib/textos";

type Props = {
    aoVoltar: () => void;
    aoNovoGrupo: () => void;
    aoNovoContato: () => void;
};

export default function PainelNovaConversa({ aoVoltar, aoNovoGrupo, aoNovoContato }: Props) {

    const router = useRouter();
    const [contatos, setContatos] = useState<Contato[]>([]);
    const [carregando, setCarregando] = useState(true);
    const [erro, setErro] = useState("");
    const [busca, setBusca] = useState("");
    const [abrindo, setAbrindo] = useState<string | null>(null);


    useEffect(() => {

        let ativo = true;

        listarContatos().then((resultado) => {
            if (!ativo) return;
            if (resultado.ok) {
                setContatos(resultado.dados);
            } else {
                setErro(resultado.erro);
            }
            setCarregando(false);
        });

        return () => { ativo = false; };

    }, []);


    // replace: a conversa ocupa o lugar do painel no histórico; voltar dela leva à lista, como no app
    async function conversar(contato: Contato) {

        setAbrindo(contato.id);
        setErro("");

        const resultado = await abrirChat(contato.id);

        if (!resultado.ok) {
            setErro(resultado.erro);
            setAbrindo(null);
            return;
        }

        // segue "abrindo" até a conversa aparecer: o painel fecha sozinho quando ela abre
        router.replace(`/home/chat/${resultado.dados}`);

    }


    const visiveis = contatos.filter((c) => combinaComBusca(c, busca));

    return (

        <section className={styles.painel} aria-labelledby="titulo-nova-conversa">

            <header className={styles.cabecalho}>
                <button type="button" className={styles.botaoIcone} onClick={aoVoltar} aria-label="Voltar">
                    <IconeVoltar />
                </button>
                <h2 id="titulo-nova-conversa">Nova conversa</h2>
            </header>

            <div className={styles.corpo}>

                <label className={styles.busca}>
                    <IconeBusca tamanho={18} />
                    <span className={styles.escondido}>Pesquisar contato</span>
                    <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Pesquisar nome ou email" autoComplete="off" autoFocus />
                </label>

                <div className={styles.lista}>
                    <button type="button" className={styles.linha} onClick={aoNovoGrupo}>
                        <span className={styles.iconeDaLinha}><IconeGrupo /></span>
                        <span className={styles.nome}>Novo grupo</span>
                    </button>
                    <button type="button" className={styles.linha} onClick={aoNovoContato}>
                        <span className={styles.iconeDaLinha}><IconeNovoContato /></span>
                        <span className={styles.nome}>Novo contato</span>
                    </button>
                </div>

                <h3 className={styles.grupoDeTitulo}>
                    Contatos{!carregando && !erro && ` (${contatos.length})`}
                </h3>

                {erro && <p className={`${styles.erro} ${styles.aviso}`} role="alert">{erro}</p>}

                {carregando ? (
                    <p className={styles.aviso}>Carregando...</p>
                ) : contatos.length === 0 ? (
                    !erro && (
                        <div className={styles.aviso}>
                            <p className={styles.texto}>Você ainda não tem contatos.</p>
                            <p className={styles.acoes}>
                                <button type="button" className={styles.botaoSecundario} onClick={aoNovoContato}>adicionar contato</button>
                            </p>
                        </div>
                    )
                ) : visiveis.length === 0 ? (
                    <p className={styles.aviso}>Nenhum contato encontrado.</p>
                ) : (
                    <ul className={styles.lista}>
                        {visiveis.map((contato) => {
                            const nome = nomeDe(contato);
                            return (
                                <li key={contato.id}>
                                    <button type="button" className={styles.linha} onClick={() => conversar(contato)} disabled={abrindo !== null}>
                                        <Avatar nome={nome} tipo="pessoa" />
                                        <span className={styles.dados}>
                                            <span className={styles.nome}>{nome}</span>
                                            {abrindo === contato.id ? (
                                                <span className={styles.detalhe}>abrindo...</span>
                                            ) : (
                                                contato.login && contato.email && <span className={styles.detalhe}>{contato.email}</span>
                                            )}
                                        </span>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                )}

            </div>

        </section>

    );

}
