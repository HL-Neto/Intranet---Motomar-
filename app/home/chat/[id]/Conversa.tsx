"use client";

// A tela do chat. Junta as partes (cabeçalho, lista de mensagens, caixa de texto, painel de dados)
// e decide o que acontece ao enviar, baixar, arrastar e colar. Quem fala com o banco é o app/lib.
// Também conversa com a lista da esquerda: diz qual conversa está aberta, marca como lida
// e pede para a lista se atualizar quando algo muda aqui.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./chat.module.css";
import Cabecalho from "./Cabecalho";
import CaixaDeTexto from "./CaixaDeTexto";
import DadosDoContato from "./DadosDoContato";
import DadosDoGrupo from "./DadosDoGrupo";
import FaixaNaoContato from "./FaixaNaoContato";
import ListaDeMensagens from "./ListaDeMensagens";
import { useGrupo } from "./useGrupo";
import { useMensagens } from "./useMensagens";
import { useNomes } from "./useNomes";
import { tipoDeAvatar } from "../../Avatar";
import { useConversas } from "../../ProvedorDeConversas";
import { usePaineis } from "../../ProvedorDePaineis";
import { concluirDownload, enviarArquivo, enviarTexto, marcarComoLida, modoDe, type Mensagem, type ModoDaConversa } from "../../../lib/chat";
import { adicionarContato, nomeDe } from "../../../lib/contatos";
import { possoEnviar, type DadosDaConversa } from "../../../lib/grupos";
import { resumoDosMembros } from "../../../lib/textos";

type Props = {
    chatId: string;
    meuId: string;
    dados: DadosDaConversa;
};

export default function Conversa({ chatId, meuId, dados }: Props) {

    const router = useRouter();
    const { definirAberta, recarregar: recarregarLista, zerarNaoLidas } = useConversas();
    const { pilha, abrir, sincronizar } = usePaineis();

    // Chat a dois: inicial nulo, o hook não faz nada
    const { grupo, membros, saiu, recarregar } = useGrupo(chatId, dados.tipo === "grupo" ? dados.grupo : null);
    const chat = useMensagens(chatId, recarregar);

    const [enviando, setEnviando] = useState(false);
    const [erro, setErro] = useState("");

    // Chat a dois: a outra pessoa está nos meus contatos? (a faixa e o painel de dados usam)
    const [eContato, setEContato] = useState(dados.tipo === "direto" ? dados.outro.e_contato : true);
    const [adicionandoContato, setAdicionandoContato] = useState(false);
    const [erroDoContato, setErroDoContato] = useState("");

    // Arrastando arquivo por cima da conversa (o contador ignora entrar e sair dos filhos)
    const [arrastando, setArrastando] = useState(false);
    const profundidadeDoArraste = useRef(0);

    // Arquivos que eu enviei nesta visita à página: aparecem sem baixar, porque já estão no meu computador.
    // Fica só na memória; ao recarregar a página, some daqui (o original continua no computador).
    const [enviadosAgora, setEnviadosAgora] = useState<Record<string, File>>({});

    const modo: ModoDaConversa = dados.tipo === "direto" ? "direto" : modoDe(dados.grupo.tipo);
    const dadosAbertos = pilha.includes("dados");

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


    // Esta é a conversa aberta: a lista destaca e não mostra contador nela.
    // Ao abrir, os painéis que vieram de outra página (ex.: "nova conversa") fecham.
    useEffect(() => {
        sincronizar();
        definirAberta(chatId);
        return () => definirAberta(null);
    }, [chatId, definirAberta, sincronizar]);

    // Fui removido do grupo: volta para a home (a lista se atualiza quando a conversa fecha)
    useEffect(() => {
        if (saiu) router.replace("/home");
    }, [saiu, router]);

    // Marca como lida até a mensagem mais nova que está na tela: ao carregar, a cada mensagem nova
    // e ao voltar para a aba. Com a aba escondida, espera (a pessoa não viu).
    // Erro aqui não aparece: no pior caso, o contador volta na próxima recarga da lista.
    const maisNova = chat.mensagens.at(-1)?.created_at;
    useEffect(() => {

        if (chat.carregando || !maisNova) return;
        const ate = maisNova;

        function marcar() {
            if (document.visibilityState !== "visible") return;
            marcarComoLida(chatId, ate);
            zerarNaoLidas(chatId);
        }

        marcar();
        document.addEventListener("visibilitychange", marcar);
        return () => document.removeEventListener("visibilitychange", marcar);

    }, [chatId, maisNova, chat.carregando, zerarNaoLidas]);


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


    // Usado pelo clipe, por arrastar/colar e pelo botão "reenviar" de um arquivo expirado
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

    // Vários arquivos de uma vez (arrastados ou colados): um depois do outro, na ordem
    async function aoEnviarArquivos(arquivos: File[]) {
        for (const arquivo of arquivos) {
            await aoEnviarArquivo(arquivo);
        }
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


    // Chat a dois: adiciona a outra pessoa aos meus contatos (a faixa e o painel de dados usam)
    async function adicionarAosContatos() {

        if (dados.tipo !== "direto" || !dados.outro.email) return;

        setAdicionandoContato(true);
        setErroDoContato("");
        const resultado = await adicionarContato(dados.outro.email);
        setAdicionandoContato(false);

        // "já existe" também serve: o que importa é a pessoa estar nos contatos
        if (!resultado.ok && resultado.codigo !== "contato_ja_existe") {
            setErroDoContato(resultado.erro);
            return;
        }

        setEContato(true);
        recarregarLista();

    }


    const erroNaTela = erro || chat.erro || erroDoContato;

    // Resumo do topo: no Avisos só a contagem; nos outros, quem participa (menos eu), por ordem de entrada
    let subtitulo = "";
    if (dados.tipo === "direto") {
        subtitulo = dados.outro.login && dados.outro.email ? dados.outro.email : "";
    } else if (grupo) {
        subtitulo = grupo.tipo === "avisos"
            ? `${grupo.membros} membros`
            : resumoDosMembros(
                membros
                    .filter((m) => m.user_id !== meuId)
                    .sort((a, b) => Date.parse(a.entrou_em) - Date.parse(b.entrou_em))
                    .map(nomeDe)
            );
    }

    const posso = dados.tipo === "direto" || (grupo ? possoEnviar(grupo) : false);


    // ===== Arrastar e colar arquivos (só quando posso enviar) =====

    function temArquivos(evento: React.DragEvent) {
        return evento.dataTransfer.types.includes("Files");
    }

    function aoArrastarEntrando(evento: React.DragEvent) {
        if (!posso || !temArquivos(evento)) return;
        evento.preventDefault();
        profundidadeDoArraste.current++;
        setArrastando(true);
    }

    function aoArrastarPorCima(evento: React.DragEvent) {
        if (!posso || !temArquivos(evento)) return;
        evento.preventDefault();   // sem isso o navegador não deixa soltar
        evento.dataTransfer.dropEffect = "copy";
    }

    function aoArrastarSaindo() {
        profundidadeDoArraste.current = Math.max(0, profundidadeDoArraste.current - 1);
        if (profundidadeDoArraste.current === 0) setArrastando(false);
    }

    function aoSoltar(evento: React.DragEvent) {
        profundidadeDoArraste.current = 0;
        setArrastando(false);
        if (!posso || !temArquivos(evento)) return;
        evento.preventDefault();
        const arquivos = Array.from(evento.dataTransfer.files);
        if (arquivos.length > 0) aoEnviarArquivos(arquivos);
    }

    // Colar com arquivo (ex.: imagem copiada) envia o arquivo; colar texto continua colando texto
    function aoColar(evento: React.ClipboardEvent) {
        if (!posso) return;
        const arquivos = Array.from(evento.clipboardData.files);
        if (arquivos.length === 0) return;
        evento.preventDefault();
        aoEnviarArquivos(arquivos);
    }


    return (

        <section className={styles.conversa} data-conversa>

            <div
                className={styles.coluna}
                onDragEnter={aoArrastarEntrando}
                onDragOver={aoArrastarPorCima}
                onDragLeave={aoArrastarSaindo}
                onDrop={aoSoltar}
                onPaste={aoColar}
            >

                <Cabecalho
                    titulo={titulo}
                    subtitulo={subtitulo}
                    avatar={dados.tipo === "direto" ? "pessoa" : tipoDeAvatar((grupo ?? dados.grupo).tipo)}
                    rotuloDosDados={dados.tipo === "direto" ? "Dados do contato" : "Dados do grupo"}
                    aoAbrirDados={() => abrir("dados")}
                />

                {dados.tipo === "direto" && !eContato && (
                    <FaixaNaoContato adicionando={adicionandoContato} aoAdicionar={adicionarAosContatos} />
                )}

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

                {erroNaTela && <p className={styles.erro} role="alert">{erroNaTela}</p>}

                {posso ? (
                    <CaixaDeTexto
                        destino={titulo}
                        enviando={enviando}
                        aoEnviarTexto={aoEnviarTexto}
                        aoEnviarArquivos={aoEnviarArquivos}
                    />
                ) : (
                    <p className={styles.bloqueado}>
                        {grupo?.tipo === "avisos"
                            ? `Só ${grupo.responsavel ?? "o responsável"} envia avisos`
                            : "Só admins podem enviar mensagens"}
                    </p>
                )}

                {arrastando && (
                    <div className={styles.soltar} aria-hidden="true">
                        <span>Solte para enviar</span>
                    </div>
                )}

            </div>

            {/* o painel fica ao lado (ou por cima, em tela menor); as mensagens e o rascunho continuam montados */}
            {dadosAbertos && (
                <aside className={styles.ladoDosDados}>
                    {dados.tipo === "direto" ? (
                        <DadosDoContato
                            outro={dados.outro}
                            eContato={eContato}
                            adicionando={adicionandoContato}
                            erro={erroDoContato}
                            aoAdicionar={adicionarAosContatos}
                        />
                    ) : (
                        grupo && (
                            <DadosDoGrupo
                                chatId={chatId}
                                meuId={meuId}
                                grupo={grupo}
                                membros={membros}
                                aoMudar={async () => {
                                    const fuiRemovido = await recarregar();
                                    recarregarLista();
                                    return fuiRemovido;
                                }}
                            />
                        )
                    )}
                </aside>
            )}

        </section>

    );

}
