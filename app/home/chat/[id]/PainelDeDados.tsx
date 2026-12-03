"use client";

// Moldura do painel de dados (grupo ou contato): faixa preta com ✕ e o título, corpo rolável.
// Fecha pelo ✕, pelo Esc ou pelo voltar do navegador (os dois últimos ficam no ProvedorDePaineis).
import { useEffect, useId, useRef, type ReactNode } from "react";
import painel from "../../painel.module.css";
import { IconeFechar } from "../../Icones";
import { usePaineis } from "../../ProvedorDePaineis";

type Props = {
    titulo: string;   // "Dados do grupo" ou "Dados do contato"
    children: ReactNode;
};

export default function PainelDeDados({ titulo, children }: Props) {

    const { fechar } = usePaineis();
    const idDoTitulo = useId();
    const botaoFechar = useRef<HTMLButtonElement>(null);

    // Ao abrir, o foco vai para o ✕: quem usa teclado já está dentro do painel
    useEffect(() => {
        botaoFechar.current?.focus({ preventScroll: true });
    }, []);

    return (

        <section className={`${painel.painel} ${painel.daDireita}`} aria-labelledby={idDoTitulo}>

            <header className={painel.cabecalho}>
                <button ref={botaoFechar} type="button" className={painel.botaoIcone} onClick={() => fechar("dados")} aria-label="Fechar">
                    <IconeFechar />
                </button>
                <h2 id={idDoTitulo}>{titulo}</h2>
            </header>

            <div className={painel.corpo}>{children}</div>

        </section>

    );

}
