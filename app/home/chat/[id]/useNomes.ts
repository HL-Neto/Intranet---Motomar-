// Hook dos nomes: guarda os nomes já conhecidos (id -> nome) e busca só os ids que faltam.
import { useEffect, useState } from "react";
import { buscarNomes } from "../../../lib/perfis";

export function useNomes(ids: string[]): Record<string, string> {

    const [nomes, setNomes] = useState<Record<string, string>>({});

    // Chave estável: os mesmos ids em outra ordem (ou repetidos) dão a mesma chave e não buscam de novo
    const chave = [...new Set(ids)].sort().join(",");

    useEffect(() => {

        const faltam = chave ? chave.split(",").filter((id) => !(id in nomes)) : [];
        if (faltam.length === 0) return;

        let ativo = true;

        buscarNomes(faltam).then((resultado) => {
            if (ativo && resultado.ok) {
                setNomes((atuais) => ({ ...atuais, ...resultado.dados }));
            }
        });

        return () => { ativo = false; };

        // "nomes" fica de fora de propósito: ele muda ao receber a resposta, e isso não deve buscar de novo
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [chave]);

    return nomes;

}
