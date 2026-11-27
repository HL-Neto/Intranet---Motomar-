"use client";

// Botões "adicionar contato" (abre a busca por email) e "lista de contatos" (abre a lista).
// Na lista, cada contato tem "conversar", que abre o chat com ele.
import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "./home.module.css";
import { abrirChat, adicionarContato, listarContatos, nomeDe, type Contato } from "../lib/contatos";

type Aviso = { tipo: "erro" | "ok"; texto: string };

export default function Contatos() {

    const router = useRouter();

    // busca por email
    const [buscaAberta, setBuscaAberta] = useState(false);
    const [email, setEmail] = useState("");
    const [adicionando, setAdicionando] = useState(false);
    const [aviso, setAviso] = useState<Aviso | null>(null);

    // lista
    const [listaAberta, setListaAberta] = useState(false);
    const [contatos, setContatos] = useState<Contato[]>([]);
    const [carregando, setCarregando] = useState(false);
    const [erroLista, setErroLista] = useState("");
    const [abrindoChat, setAbrindoChat] = useState<string | null>(null);


    async function carregarContatos() {

        setCarregando(true);
        setErroLista("");

        const resultado = await listarContatos();

        if (resultado.ok) {
            setContatos(resultado.dados);
        } else {
            setErroLista(resultado.erro);
        }

        setCarregando(false);

    }


    function alternarBusca() {
        setBuscaAberta(!buscaAberta);
        setAviso(null);
    }


    function alternarLista() {
        const abrir = !listaAberta;
        setListaAberta(abrir);

        // busca de novo toda vez que abre, para mostrar o que está no banco agora
        if (abrir) {
            carregarContatos();
        }
    }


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

        if (listaAberta) {
            carregarContatos();
        }

    }


    // Abre o chat com o contato (cria na primeira vez; o chat é o mesmo para os dois)
    async function conversar(contato: Contato) {

        setAbrindoChat(contato.id);
        setErroLista("");

        const resultado = await abrirChat(contato.id);

        if (!resultado.ok) {
            setErroLista(resultado.erro);
            setAbrindoChat(null);
            return;
        }

        router.push(`/home/chat/${resultado.dados}`);

    }


    return (

        <section className={styles.contatos}>

            <div className={styles.acoes}>
                <button type="button" className={styles.botao} onClick={alternarBusca} aria-expanded={buscaAberta} aria-controls="busca-contato">
                    adicionar contato
                </button>
                <button type="button" className={styles.botaoSecundario} onClick={alternarLista} aria-expanded={listaAberta} aria-controls="lista-contatos">
                    lista de contatos
                </button>
            </div>

            {buscaAberta && (
                <form id="busca-contato" role="search" className={styles.painel} onSubmit={adicionar}>

                    <label htmlFor="email-contato">email do usuário</label>
                    <div className={styles.campo}>
                        <input id="email-contato" type="email" autoComplete="off" autoFocus value={email} onChange={(event) => setEmail(event.target.value)} placeholder="colega@motomar.com.br" required />
                        <button type="submit" disabled={adicionando}>{adicionando ? "adicionando..." : "adicionar"}</button>
                    </div>

                    {aviso && (
                        <p className={aviso.tipo === "erro" ? styles.erro : styles.ok} role={aviso.tipo === "erro" ? "alert" : "status"}>
                            {aviso.texto}
                        </p>
                    )}

                </form>
            )}

            {listaAberta && (
                <div id="lista-contatos" className={styles.painel}>

                    <h2>seus contatos{!carregando && !erroLista && ` (${contatos.length})`}</h2>

                    {carregando ? (
                        <p className={styles.aviso}>Carregando...</p>
                    ) : erroLista ? (
                        <p className={styles.erro} role="alert">{erroLista}</p>
                    ) : contatos.length === 0 ? (
                        <p className={styles.aviso}>Você ainda não tem contatos.</p>
                    ) : (
                        <ul className={styles.lista}>
                            {contatos.map((contato) => (
                                <li key={contato.id}>
                                    <span className={styles.avatar} aria-hidden="true">
                                        {nomeDe(contato).charAt(0).toUpperCase()}
                                    </span>
                                    <span className={styles.dados}>
                                        <span className={styles.nome}>{nomeDe(contato)}</span>
                                        {contato.login && contato.email && <span className={styles.email}>{contato.email}</span>}
                                    </span>
                                    <button type="button" className={styles.botaoLinha} onClick={() => conversar(contato)} disabled={abrindoChat !== null}>
                                        {abrindoChat === contato.id ? "abrindo..." : "conversar"}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}

                </div>
            )}

        </section>

    );

}
