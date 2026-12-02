// Hook = função do React que guarda estado e reage a mudanças. Este cuida das mensagens do chat:
// carrega as mais recentes, ouve as novas em tempo real e carrega as anteriores quando pedido.
import { useEffect, useRef, useState } from "react";
import { buscarMensagens, MENSAGENS_POR_VEZ, ouvirMensagens, type Mensagem } from "../../../lib/chat";

// Junta mensagens novas às atuais sem repetir (a mesma pode chegar pelo envio e pelo tempo real)
// e deixa em ordem, da mais antiga para a mais nova
function juntar(atuais: Mensagem[], novas: Mensagem[]): Mensagem[] {

    const porId = new Map(atuais.map((m) => [m.id, m]));

    for (const nova of novas) {
        porId.set(nova.id, { ...porId.get(nova.id), ...nova });
    }

    return [...porId.values()].sort((a, b) =>
        Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id)
    );

}

export function useMensagens(chatId: string, aoChegarSistema?: () => void) {

    const [mensagens, setMensagens] = useState<Mensagem[]>([]);
    const [carregando, setCarregando] = useState(true);
    const [carregandoAnteriores, setCarregandoAnteriores] = useState(false);
    const [temAnteriores, setTemAnteriores] = useState(false);
    const [erro, setErro] = useState("");

    // Guardada num ref para o canal não ser refeito a cada render: o efeito do canal só depende do chatId
    const aoChegarSistemaRef = useRef(aoChegarSistema);
    useEffect(() => {
        aoChegarSistemaRef.current = aoChegarSistema;
    });

    // Coloca ou atualiza mensagens na lista (usado ao enviar, baixar e pelo tempo real)
    function atualizar(...novas: Mensagem[]) {
        setMensagens((atuais) => juntar(atuais, novas));
    }

    // Ao abrir o chat: busca as mais recentes e começa a ouvir. Ao sair: para de ouvir.
    useEffect(() => {

        let ativo = true;

        buscarMensagens(chatId).then((resultado) => {
            if (!ativo) return;
            if (!resultado.ok) {
                setErro(resultado.erro);
            } else {
                setMensagens((atuais) => juntar(atuais, resultado.dados));
                setTemAnteriores(resultado.dados.length === MENSAGENS_POR_VEZ);
            }
            setCarregando(false);
        });

        const pararDeOuvir = ouvirMensagens(chatId, (mensagem) => {
            setMensagens((atuais) => juntar(atuais, [mensagem]));
            // "Fulano saiu", "você foi removido"...: a tela precisa reler o grupo
            if (mensagem.tipo === "sistema") aoChegarSistemaRef.current?.();
        });

        return () => {
            ativo = false;
            pararDeOuvir();
        };

    }, [chatId]);

    async function carregarAnteriores() {

        const maisAntiga = mensagens[0];
        if (!maisAntiga) return;

        setCarregandoAnteriores(true);
        const resultado = await buscarMensagens(chatId, maisAntiga.created_at);
        setCarregandoAnteriores(false);

        if (!resultado.ok) {
            setErro(resultado.erro);
            return;
        }

        atualizar(...resultado.dados);
        setTemAnteriores(resultado.dados.length === MENSAGENS_POR_VEZ);

    }

    return { mensagens, carregando, carregandoAnteriores, temAnteriores, erro, carregarAnteriores, atualizar };

}
