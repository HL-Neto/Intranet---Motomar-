"use client";

// Painel de dados do chat a dois: quem é a pessoa e, se ela não está nos meus contatos,
// o botão para adicionar. Quem adiciona de fato é a Conversa (a faixa usa a mesma função).
import painel from "../../painel.module.css";
import styles from "./dados.module.css";
import Avatar from "../../Avatar";
import PainelDeDados from "./PainelDeDados";
import type { Outro } from "../../../lib/chat";
import { nomeDe } from "../../../lib/contatos";

type Props = {
    outro: Outro;
    eContato: boolean;
    adicionando: boolean;
    erro: string;   // erro ao adicionar (no celular o painel cobre a conversa, então aparece aqui também)
    aoAdicionar: () => void;
};

export default function DadosDoContato({ outro, eContato, adicionando, erro, aoAdicionar }: Props) {

    const nome = nomeDe(outro);

    return (

        <PainelDeDados titulo="Dados do contato">

            <div className={`${painel.secao} ${styles.topo}`}>
                <Avatar nome={nome} tipo="pessoa" tamanho="grande" />
                <h3 className={styles.nomeGrande}>{nome}</h3>
                {/* sem login, o nome já é o email */}
                {outro.login && outro.email && <p className={painel.textoFraco}>{outro.email}</p>}
            </div>

            <div className={painel.secao}>
                {eContato ? (
                    <p className={painel.textoFraco}>Está nos seus contatos.</p>
                ) : (
                    <>
                        <p className={painel.texto}>Não está nos seus contatos.</p>
                        <div className={painel.acoes}>
                            <button type="button" className={painel.botao} onClick={aoAdicionar} disabled={adicionando}>
                                {adicionando ? "adicionando..." : "adicionar aos contatos"}
                            </button>
                        </div>
                    </>
                )}
                {erro && <p className={painel.erro} role="alert">{erro}</p>}
            </div>

        </PainelDeDados>

    );

}
