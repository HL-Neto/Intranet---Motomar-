"use client";

// Botão "novo grupo": abre o painel para dar nome e escolher as pessoas. Ao criar, vai para a conversa.
import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./home.module.css";
import EscolherPessoas from "./EscolherPessoas";
import { criarGrupo } from "../lib/grupos";

export default function NovoGrupo({ meuId }: { meuId: string }) {

    const router = useRouter();
    const idNome = useId();
    const idPainel = useId();
    const [aberto, setAberto] = useState(false);
    const [nome, setNome] = useState("");
    const [membros, setMembros] = useState<string[]>([]);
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
        router.push(`/home/chat/${resultado.dados}`);

    }


    return (

        <div className={styles.novoGrupo}>

            <button type="button" className={styles.botaoSecundario} aria-expanded={aberto} aria-controls={idPainel} onClick={() => setAberto(!aberto)}>
                novo grupo
            </button>

            {aberto && (
                <div id={idPainel} className={styles.painel}>

                    <label htmlFor={idNome}>nome do grupo</label>
                    <div className={styles.campo}>
                        <input id={idNome} type="text" value={nome} maxLength={60} onChange={(e) => setNome(e.target.value)} autoComplete="off" />
                    </div>

                    <EscolherPessoas excluir={[meuId]} selecionados={membros} aoMudar={setMembros} />

                    {erro && <p className={styles.erro} role="alert">{erro}</p>}

                    <button type="button" className={styles.botao} onClick={criar} disabled={!nome.trim() || membros.length === 0 || criando}>
                        {criando ? "criando..." : "criar grupo"}
                    </button>

                </div>
            )}

        </div>

    );

}
