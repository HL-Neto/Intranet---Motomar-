// Ícones da parte logada, desenhados aqui mesmo (traço simples, cor do texto em volta).
// Sempre decorativos: quem usa põe o nome do botão em aria-label.
import type { ReactNode } from "react";

type PropsDoIcone = { tamanho?: number; className?: string };

function Icone({ tamanho = 24, className, children }: PropsDoIcone & { children: ReactNode }) {
    return (
        <svg
            viewBox="0 0 24 24"
            width={tamanho}
            height={tamanho}
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
            className={className}
        >
            {children}
        </svg>
    );
}

export const IconeVoltar = (p: PropsDoIcone) => <Icone {...p}><path d="M19 12H5M12 19l-7-7 7-7" /></Icone>;

export const IconeFechar = (p: PropsDoIcone) => <Icone {...p}><path d="M18 6 6 18M6 6l12 12" /></Icone>;

export const IconeNovaConversa = (p: PropsDoIcone) => (
    <Icone {...p}>
        <path d="M20 12a8 8 0 0 1-11.5 7.2L4 20.5l1.3-4.2A8 8 0 1 1 20 12z" />
        <path d="M12 8.5v7M8.5 12h7" />
    </Icone>
);

export const IconeMenu = (p: PropsDoIcone) => (
    <Icone {...p}>
        <circle cx="12" cy="5" r="1.2" fill="currentColor" />
        <circle cx="12" cy="12" r="1.2" fill="currentColor" />
        <circle cx="12" cy="19" r="1.2" fill="currentColor" />
    </Icone>
);

export const IconeBusca = (p: PropsDoIcone) => (
    <Icone {...p}>
        <circle cx="11" cy="11" r="6.5" />
        <path d="m20 20-4.4-4.4" />
    </Icone>
);

export const IconeClipe = (p: PropsDoIcone) => (
    <Icone {...p}><path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5" /></Icone>
);

export const IconeEnviar = (p: PropsDoIcone) => <Icone {...p}><path d="M5 12h13M12 5.5 18.5 12 12 18.5" /></Icone>;

export const IconeDescer = (p: PropsDoIcone) => <Icone {...p}><path d="m6 9 6 6 6-6" /></Icone>;

export const IconeFixado = (p: PropsDoIcone) => (
    <Icone {...p}><path d="M12 16.5V22M9 3h6l-1 6 3.5 3.5V15h-11v-2.5L10 9 9 3z" /></Icone>
);

export const IconeMegafone = (p: PropsDoIcone) => (
    <Icone {...p}>
        <path d="M4 10v4h3l6 4V6l-6 4H4z" />
        <path d="M16.5 9.5a3.5 3.5 0 0 1 0 5M19 7a7 7 0 0 1 0 10" />
    </Icone>
);

export const IconeGrupo = (p: PropsDoIcone) => (
    <Icone {...p}>
        <circle cx="9" cy="8.5" r="3.2" />
        <path d="M3 20a6 6 0 0 1 12 0" />
        <circle cx="17" cy="9.5" r="2.5" />
        <path d="M16 14.2a5 5 0 0 1 5 5.3" />
    </Icone>
);

export const IconePessoa = (p: PropsDoIcone) => (
    <Icone {...p}>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0 1 16 0" />
    </Icone>
);

export const IconeNovoContato = (p: PropsDoIcone) => (
    <Icone {...p}>
        <circle cx="10" cy="8" r="4" />
        <path d="M3 21a7 7 0 0 1 14 0M19 8v6M16 11h6" />
    </Icone>
);

export const IconeInfo = (p: PropsDoIcone) => (
    <Icone {...p}>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5M12 8h.01" />
    </Icone>
);

export const IconeLapis = (p: PropsDoIcone) => <Icone {...p}><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" /></Icone>;

export const IconeConfirmar = (p: PropsDoIcone) => <Icone {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></Icone>;

export const IconeSeguir = (p: PropsDoIcone) => <Icone {...p}><path d="M5 12h13M12 5.5 18.5 12 12 18.5" /></Icone>;

export const IconeImagem = (p: PropsDoIcone) => (
    <Icone {...p}>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <circle cx="9" cy="10" r="1.8" />
        <path d="m21 16-5-5-9 9" />
    </Icone>
);

export const IconeVideo = (p: PropsDoIcone) => (
    <Icone {...p}>
        <rect x="3" y="6" width="13" height="12" rx="2" />
        <path d="m16 10.5 5-3v9l-5-3z" />
    </Icone>
);

export const IconeAudio = (p: PropsDoIcone) => (
    <Icone {...p}>
        <rect x="9" y="3" width="6" height="11" rx="3" />
        <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
    </Icone>
);

export const IconeSair = (p: PropsDoIcone) => <Icone {...p}><path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" /></Icone>;
