"use client";

// Painel "Novo contato": adiciona um usuário da intranet pelo email.
// Depois de adicionar, o campo limpa; ao voltar, o "Nova conversa" busca a lista de novo.
import { useState } from "react";
import styles from "../painel.module.css";
import { IconeVoltar } from "../Icones";
import { useConversas } from "../ProvedorDeConversas";
import { adicionarContato } from "../../lib/contatos";

type Aviso = { tipo: "erro" | "ok"; texto: string };

export default function PainelNovoContato({ aoVoltar }: { aoVoltar: () => void }) {

    const { recarregar } = useConversas();
    const [email, setEmail] = useState("");
    const [adicionando, setAdicionando] = useState(false);
    const [aviso, setAviso] = useState<Aviso | null>(null);


    async function adicionar(event: React.SubmitEvent<HTMLFormElement>) {

        event.preventDefault();
        setAviso(null);
        setAdicionando(true);

        const emailDigitado = email.trim();
        const resultado = await adicionarContato(emailDigitado);

        setAdicionando(false);

        if (!resultado.ok) {
            setAviso({ tipo: "erro", texto: resultado.erro });
            return;
        }

        setAviso({ tipo: "ok", texto: `${emailDigitado} foi adicionado aos seus contatos.` });
        setEmail("");
        // uma conversa com essa pessoa pode já estar na lista como "não está nos seus contatos"
        recarregar();

    }


    return (

        <section className={styles.painel} aria-labelledby="titulo-novo-contato">

            <header className={styles.cabecalho}>
                <button type="button" className={styles.botaoIcone} onClick={aoVoltar} aria-label="Voltar">
                    <IconeVoltar />
                </button>
                <h2 id="titulo-novo-contato">Novo contato</h2>
            </header>

            <div className={styles.corpo}>
                <form className={styles.secao} onSubmit={adicionar}>

                    <label htmlFor="email-contato" className={styles.rotulo}>email do usuário</label>
                    <input
                        id="email-contato"
                        className={styles.campo}
                        type="email"
                        autoComplete="off"
                        autoFocus
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        placeholder="colega@motomar.com.br"
                        required
                    />

                    {aviso && (
                        <p className={aviso.tipo === "erro" ? styles.erro : styles.ok} role={aviso.tipo === "erro" ? "alert" : "status"}>
                            {aviso.texto}
                        </p>
                    )}

                    <p className={styles.acoes}>
                        <button type="submit" className={styles.botao} disabled={adicionando}>
                            {adicionando ? "adicionando..." : "adicionar"}
                        </button>
                    </p>

                </form>
            </div>

        </section>

    );

}
