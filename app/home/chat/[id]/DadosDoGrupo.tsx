"use client";

// Painel de dados do grupo: ocupa o lugar da lista de mensagens enquanto está aberto.
// Mostra os membros e, para admin, deixa renomear, mexer em quem participa e travar o envio.
// As regras de verdade ficam no banco; aqui só se esconde o que o banco já recusaria.
import { useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./chat.module.css";
import EscolherPessoas from "../../EscolherPessoas";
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
    aoMudar: () => Promise<boolean>;   // relê o grupo (true = não sou mais do grupo; a Conversa já volta para a home)
    aoFechar: () => void;
};

export default function DadosDoGrupo({ chatId, meuId, grupo, membros, aoMudar, aoFechar }: Props) {

    const router = useRouter();

    const [nome, setNome] = useState(grupo.nome);
    const [ocupado, setOcupado] = useState(false);
    const [erro, setErro] = useState("");
    const [adicionando, setAdicionando] = useState(false);
    const [novos, setNovos] = useState<string[]>([]);

    const nomeLimpo = nome.trim();
    const souAdmin = grupo.sou_admin;


    // Roda uma ação do banco. Trava os botões enquanto ela roda (clique duplo não envia duas vezes).
    // Se deu certo: relê o grupo e, se pedido, faz algo mais (limpar campo, fechar o seletor).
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


    function salvarNome() {
        return executar(() => renomearGrupo(chatId, nomeLimpo));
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

    function alternarSoAdmins(ligado: boolean) {
        return executar(() => definirSoAdminsEnviam(chatId, ligado));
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
            <div className={styles.dadosPainel}>
                <button type="button" className={styles.acao} onClick={aoFechar}>voltar à conversa</button>
                <h2 className={styles.dadosTitulo}>{grupo.nome}</h2>
                <p className={styles.dadosTexto}>Responsável: {grupo.responsavel ?? "ainda não definido"}</p>
                <p className={styles.dadosTexto}>{grupo.membros} membros</p>
            </div>
        );
    }

    return (

        <div className={styles.dadosPainel}>

            <button type="button" className={styles.acao} onClick={aoFechar}>voltar à conversa</button>

            <p className={styles.dadosTipo}>{grupo.tipo === "setor" ? "Setor" : "Grupo"}</p>

            {souAdmin ? (
                <form
                    className={styles.dadosNome}
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (nomeLimpo && nomeLimpo !== grupo.nome) salvarNome();
                    }}
                >
                    <input
                        type="text"
                        value={nome}
                        maxLength={60}
                        aria-label="nome do grupo"
                        onChange={(e) => setNome(e.target.value)}
                    />
                    <button
                        type="submit"
                        className={`${styles.acao} ${styles.acaoPrincipal}`}
                        disabled={ocupado || !nomeLimpo || nomeLimpo === grupo.nome}
                    >
                        salvar
                    </button>
                </form>
            ) : (
                <h2 className={styles.dadosTitulo}>{grupo.nome}</h2>
            )}

            {erro && <p className={styles.dadosErro} role="alert">{erro}</p>}

            <h3 className={styles.dadosSecao}>{membros.length} membros</h3>

            <ul className={styles.membros}>
                {membros.map((membro) => {
                    const sou = membro.user_id === meuId;
                    return (
                        <li key={membro.user_id} className={styles.membro}>
                            <span className={styles.membroNome}>
                                {nomeDe(membro)}
                                {sou && " (você)"}
                                {membro.admin && <span className={styles.selo}>admin</span>}
                            </span>
                            {souAdmin && (
                                <span className={styles.membroAcoes}>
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
                                </span>
                            )}
                        </li>
                    );
                })}
            </ul>

            {souAdmin && (
                <>
                    {adicionando ? (
                        <div className={styles.adicionarMembros}>
                            <EscolherPessoas excluir={membros.map((m) => m.user_id)} selecionados={novos} aoMudar={setNovos} />
                            <div className={styles.membroAcoes}>
                                <button
                                    type="button"
                                    className={`${styles.acao} ${styles.acaoPrincipal}`}
                                    disabled={ocupado || novos.length === 0}
                                    onClick={adicionar}
                                >
                                    adicionar
                                </button>
                                <button
                                    type="button"
                                    className={styles.acao}
                                    disabled={ocupado}
                                    onClick={() => {
                                        setAdicionando(false);
                                        setNovos([]);
                                    }}
                                >
                                    cancelar
                                </button>
                            </div>
                        </div>
                    ) : (
                        <button type="button" className={styles.acao} disabled={ocupado} onClick={() => setAdicionando(true)}>
                            adicionar membros
                        </button>
                    )}

                    <label className={styles.chave}>
                        <input
                            type="checkbox"
                            checked={grupo.so_admins_enviam}
                            disabled={ocupado}
                            onChange={(e) => alternarSoAdmins(e.target.checked)}
                        />
                        só admins enviam
                    </label>
                </>
            )}

            <button type="button" className={`${styles.acao} ${styles.acaoPerigo} ${styles.sair}`} disabled={ocupado} onClick={sair}>
                sair do grupo
            </button>

        </div>

    );

}
