"use client";

// Lista de pessoas com caixinha para marcar quem entra no grupo, com busca por nome ou email.
// Em cima, os escolhidos aparecem como etiquetas que se tiram com um toque.
// Quem usa decide quem fica de fora (excluir) e guarda os escolhidos; aqui só se mostra e se marca.
import { useEffect, useId, useState } from "react";
import styles from "./EscolherPessoas.module.css";
import Avatar from "./Avatar";
import { IconeBusca, IconeFechar } from "./Icones";
import { nomeDe } from "../lib/contatos";
import { listarPerfis, type Perfil } from "../lib/perfis";
import { combinaComBusca } from "../lib/textos";

type Props = {
    excluir: string[];
    selecionados: string[];
    aoMudar: (ids: string[]) => void;
};

export default function EscolherPessoas({ excluir, selecionados, aoMudar }: Props) {

    const idBusca = useId();
    const [perfis, setPerfis] = useState<Perfil[]>([]);
    const [carregando, setCarregando] = useState(true);
    const [erro, setErro] = useState("");
    const [busca, setBusca] = useState("");


    // Carrega as pessoas uma vez, ao abrir
    useEffect(() => {

        let ativo = true;

        async function carregar() {
            const resultado = await listarPerfis();
            if (!ativo) return;

            if (resultado.ok) {
                setPerfis(resultado.dados);
            } else {
                setErro(resultado.erro);
            }
            setCarregando(false);
        }

        carregar();

        return () => {
            ativo = false;
        };

    }, []);


    function alternar(id: string) {
        aoMudar(selecionados.includes(id) ? selecionados.filter((s) => s !== id) : [...selecionados, id]);
    }


    const visiveis = perfis.filter((p) => !excluir.includes(p.id) && combinaComBusca(p, busca));
    // na ordem em que foram marcados
    const escolhidos = selecionados.flatMap((id) => perfis.filter((p) => p.id === id));

    return (

        <div className={styles.escolher}>

            {escolhidos.length > 0 && (
                <ul className={styles.etiquetas} aria-label="Pessoas escolhidas">
                    {escolhidos.map((pessoa) => (
                        <li key={pessoa.id} className={styles.etiqueta}>
                            <Avatar nome={nomeDe(pessoa)} tipo="pessoa" tamanho="pequeno" />
                            <span className={styles.nomeDaEtiqueta}>{nomeDe(pessoa)}</span>
                            <button type="button" className={styles.tirar} onClick={() => alternar(pessoa.id)} aria-label={`Tirar ${nomeDe(pessoa)}`}>
                                <IconeFechar tamanho={14} />
                            </button>
                        </li>
                    ))}
                </ul>
            )}

            <label htmlFor={idBusca} className={styles.busca}>
                <IconeBusca tamanho={18} />
                <span className={styles.escondido}>buscar por nome ou email</span>
                <input id={idBusca} type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome ou email" autoComplete="off" />
            </label>

            <p className={styles.contador} aria-live="polite">{selecionados.length} selecionadas</p>

            {erro && <p className={styles.erro} role="alert">{erro}</p>}

            {carregando ? (
                <p className={styles.aviso}>Carregando...</p>
            ) : visiveis.length === 0 ? (
                !erro && <p className={styles.aviso}>Ninguém encontrado.</p>
            ) : (
                <ul className={styles.pessoas}>
                    {visiveis.map((pessoa) => (
                        <li key={pessoa.id}>
                            <label className={styles.pessoa}>
                                <Avatar nome={nomeDe(pessoa)} tipo="pessoa" />
                                <span className={styles.dados}>
                                    <span className={styles.nome}>{nomeDe(pessoa)}</span>
                                    <span className={styles.email}>{pessoa.email}</span>
                                </span>
                                <input type="checkbox" checked={selecionados.includes(pessoa.id)} onChange={() => alternar(pessoa.id)} />
                            </label>
                        </li>
                    ))}
                </ul>
            )}

        </div>

    );

}
