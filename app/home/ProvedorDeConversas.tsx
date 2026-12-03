"use client";

// Guarda a lista de conversas para a coluna da esquerda e para a conversa aberta.
// A coluna fica montada enquanto se navega, então a lista precisa saber se atualizar sozinha:
//   * mensagem nova em qualquer conversa minha (tempo real)
//   * voltar para a aba (pode ter lido ou recebido algo em outro aparelho)
//   * a conversa aberta mudar (inclusive ao sair de um grupo, quando a conversa fecha)
//   * a própria tela pedir (adicionou contato, criou grupo...)
// Várias recargas pedidas em sequência viram uma só, para uma rajada no Avisos não virar
// uma consulta por mensagem.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { listarConversas, ouvirTodasAsConversas, type ItemConversa } from "../lib/chat";
import { tituloDaAba, totalDeNaoLidas } from "../lib/textos";

const ESPERA_DA_RECARGA = 400;

type ContextoDaLista = {
    conversas: ItemConversa[];
    carregando: boolean;
    erro: string;
    aberta: string | null;
    definirAberta: (id: string | null) => void;
    recarregar: () => void;
    zerarNaoLidas: (chatId: string) => void;
};

const Contexto = createContext<ContextoDaLista | null>(null);

export function useConversas(): ContextoDaLista {
    const contexto = useContext(Contexto);
    if (!contexto) throw new Error("useConversas precisa estar dentro do ProvedorDeConversas");
    return contexto;
}

export default function ProvedorDeConversas({ children }: { children: ReactNode }) {

    const [conversas, setConversas] = useState<ItemConversa[]>([]);
    const [carregando, setCarregando] = useState(true);
    const [erro, setErro] = useState("");
    const [aberta, setAberta] = useState<string | null>(null);

    // Cada busca ganha um número: se uma resposta antiga chegar depois de uma mais nova, é ignorada
    const ultimoPedido = useRef(0);
    const recargaMarcada = useRef<ReturnType<typeof setTimeout> | null>(null);

    const buscar = useCallback(async () => {
        const pedido = ++ultimoPedido.current;
        const resultado = await listarConversas();
        if (pedido !== ultimoPedido.current) return;

        if (resultado.ok) {
            setErro("");
            setConversas(resultado.dados);
        } else {
            setErro(resultado.erro);
        }
        setCarregando(false);
    }, []);

    // Se já tem uma recarga marcada, ela acontece depois deste pedido e já pega a mudança
    const recarregar = useCallback(() => {
        if (recargaMarcada.current) return;
        recargaMarcada.current = setTimeout(() => {
            recargaMarcada.current = null;
            buscar();
        }, ESPERA_DA_RECARGA);
    }, [buscar]);


    // Ao abrir: busca na hora, passa a ouvir as mensagens novas e a perceber a volta para a aba
    useEffect(() => {

        buscar();
        const pararDeOuvir = ouvirTodasAsConversas(recarregar);

        function aoVoltarParaAba() {
            if (document.visibilityState === "visible") recarregar();
        }
        document.addEventListener("visibilitychange", aoVoltarParaAba);

        return () => {
            pararDeOuvir();
            document.removeEventListener("visibilitychange", aoVoltarParaAba);
            if (recargaMarcada.current) clearTimeout(recargaMarcada.current);
            recargaMarcada.current = null;
            ultimoPedido.current++;   // uma resposta que ainda vai chegar não mexe mais no estado
        };

    }, [buscar, recarregar]);


    // Trocou a conversa aberta (ou fechou): a lista pode ter mudado (saí de um grupo, li...)
    const primeiraVez = useRef(true);
    useEffect(() => {
        if (primeiraVez.current) {
            primeiraVez.current = false;
            return;
        }
        recarregar();
    }, [aberta, recarregar]);


    // O total de não lidas no título da aba, sem a conversa que está aberta
    useEffect(() => {
        document.title = tituloDaAba(totalDeNaoLidas(conversas, aberta));
    }, [conversas, aberta]);


    // Li a conversa: o contador some na hora, sem esperar a próxima recarga
    const zerarNaoLidas = useCallback((chatId: string) => {
        setConversas((atuais) => atuais.map((c) => (c.chat_id === chatId && c.nao_lidas > 0 ? { ...c, nao_lidas: 0 } : c)));
    }, []);

    const valor = useMemo<ContextoDaLista>(
        () => ({ conversas, carregando, erro, aberta, definirAberta: setAberta, recarregar, zerarNaoLidas }),
        [conversas, carregando, erro, aberta, recarregar, zerarNaoLidas]
    );

    return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;

}
