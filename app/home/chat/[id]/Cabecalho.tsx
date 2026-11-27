"use client";

// Topo da conversa: voltar, quem é a outra pessoa e, se ela não está nos meus contatos,
// o botão para adicionar (é a pessoa que recebeu a conversa que decide).
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import styles from "./chat.module.css";
import type { Outro } from "../../../lib/chat";
import { adicionarContato, nomeDe } from "../../../lib/contatos";

type Props = {
    outro: Outro;
    aoErrar: (texto: string) => void;
};

export default function Cabecalho({ outro, aoErrar }: Props) {

    const [eContato, setEContato] = useState(outro.e_contato);
    const [adicionando, setAdicionando] = useState(false);

    const nome = nomeDe(outro);

    async function adicionar() {

        if (!outro.email) return;

        setAdicionando(true);
        const resultado = await adicionarContato(outro.email);
        setAdicionando(false);

        // "já existe" também serve: o que importa é a pessoa estar nos contatos
        if (!resultado.ok && resultado.codigo !== "contato_ja_existe") {
            aoErrar(resultado.erro);
            return;
        }

        setEContato(true);

    }

    return (

        <header className={styles.cabecalho}>

            <Link href="/home" className={styles.voltar} aria-label="Voltar para o início">
                <Image src="/icones/seta-voltar.svg" alt="" width={20} height={20} />
            </Link>

            <span className={styles.avatar} aria-hidden="true">{nome.charAt(0).toUpperCase()}</span>

            <div className={styles.quem}>
                <h1>{nome}</h1>
                {outro.login && outro.email && <span>{outro.email}</span>}
            </div>

            {!eContato && (
                <button type="button" className={styles.adicionar} onClick={adicionar} disabled={adicionando}>
                    {adicionando ? "adicionando..." : "adicionar aos contatos"}
                </button>
            )}

        </header>

    );

}
