// No chat a dois com quem não está nos meus contatos: o aviso logo abaixo do cabeçalho
// e o botão para adicionar (é quem recebeu a conversa que decide). Some depois de adicionar.
import styles from "./chat.module.css";

type Props = {
    adicionando: boolean;
    aoAdicionar: () => void;
};

export default function FaixaNaoContato({ adicionando, aoAdicionar }: Props) {
    return (
        <div className={styles.faixaNaoContato}>
            <span>Não está nos seus contatos</span>
            <button type="button" className={styles.botaoTexto} onClick={aoAdicionar} disabled={adicionando}>
                {adicionando ? "adicionando..." : "adicionar aos contatos"}
            </button>
        </div>
    );
}
