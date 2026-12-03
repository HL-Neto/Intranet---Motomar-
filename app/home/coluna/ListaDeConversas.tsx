"use client";

// A lista de conversas da coluna: avatar, nome, hora, prévia da última mensagem e não lidas.
// O Avisos vem sempre primeiro (o banco já ordena assim) e tem o ícone de fixado.
import Link from "next/link";
import styles from "./coluna.module.css";
import Avatar, { tipoDeAvatar } from "../Avatar";
import { IconeFixado } from "../Icones";
import { useConversas } from "../ProvedorDeConversas";
import type { ItemConversa } from "../../lib/chat";
import { nomeDe } from "../../lib/contatos";
import { horaNaLista } from "../../lib/datas";
import { combinaComBusca, previaDaConversa } from "../../lib/textos";

export type Filtro = "tudo" | "nao-lidas" | "grupos";

// No chat a dois o nome é o da outra pessoa; nos outros, o do grupo
export function nomeDaConversa(conversa: ItemConversa): string {
    return conversa.tipo === "direto" ? nomeDe(conversa) : (conversa.nome ?? "Sem nome");
}

function passaNoFiltro(conversa: ItemConversa, filtro: Filtro): boolean {
    if (filtro === "nao-lidas") return conversa.nao_lidas > 0;
    if (filtro === "grupos") return conversa.tipo === "grupo" || conversa.tipo === "setor";
    return true;
}

export default function ListaDeConversas({ busca, filtro }: { busca: string; filtro: Filtro }) {

    const { conversas, carregando, erro, aberta } = useConversas();

    const visiveis = conversas.filter(
        (c) => passaNoFiltro(c, filtro) && combinaComBusca({ login: nomeDaConversa(c), email: c.email }, busca)
    );

    if (carregando) {
        return <p className={styles.aviso}>Carregando...</p>;
    }

    return (

        <div className={styles.rolagem}>

            {erro && <p className={styles.erro} role="alert">{erro}</p>}

            {conversas.length === 0 ? (
                !erro && <p className={styles.aviso}>Nenhuma conversa ainda. Toque em ✎ para começar uma.</p>
            ) : visiveis.length === 0 ? (
                <p className={styles.aviso}>Nenhuma conversa encontrada.</p>
            ) : (
                <ul className={styles.conversas}>
                    {visiveis.map((conversa) => {

                        const nome = nomeDaConversa(conversa);
                        const estaAberta = conversa.chat_id === aberta;
                        // a conversa aberta já está sendo lida: o contador não aparece nela
                        const naoLidas = estaAberta ? 0 : conversa.nao_lidas;
                        const previa = previaDaConversa(conversa);

                        return (
                            <li key={conversa.chat_id}>
                                <Link
                                    href={`/home/chat/${conversa.chat_id}`}
                                    className={`${styles.conversa} ${naoLidas > 0 ? styles.comNaoLidas : ""}`}
                                    aria-current={estaAberta ? "page" : undefined}
                                >
                                    <Avatar nome={nome} tipo={tipoDeAvatar(conversa.tipo)} />
                                    <span className={styles.corpo}>
                                        <span className={styles.linhaDeCima}>
                                            <span className={styles.nome}>{nome}</span>
                                            <span className={styles.hora}>{horaNaLista(conversa.ultima_em)}</span>
                                        </span>
                                        <span className={styles.linhaDeBaixo}>
                                            <span className={styles.previa}>{previa}</span>
                                            {conversa.tipo === "avisos" && (
                                                <span className={styles.fixado} title="Fixado">
                                                    <IconeFixado tamanho={16} />
                                                    <span className={styles.escondido}>fixado</span>
                                                </span>
                                            )}
                                            {naoLidas > 0 && (
                                                <span className={styles.contador}>
                                                    {naoLidas > 99 ? "99+" : naoLidas}
                                                    <span className={styles.escondido}> {naoLidas === 1 ? "não lida" : "não lidas"}</span>
                                                </span>
                                            )}
                                        </span>
                                    </span>
                                </Link>
                            </li>
                        );

                    })}
                </ul>
            )}

        </div>

    );

}
