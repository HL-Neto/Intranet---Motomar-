"use client";

// A tela do chat. Junta as partes (cabeçalho, lista de mensagens, caixa de texto)
// e decide o que acontece ao enviar e ao baixar. Quem fala com o banco é o app/lib/chat.ts.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./chat.module.css";
import Cabecalho from "./Cabecalho";
import CabecalhoDoGrupo from "./CabecalhoDoGrupo";
import CaixaDeTexto from "./CaixaDeTexto";
import DadosDoGrupo from "./DadosDoGrupo";
import ListaDeMensagens from "./ListaDeMensagens";
import { useGrupo } from "./useGrupo";
import { useMensagens } from "./useMensagens";
import { useNomes } from "./useNomes";
import { concluirDownload, enviarArquivo, enviarTexto, modoDe, type Mensagem, type ModoDaConversa } from "../../../lib/chat";
import { nomeDe } from "../../../lib/contatos";
import { possoEnviar, type DadosDaConversa } from "../../../lib/grupos";
import { resumoDosMembros } from "../../../lib/textos";

type Props = {
    chatId: string;
    meuId: string;
    dados: DadosDaConversa;
};

export default function Conversa({ chatId, meuId, dados }: Props) {

    const router = useRouter();

    // Chat a dois: inicial nulo, o hook não faz nada
    const { grupo, membros, saiu, recarregar } = useGrupo(chatId, dados.tipo === "grupo" ? dados.grupo : null);
    const chat = useMensagens(chatId, recarregar);

    // Painel de dados do grupo: quando aberto, ocupa o lugar da lista de mensagens
    const [dadosAbertos, setDadosAbertos] = useState(false);
    const [enviando, setEnviando] = useState(false);
    const [erro, setErro] = useState("");

    // Arquivos que eu enviei nesta visita à página: aparecem sem baixar, porque já estão no meu computador.
    // Fica só na memória; ao recarregar a página, some daqui (o original continua no computador).
    const [enviadosAgora, setEnviadosAgora] = useState<Record<string, File>>({});

    const modo: ModoDaConversa = dados.tipo === "direto" ? "direto" : modoDe(dados.grupo.tipo);

    // No chat a dois: o nome da outra pessoa. Nos grupos: o nome do grupo (e ninguém em particular como destinatário).
    const nomeDoDestinatario = dados.tipo === "direto" ? nomeDe(dados.outro) : null;
    const titulo = dados.tipo === "direto" ? nomeDe(dados.outro) : (grupo ?? dados.grupo).nome;

    // Nomes dos autores das mensagens que não são minhas nem de sistema (no chat a dois não precisa).
    // Autor nulo é conta apagada: não há nome para buscar (o balão mostra "Conta removida").
    const nomes = useNomes(
        dados.tipo === "direto"
            ? []
            : chat.mensagens.flatMap((m) => (m.tipo !== "sistema" && m.autor_id !== null && m.autor_id !== meuId ? [m.autor_id] : []))
    );

    // Fui removido do grupo: volta para a home
    useEffect(() => {
        if (saiu) router.replace("/home");
    }, [saiu, router]);


    // Devolve true se enviou (a caixa de texto só se limpa nesse caso)
    async function aoEnviarTexto(texto: string): Promise<boolean> {

        setEnviando(true);
        setErro("");

        const resultado = await enviarTexto(chatId, texto);

        setEnviando(false);

        if (!resultado.ok) {
            // num grupo, o envio pode falhar porque fui removido: relê o grupo antes de mostrar o erro.
            // Se fui removido, a tela volta para a home e o erro do banco (sem frase) não aparece.
            const fuiRemovido = dados.tipo === "grupo" && await recarregar();
            if (!fuiRemovido) setErro(resultado.erro);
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
            // igual ao texto: se fui removido do grupo, não mostra o erro
            const fuiRemovido = dados.tipo === "grupo" && await recarregar();
            if (!fuiRemovido) setErro(resultado.erro);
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

        // Sempre: o meu download. Só quando todos baixaram: o arquivo saiu do servidor
        const agora = new Date().toISOString();
        chat.atualizar(
            resultado.dados.todosBaixaram
                ? { ...mensagem, meu_download_em: agora, arquivo_path: null, baixado_em: agora }
                : { ...mensagem, meu_download_em: agora }
        );

    }


    const erroNaTela = erro || chat.erro;

    // Resumo do topo: no Avisos só a contagem; nos outros, quem participa (menos eu), por ordem de entrada
    let resumo = "";
    if (grupo) {
        resumo = grupo.tipo === "avisos"
            ? `${grupo.membros} membros`
            : resumoDosMembros(
                membros
                    .filter((m) => m.user_id !== meuId)
                    .sort((a, b) => Date.parse(a.entrou_em) - Date.parse(b.entrou_em))
                    .map(nomeDe)
            );
    }

    const posso = dados.tipo === "direto" || (grupo ? possoEnviar(grupo) : false);

    return (

        <section className={styles.conversa}>

            {dados.tipo === "direto" ? (
                <Cabecalho outro={dados.outro} aoErrar={setErro} />
            ) : (
                grupo && <CabecalhoDoGrupo grupo={grupo} resumo={resumo} aoAbrirDados={() => setDadosAbertos(true)} />
            )}

            {dadosAbertos && grupo ? (
                <DadosDoGrupo
                    chatId={chatId}
                    meuId={meuId}
                    grupo={grupo}
                    membros={membros}
                    aoMudar={recarregar}
                    aoFechar={() => setDadosAbertos(false)}
                />
            ) : (
                <ListaDeMensagens
                    mensagens={chat.mensagens}
                    meuId={meuId}
                    titulo={titulo}
                    modo={modo}
                    nomes={nomes}
                    nomeDoDestinatario={nomeDoDestinatario}
                    carregando={chat.carregando}
                    temAnteriores={chat.temAnteriores}
                    carregandoAnteriores={chat.carregandoAnteriores}
                    enviadosAgora={enviadosAgora}
                    aoCarregarAnteriores={chat.carregarAnteriores}
                    aoConcluirDownload={aoConcluirDownload}
                    aoReenviar={aoEnviarArquivo}
                />
            )}

            {!dadosAbertos && erroNaTela && <p className={styles.erro} role="alert">{erroNaTela}</p>}

            {dadosAbertos ? null : posso ? (
                <CaixaDeTexto
                    destino={titulo}
                    enviando={enviando}
                    aoEnviarTexto={aoEnviarTexto}
                    aoEnviarArquivo={aoEnviarArquivo}
                />
            ) : (
                <p className={styles.bloqueado}>
                    {grupo?.tipo === "avisos"
                        ? `Só ${grupo.responsavel ?? "o responsável"} envia avisos`
                        : "Só admins podem enviar mensagens"}
                </p>
            )}

        </section>

    );

}
