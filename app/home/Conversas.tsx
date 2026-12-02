"use client";

// Lista de conversas da home. Aparece também quem me mandou mensagem sem estar nos meus contatos,
// com o botão para adicionar (eu decido). Atualiza sozinha quando chega mensagem nova.
import Link from "next/link";
import { useEffect, useState } from "react";
import styles from "./home.module.css";
import { listarConversas, ouvirTodasAsConversas, type ItemConversa } from "../lib/chat";
import { adicionarContato, nomeDe } from "../lib/contatos";
import NovoGrupo from "./NovoGrupo";

// O que aparece embaixo do nome nas conversas que não são entre duas pessoas
const LEGENDA: Record<string, string> = {
    grupo: "grupo",
    setor: "setor",
    avisos: "avisos da empresa",
};

export default function Conversas({ meuId }: { meuId: string }) {

    const [conversas, setConversas] = useState<ItemConversa[]>([]);
    const [carregando, setCarregando] = useState(true);
    const [erro, setErro] = useState("");
    const [adicionando, setAdicionando] = useState<string | null>(null);


    // Ao abrir a home: carrega e passa a ouvir mensagens novas. Ao sair: para de ouvir.
    useEffect(() => {

        let ativo = true;

        async function carregar() {
            const resultado = await listarConversas();
            if (!ativo) return;

            if (resultado.ok) {
                setErro("");
                setConversas(resultado.dados);
            } else {
                setErro(resultado.erro);
            }
            setCarregando(false);
        }

        carregar();
        const pararDeOuvir = ouvirTodasAsConversas(carregar);

        return () => {
            ativo = false;
            pararDeOuvir();
        };

    }, []);


    async function adicionarAosContatos(conversa: ItemConversa) {

        if (!conversa.email) return;

        setAdicionando(conversa.outro_id);
        setErro("");

        const resultado = await adicionarContato(conversa.email);

        setAdicionando(null);

        // "já existe" também serve: o que importa é a pessoa estar nos contatos
        if (!resultado.ok && resultado.codigo !== "contato_ja_existe") {
            setErro(resultado.erro);
            return;
        }

        setConversas((atuais) => atuais.map((c) => c.outro_id === conversa.outro_id ? { ...c, e_contato: true } : c));

    }


    return (

        <section className={`${styles.painel} ${styles.conversas}`} aria-labelledby="titulo-conversas">

            <h2 id="titulo-conversas">conversas</h2>

            <NovoGrupo meuId={meuId} />

            {erro && <p className={styles.erro} role="alert">{erro}</p>}

            {carregando ? (
                <p className={styles.aviso}>Carregando...</p>
            ) : conversas.length === 0 ? (
                <p className={styles.aviso}>Nenhuma conversa ainda. Abra a lista de contatos e clique em conversar.</p>
            ) : (
                <ul className={styles.lista}>
                    {conversas.map((conversa) => {
                        const direto = conversa.tipo === "direto";
                        const nome = direto ? nomeDe(conversa) : (conversa.nome ?? "Sem nome");
                        return (
                            <li key={conversa.chat_id} className={conversa.tipo === "avisos" ? styles.fixo : undefined}>
                                <Link href={`/home/chat/${conversa.chat_id}`} className={styles.abrirConversa}>
                                    <span className={styles.avatar} aria-hidden="true">{nome.charAt(0).toUpperCase()}</span>
                                    <span className={styles.dados}>
                                        <span className={styles.nome}>{nome}</span>
                                        {!direto
                                            ? <span className={styles.email}>{LEGENDA[conversa.tipo]}</span>
                                            : conversa.e_contato
                                                ? <span className={styles.email}>{conversa.email}</span>
                                                : <span className={styles.naoContato}>Não está nos seus contatos</span>}
                                    </span>
                                </Link>
                                {direto && !conversa.e_contato && (
                                    <button type="button" className={styles.botaoLinha} onClick={() => adicionarAosContatos(conversa)} disabled={adicionando !== null}>
                                        {adicionando === conversa.outro_id ? "adicionando..." : "adicionar aos contatos"}
                                    </button>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}

        </section>

    );

}
