"use client";

// Os painéis abertos (nova conversa, novo contato, novo grupo, dados da conversa), em pilha.
//
// A pilha mora no histórico do navegador (history.state.paineis): cada painel aberto é uma
// entrada a mais. Assim o voltar do celular (ou do navegador) fecha o painel de cima, como no app,
// em vez de sair da página e perder o que foi preenchido. O endereço não muda.
//
// O Next copia o estado dele para as entradas que criamos (app-router.js, pushState) e mantém
// o nosso ao voltar; uma navegação nova cria uma entrada sem painéis.
// O histórico é a verdade; o estado do React é o espelho que a tela desenha.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Painel = "nova-conversa" | "novo-contato" | "novo-grupo" | "novo-grupo-nome" | "dados";

type ContextoDosPaineis = {
    pilha: Painel[];
    abrir: (painel: Painel) => void;
    fechar: (painel: Painel) => void;
    fecharTopo: () => void;
    sincronizar: () => void;
};

const Contexto = createContext<ContextoDosPaineis | null>(null);

export function usePaineis(): ContextoDosPaineis {
    const contexto = useContext(Contexto);
    if (!contexto) throw new Error("usePaineis precisa estar dentro do ProvedorDePaineis");
    return contexto;
}

function lerPilha(): Painel[] {
    const estado = window.history.state as { paineis?: unknown } | null;
    return Array.isArray(estado?.paineis) ? (estado.paineis as Painel[]) : [];
}

export default function ProvedorDePaineis({ children }: { children: ReactNode }) {

    const [pilha, setPilha] = useState<Painel[]>([]);

    const sincronizar = useCallback(() => setPilha(lerPilha()), []);

    const abrir = useCallback((painel: Painel) => {
        const atual = lerPilha();
        if (atual.at(-1) === painel) return;
        const nova = [...atual, painel];
        window.history.pushState({ ...window.history.state, paineis: nova }, "");
        setPilha(nova);
    }, []);

    // Fecha o painel de cima voltando uma entrada (o popstate atualiza a tela).
    // Se o histórico já não tem painel (a página mudou), só limpa a tela: voltar sairia da página.
    const fecharTopo = useCallback(() => {
        if (lerPilha().length === 0) {
            setPilha([]);
            return;
        }
        window.history.back();
    }, []);

    // Fecha um painel específico: se é o de cima, volta; se está embaixo de outro, tira da pilha
    // sem mexer no resto (ex.: dados da conversa aberto e o "nova conversa" embaixo dele).
    const fechar = useCallback((painel: Painel) => {
        const atual = lerPilha();
        if (atual.at(-1) === painel) {
            window.history.back();
            return;
        }
        const nova = atual.filter((p) => p !== painel);
        if (nova.length !== atual.length) {
            window.history.replaceState({ ...window.history.state, paineis: nova }, "");
        }
        setPilha((desenhada) => desenhada.filter((p) => p !== painel));
    }, []);

    // Ao montar (a página pode ter sido recarregada com painel aberto) e a cada voltar/avançar
    useEffect(() => {
        sincronizar();
        window.addEventListener("popstate", sincronizar);
        return () => window.removeEventListener("popstate", sincronizar);
    }, [sincronizar]);

    // Esc fecha o painel de cima (o menu ⋮ trata o próprio Esc antes e não deixa chegar aqui)
    useEffect(() => {
        if (pilha.length === 0) return;
        function aoTeclar(evento: KeyboardEvent) {
            if (evento.key === "Escape" && !evento.defaultPrevented) fecharTopo();
        }
        document.addEventListener("keydown", aoTeclar);
        return () => document.removeEventListener("keydown", aoTeclar);
    }, [pilha.length, fecharTopo]);

    const valor = useMemo(() => ({ pilha, abrir, fechar, fecharTopo, sincronizar }), [pilha, abrir, fechar, fecharTopo, sincronizar]);

    return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;

}
