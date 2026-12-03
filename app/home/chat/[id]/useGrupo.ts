// Hook do grupo: guarda os dados do grupo e a lista de membros, e sabe recarregar os dois.
// No chat a dois (inicial nulo) não faz nada. No Avisos não carrega membros: pode ser a empresa inteira.
import { useCallback, useEffect, useState } from "react";
import { buscarInfoGrupo, listarMembros, type InfoGrupo, type Membro } from "../../../lib/grupos";

export function useGrupo(chatId: string, inicial: InfoGrupo | null) {

    const [grupo, setGrupo] = useState<InfoGrupo | null>(inicial);
    const [membros, setMembros] = useState<Membro[]>([]);
    const [saiu, setSaiu] = useState(false);

    const eGrupo = inicial !== null;
    const eAvisos = inicial?.tipo === "avisos";

    // Busca os membros de novo (fora do Avisos). Fica estável para quem a usa num efeito.
    const carregarMembros = useCallback(async (): Promise<Membro[] | null> => {
        if (!eGrupo || eAvisos) return null;
        const resultado = await listarMembros(chatId);
        return resultado.ok ? resultado.dados : null;
    }, [chatId, eGrupo, eAvisos]);

    // Ao abrir: carrega os membros
    useEffect(() => {

        let ativo = true;

        carregarMembros().then((lista) => {
            if (ativo && lista) setMembros(lista);
        });

        return () => { ativo = false; };

    }, [carregarMembros]);

    // Chamado quando chega mensagem de sistema ou um envio falha: se eu fui removido, "saiu" liga.
    // Devolve true quando não sou mais do grupo: quem chamou não precisa mostrar erro, a tela vai embora.
    const recarregar = useCallback(async (): Promise<boolean> => {

        if (!eGrupo) return false;

        const resultado = await buscarInfoGrupo(chatId);
        if (!resultado.ok) return false;

        if (resultado.dados === null) {
            setSaiu(true);
            return true;
        }

        setGrupo(resultado.dados);

        const lista = await carregarMembros();
        if (lista) setMembros(lista);

        return false;

    }, [chatId, eGrupo, carregarMembros]);

    return { grupo, membros, saiu, recarregar };

}
