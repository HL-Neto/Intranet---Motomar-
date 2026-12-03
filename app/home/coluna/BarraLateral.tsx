"use client";

// A coluna da esquerda: faixa preta com a marca, nova conversa e o menu; busca; filtros; a lista.
// Os painéis (nova conversa, novo contato, novo grupo) deslizam por cima dela; só o de cima é desenhado,
// então voltar para o "Nova conversa" busca os contatos de novo (pega o contato recém-adicionado).
import { useState } from "react";
import styles from "./coluna.module.css";
import ListaDeConversas, { type Filtro } from "./ListaDeConversas";
import MenuDaConta from "./MenuDaConta";
import PainelNovaConversa from "./PainelNovaConversa";
import PainelNovoContato from "./PainelNovoContato";
import PainelNovoGrupo from "./PainelNovoGrupo";
import { IconeBusca, IconeNovaConversa } from "../Icones";
import { usePaineis, type Painel } from "../ProvedorDePaineis";

const FILTROS: { valor: Filtro; rotulo: string }[] = [
    { valor: "tudo", rotulo: "tudo" },
    { valor: "nao-lidas", rotulo: "não lidas" },
    { valor: "grupos", rotulo: "grupos" },
];

const DA_COLUNA: Painel[] = ["nova-conversa", "novo-contato", "novo-grupo", "novo-grupo-nome"];

type Props = {
    meuId: string;
    nome: string;
    email: string | null;
};

export default function BarraLateral({ meuId, nome, email }: Props) {

    const { pilha, abrir, fecharTopo } = usePaineis();
    const [busca, setBusca] = useState("");
    const [filtro, setFiltro] = useState<Filtro>("tudo");

    // o painel da coluna que está por cima (o de dados da conversa não conta aqui)
    const topo = pilha.filter((p) => DA_COLUNA.includes(p)).at(-1);

    return (

        <div className={styles.barra}>

            <header className={styles.topo}>
                <span className={styles.marca}>Intranet Motomar</span>
                <div className={styles.acoesDoTopo}>
                    <button type="button" className={styles.botaoIcone} aria-label="Nova conversa" title="Nova conversa" onClick={() => abrir("nova-conversa")}>
                        <IconeNovaConversa />
                    </button>
                    <MenuDaConta nome={nome} email={email} aoNovoGrupo={() => abrir("novo-grupo")} />
                </div>
            </header>

            <div className={styles.busca}>
                <label className={styles.campoBusca}>
                    <IconeBusca tamanho={18} />
                    <span className={styles.escondido}>Pesquisar conversa</span>
                    <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Pesquisar conversa" autoComplete="off" />
                </label>
            </div>

            <div className={styles.filtros} role="group" aria-label="Filtrar conversas">
                {FILTROS.map((f) => (
                    <button key={f.valor} type="button" className={styles.filtro} aria-pressed={filtro === f.valor} onClick={() => setFiltro(f.valor)}>
                        {f.rotulo}
                    </button>
                ))}
            </div>

            <ListaDeConversas busca={busca} filtro={filtro} />

            {topo === "nova-conversa" && (
                <PainelNovaConversa aoVoltar={fecharTopo} aoNovoGrupo={() => abrir("novo-grupo")} aoNovoContato={() => abrir("novo-contato")} />
            )}

            {topo === "novo-contato" && <PainelNovoContato aoVoltar={fecharTopo} />}

            {/* os dois passos são o mesmo componente na mesma posição: a escolha de pessoas não se perde */}
            {(topo === "novo-grupo" || topo === "novo-grupo-nome") && (
                <PainelNovoGrupo
                    meuId={meuId}
                    passo={topo === "novo-grupo" ? "participantes" : "nome"}
                    aoVoltar={fecharTopo}
                    aoSeguir={() => abrir("novo-grupo-nome")}
                />
            )}

        </div>

    );

}
