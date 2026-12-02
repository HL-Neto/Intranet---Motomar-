"use client";

// Lista de pessoas com caixinha para marcar quem entra no grupo, com busca por nome ou email.
// Quem usa decide quem fica de fora (excluir) e guarda os escolhidos; aqui só se mostra e se marca.
import { useEffect, useId, useState } from "react";
import styles from "./home.module.css";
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

    return (

        <div className={styles.escolher}>

            <label htmlFor={idBusca}>buscar por nome ou email</label>
            <div className={styles.campo}>
                <input id={idBusca} type="search" value={busca} onChange={(e) => setBusca(e.target.value)} autoComplete="off" />
            </div>

            <p className={styles.contador} aria-live="polite">{selecionados.length} selecionadas</p>

            {erro && <p className={styles.erro} role="alert">{erro}</p>}

            {carregando ? (
                <p className={styles.aviso}>Carregando...</p>
            ) : visiveis.length === 0 ? (
                !erro && <p className={styles.aviso}>Ninguém encontrado.</p>
            ) : (
                <ul className={`${styles.lista} ${styles.listaRolavel}`}>
                    {visiveis.map((pessoa) => (
                        <li key={pessoa.id}>
                            <label className={styles.pessoaMarcavel}>
                                <input type="checkbox" checked={selecionados.includes(pessoa.id)} onChange={() => alternar(pessoa.id)} />
                                <span className={styles.dados}>
                                    <span className={styles.nome}>{nomeDe(pessoa)}</span>
                                    <span className={styles.email}>{pessoa.email}</span>
                                </span>
                            </label>
                        </li>
                    ))}
                </ul>
            )}

        </div>

    );

}
