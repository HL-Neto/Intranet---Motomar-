"use client";

// O menu ⋮ do topo da coluna: quem está logado, "novo grupo" e "sair".
// Fecha com Esc, com clique fora e depois de escolher.
import { useEffect, useId, useRef, useState } from "react";
import styles from "./coluna.module.css";
import { IconeGrupo, IconeMenu, IconeSair } from "../Icones";
import { sair } from "../actions";

type Props = {
    nome: string;
    email: string | null;
    aoNovoGrupo: () => void;
};

export default function MenuDaConta({ nome, email, aoNovoGrupo }: Props) {

    const idMenu = useId();
    const [aberto, setAberto] = useState(false);
    const caixaRef = useRef<HTMLDivElement>(null);
    const botaoRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {

        if (!aberto) return;

        function aoClicarFora(evento: MouseEvent) {
            if (!caixaRef.current?.contains(evento.target as Node)) setAberto(false);
        }

        // Esc fecha só o menu (o painel aberto embaixo dele continua) e devolve o foco ao botão
        function aoTeclar(evento: KeyboardEvent) {
            if (evento.key !== "Escape") return;
            evento.stopPropagation();
            setAberto(false);
            botaoRef.current?.focus();
        }

        document.addEventListener("mousedown", aoClicarFora);
        document.addEventListener("keydown", aoTeclar, true);

        return () => {
            document.removeEventListener("mousedown", aoClicarFora);
            document.removeEventListener("keydown", aoTeclar, true);
        };

    }, [aberto]);

    return (

        <div ref={caixaRef} className={styles.menuCaixa}>

            <button
                ref={botaoRef}
                type="button"
                className={styles.botaoIcone}
                aria-label="Menu"
                title="Menu"
                aria-haspopup="menu"
                aria-expanded={aberto}
                aria-controls={idMenu}
                onClick={() => setAberto(!aberto)}
            >
                <IconeMenu />
            </button>

            {aberto && (
                <div id={idMenu} className={styles.menu} role="menu">

                    <div className={styles.menuConta}>
                        <span className={styles.menuNome}>{nome}</span>
                        {email && email !== nome && <span className={styles.menuEmail}>{email}</span>}
                    </div>

                    <button
                        type="button"
                        role="menuitem"
                        className={styles.menuItem}
                        autoFocus
                        onClick={() => {
                            setAberto(false);
                            aoNovoGrupo();
                        }}
                    >
                        <IconeGrupo tamanho={20} /> Novo grupo
                    </button>

                    <form action={sair}>
                        <button type="submit" role="menuitem" className={styles.menuItem}>
                            <IconeSair tamanho={20} /> Sair
                        </button>
                    </form>

                </div>
            )}

        </div>

    );

}
