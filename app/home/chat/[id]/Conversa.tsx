"use client";

// A tela do chat. Junta as partes (cabeçalho, lista de mensagens, caixa de texto)
// e decide o que acontece ao enviar e ao baixar. Quem fala com o banco é o app/lib/chat.ts.
import { useState } from "react";
import styles from "./chat.module.css";
import Cabecalho from "./Cabecalho";
import CaixaDeTexto from "./CaixaDeTexto";
import ListaDeMensagens from "./ListaDeMensagens";
import { useMensagens } from "./useMensagens";
import { concluirDownload, enviarArquivo, enviarTexto, type Mensagem, type Outro } from "../../../lib/chat";
import { nomeDe } from "../../../lib/contatos";

type Props = {
    chatId: string;
    meuId: string;
    outro: Outro;
};

export default function Conversa({ chatId, meuId, outro }: Props) {

    const chat = useMensagens(chatId);
    const [enviando, setEnviando] = useState(false);
    const [erro, setErro] = useState("");

    // Arquivos que eu enviei nesta visita à página: aparecem sem baixar, porque já estão no meu computador.
    // Fica só na memória; ao recarregar a página, some daqui (o original continua no computador).
    const [enviadosAgora, setEnviadosAgora] = useState<Record<string, File>>({});

    const nomeDoOutro = nomeDe(outro);


    // Devolve true se enviou (a caixa de texto só se limpa nesse caso)
    async function aoEnviarTexto(texto: string): Promise<boolean> {

        setEnviando(true);
        setErro("");

        const resultado = await enviarTexto(chatId, texto);

        setEnviando(false);

        if (!resultado.ok) {
            setErro(resultado.erro);
            return false;
        }

        chat.atualizar(resultado.dados);
        return true;

    }


    // Usado pelo clipe da caixa de texto e pelo botão "reenviar" de um arquivo expirado
    async function aoEnviarArquivo(arquivo: File) {

        setEnviando(true);
        setErro("");

        const resultado = await enviarArquivo(chatId, arquivo);

        setEnviando(false);

        if (!resultado.ok) {
            setErro(resultado.erro);
            return;
        }

        const mensagem = resultado.dados;
        setEnviadosAgora((atuais) => ({ ...atuais, [mensagem.id]: arquivo }));
        chat.atualizar(mensagem);

    }


    // Depois que o destinatário salvou o arquivo no computador: tira do servidor
    async function aoConcluirDownload(mensagem: Mensagem) {

        const resultado = await concluirDownload(mensagem);

        if (!resultado.ok) {
            setErro(resultado.erro);
            return;
        }

        chat.atualizar({ ...mensagem, arquivo_path: null, baixado_em: new Date().toISOString() });

    }


    const erroNaTela = erro || chat.erro;

    return (

        <section className={styles.conversa}>

            <Cabecalho outro={outro} aoErrar={setErro} />

            <ListaDeMensagens
                mensagens={chat.mensagens}
                meuId={meuId}
                nomeDoOutro={nomeDoOutro}
                carregando={chat.carregando}
                temAnteriores={chat.temAnteriores}
                carregandoAnteriores={chat.carregandoAnteriores}
                enviadosAgora={enviadosAgora}
                aoCarregarAnteriores={chat.carregarAnteriores}
                aoConcluirDownload={aoConcluirDownload}
                aoReenviar={aoEnviarArquivo}
            />

            {erroNaTela && <p className={styles.erro} role="alert">{erroNaTela}</p>}

            <CaixaDeTexto
                nomeDoOutro={nomeDoOutro}
                enviando={enviando}
                aoEnviarTexto={aoEnviarTexto}
                aoEnviarArquivo={aoEnviarArquivo}
            />

        </section>

    );

}
