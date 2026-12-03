// O círculo antes do nome: a inicial da pessoa, o ícone de grupo ou o megafone do Avisos.
// Decorativo: o nome sempre aparece ao lado.
import styles from "./avatar.module.css";
import { IconeGrupo, IconeMegafone } from "./Icones";

export type TipoDeAvatar = "pessoa" | "grupo" | "avisos";

type Props = {
    nome: string;
    tipo: TipoDeAvatar;
    tamanho?: "pequeno" | "normal" | "grande";
};

// Grupo e setor viram "grupo"; o chat a dois, "pessoa"
export function tipoDeAvatar(tipoDoChat: string): TipoDeAvatar {
    if (tipoDoChat === "avisos") return "avisos";
    if (tipoDoChat === "grupo" || tipoDoChat === "setor") return "grupo";
    return "pessoa";
}

export default function Avatar({ nome, tipo, tamanho = "normal" }: Props) {
    const icone = tamanho === "grande" ? 56 : tamanho === "pequeno" ? 18 : 24;
    return (
        <span className={`${styles.avatar} ${styles[tamanho]} ${styles[tipo]}`} aria-hidden="true">
            {tipo === "avisos" ? <IconeMegafone tamanho={icone} /> : tipo === "grupo" ? <IconeGrupo tamanho={icone} /> : nome.charAt(0).toUpperCase()}
        </span>
    );
}
