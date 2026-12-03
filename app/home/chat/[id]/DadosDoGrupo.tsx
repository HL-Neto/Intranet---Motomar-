"use client";

// Painel de dados do grupo, setor ou Avisos: abre ao lado da conversa (ou por cima, em tela menor).
// Mostra os membros e, para admin, deixa renomear, mexer em quem participa e travar o envio.
// As regras de verdade ficam no banco; aqui só se esconde o que o banco já recusaria.
import { useState } from "react";
import { useRouter } from "next/navigation";
import painel from "../../painel.module.css";
import styles from "./dados.module.css";
import Avatar, { tipoDeAvatar } from "../../Avatar";
import EscolherPessoas from "../../EscolherPessoas";
import { IconeLapis, IconeNovoContato, IconeSair } from "../../Icones";
import PainelDeDados from "./PainelDeDados";
import { nomeDe } from "../../../lib/contatos";
import {
    adicionarMembros,
    definirAdmin,
    definirSoAdminsEnviam,
    removerMembro,
    renomearGrupo,
    sairDoGrupo,
    type InfoGrupo,
    type Membro,
} from "../../../lib/grupos";
import type { Resultado } from "../../../lib/erros";

type Props = {
    chatId: string;
    meuId: string;
    grupo: InfoGrupo;
    membros: Membro[];
    aoMudar: () => Promise<boolean>;   // relê o grupo e a lista (true = não sou mais do grupo; a Conversa já volta para a home)
};

const LIMITE_DO_NOME = 60;

function quantosMembros(n: number): string {
    return n === 1 ? "1 membro" : `${n} membros`;
}

export default function DadosDoGrupo({ chatId, meuId, grupo, membros, aoMudar }: Props) {

    const router = useRouter();

    const [editandoNome, setEditandoNome] = useState(false);
    const [nome, setNome] = useState(grupo.nome);
    const [ocupado, setOcupado] = useState(false);
    const [erro, setErro] = useState("");
    const [adicionando, setAdicionando] = useState(false);
    const [novos, setNovos] = useState<string[]>([]);

    const nomeLimpo = nome.trim();
    const souAdmin = grupo.sou_admin;


    // Roda uma ação do banco. Trava os botões enquanto ela roda (clique duplo não envia duas vezes).
    // Se deu certo: relê o grupo e, se pedido, faz algo mais (fechar o campo, fechar o seletor).
    async function executar(acao: () => Promise<Resultado<null>>, aoDarCerto?: () => void) {

        if (ocupado) return;

        setOcupado(true);
        setErro("");

        const resultado = await acao();

        if (!resultado.ok) {
            setErro(resultado.erro);
            setOcupado(false);
            return;
        }

        await aoMudar();
        aoDarCerto?.();
        setOcupado(false);

    }


    // O campo começa com o nome de agora (alguém pode ter renomeado enquanto o painel estava aberto)
    function comecarAEditar() {
        setNome(grupo.nome);
        setErro("");
        setEditandoNome(true);
    }

    function salvarNome() {
        return executar(() => renomearGrupo(chatId, nomeLimpo), () => setEditandoNome(false));
    }

    function remover(membro: Membro) {
        if (!confirm(`Remover ${nomeDe(membro)} do grupo?`)) return;
        return executar(() => removerMembro(chatId, membro.user_id));
    }

    function alterarAdmin(membro: Membro, eAdmin: boolean) {
        return executar(() => definirAdmin(chatId, membro.user_id, eAdmin));
    }

    function adicionar() {
        return executar(
            () => adicionarMembros(chatId, novos),
            () => {
                setNovos([]);
                setAdicionando(false);
            }
        );
    }

    function alternarSoAdmins() {
        return executar(() => definirSoAdminsEnviam(chatId, !grupo.so_admins_enviam));
    }

    // Saí do grupo: volta para a home. Não mexe mais em estado depois, porque a tela vai embora.
    async function sair() {

        if (ocupado) return;
        if (!confirm("Sair deste grupo? Você deixa de receber as mensagens.")) return;

        setOcupado(true);
        setErro("");

        const resultado = await sairDoGrupo(chatId);

        if (!resultado.ok) {
            setErro(resultado.erro);
            setOcupado(false);
            return;
        }

        router.replace("/home");

    }


    // Avisos: só informação, nenhuma ação
    if (grupo.tipo === "avisos") {
        return (
            <PainelDeDados titulo="Dados do grupo">
                <div className={`${painel.secao} ${styles.topo}`}>
                    <Avatar nome={grupo.nome} tipo="avisos" tamanho="grande" />
                    <h3 className={styles.nomeGrande}>{grupo.nome}</h3>
                    <p className={painel.textoFraco}>{quantosMembros(grupo.membros)}</p>
                </div>
                <div className={painel.secao}>
                    <h4 className={painel.tituloDaSecao}>Responsável</h4>
                    <p className={painel.texto}>{grupo.responsavel ?? "ainda não definido"}</p>
                    <p className={`${painel.textoFraco} ${styles.respiro}`}>Só o responsável envia avisos. Os outros membros leem.</p>
                </div>
            </PainelDeDados>
        );
    }

    return (

        <PainelDeDados titulo="Dados do grupo">

            {erro && <p className={styles.erroDoPainel} role="alert">{erro}</p>}

            {/* Topo: avatar, nome (admin edita pelo lápis) e o tipo com a contagem */}
            <div className={`${painel.secao} ${styles.topo}`}>

                <Avatar nome={grupo.nome} tipo={tipoDeAvatar(grupo.tipo)} tamanho="grande" />

                {editandoNome ? (
                    <form
                        className={styles.editarNome}
                        onSubmit={(e) => {
                            e.preventDefault();
                            if (nomeLimpo && nomeLimpo !== grupo.nome) salvarNome();
                        }}
                    >
                        <input
                            type="text"
                            className={painel.campo}
                            value={nome}
                            maxLength={LIMITE_DO_NOME}
                            aria-label="Nome do grupo"
                            autoFocus
                            onChange={(e) => setNome(e.target.value)}
                            onKeyDown={(e) => {
                                // Esc aqui só desiste de renomear (o painel continua aberto)
                                if (e.key === "Escape") {
                                    e.preventDefault();
                                    setEditandoNome(false);
                                }
                            }}
                        />
                        <span className={painel.contadorDeLetras}>{nome.length}/{LIMITE_DO_NOME}</span>
                        <div className={styles.botoesDoNome}>
                            <button type="button" className={painel.botaoSecundario} disabled={ocupado} onClick={() => setEditandoNome(false)}>
                                cancelar
                            </button>
                            <button type="submit" className={painel.botao} disabled={ocupado || !nomeLimpo || nomeLimpo === grupo.nome}>
                                salvar
                            </button>
                        </div>
                    </form>
                ) : (
                    <div className={styles.nomeComLapis}>
                        <h3 className={styles.nomeGrande}>{grupo.nome}</h3>
                        {souAdmin && (
                            <button type="button" className={styles.lapis} onClick={comecarAEditar} disabled={ocupado} aria-label="Mudar o nome do grupo" title="Mudar o nome do grupo">
                                <IconeLapis />
                            </button>
                        )}
                    </div>
                )}

                <p className={painel.textoFraco}>
                    {grupo.tipo === "setor" ? "Setor" : "Grupo"} · {quantosMembros(membros.length)}
                </p>

            </div>

            {souAdmin && (
                <div className={styles.secaoSemRespiro}>
                    <button
                        type="button"
                        role="switch"
                        aria-checked={grupo.so_admins_enviam}
                        className={styles.chave}
                        disabled={ocupado}
                        onClick={alternarSoAdmins}
                    >
                        <span className={painel.dados}>
                            <span className={painel.nome}>Só admins enviam</span>
                            <span className={painel.detalhe}>Os outros membros só leem as mensagens</span>
                        </span>
                        <span className={styles.trilho} aria-hidden="true" />
                    </button>
                </div>
            )}

            <div className={styles.secaoSemRespiro}>

                <h4 className={painel.grupoDeTitulo}>{quantosMembros(membros.length)}</h4>

                {souAdmin && (
                    adicionando ? (
                        <div className={styles.adicionarMembros}>
                            <EscolherPessoas excluir={membros.map((m) => m.user_id)} selecionados={novos} aoMudar={setNovos} />
                            <div className={styles.botoesDoNome}>
                                <button
                                    type="button"
                                    className={painel.botaoSecundario}
                                    disabled={ocupado}
                                    onClick={() => {
                                        setAdicionando(false);
                                        setNovos([]);
                                    }}
                                >
                                    cancelar
                                </button>
                                <button type="button" className={painel.botao} disabled={ocupado || novos.length === 0} onClick={adicionar}>
                                    adicionar
                                </button>
                            </div>
                        </div>
                    ) : (
                        <button type="button" className={painel.linha} disabled={ocupado} onClick={() => setAdicionando(true)}>
                            <span className={painel.iconeDaLinha}><IconeNovoContato /></span>
                            <span className={painel.nome}>Adicionar membros</span>
                        </button>
                    )
                )}

                <ul className={styles.membros}>
                    {membros.map((membro) => {
                        const sou = membro.user_id === meuId;
                        const nomeDoMembro = nomeDe(membro);
                        return (
                            <li key={membro.user_id} className={styles.membro}>
                                <Avatar nome={nomeDoMembro} tipo="pessoa" />
                                <div className={painel.dados}>
                                    <div className={styles.linhaDoNome}>
                                        <span className={painel.nome}>{nomeDoMembro}{sou && " (você)"}</span>
                                        {membro.admin && <span className={styles.selo}>admin</span>}
                                    </div>
                                    {membro.login && membro.email && <span className={painel.detalhe}>{membro.email}</span>}
                                    {souAdmin && (
                                        <div className={styles.acoesDoMembro}>
                                            {sou ? (
                                                membro.admin && (
                                                    <button type="button" className={styles.acao} disabled={ocupado} onClick={() => alterarAdmin(membro, false)}>
                                                        deixar de ser admin
                                                    </button>
                                                )
                                            ) : (
                                                <>
                                                    <button type="button" className={styles.acao} disabled={ocupado} onClick={() => alterarAdmin(membro, !membro.admin)}>
                                                        {membro.admin ? "tirar admin" : "tornar admin"}
                                                    </button>
                                                    <button type="button" className={`${styles.acao} ${styles.acaoPerigo}`} disabled={ocupado} onClick={() => remover(membro)}>
                                                        remover
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </li>
                        );
                    })}
                </ul>

            </div>

            <div className={styles.secaoSemRespiro}>
                <button type="button" className={`${painel.linha} ${styles.linhaPerigo}`} disabled={ocupado} onClick={sair}>
                    <span className={styles.iconePerigo}><IconeSair /></span>
                    <span className={painel.nome}>Sair do grupo</span>
                </button>
            </div>

        </PainelDeDados>

    );

}
