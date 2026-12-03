// Tipos do banco: descrevem para o TypeScript as tabelas e funções do Supabase.
// Com eles, o editor sugere os nomes das colunas e avisa quando o código usa uma
// coluna ou função que não existe, ou passa um argumento errado.
//
// Escrito à mão no mesmo formato do comando oficial. Quando o Supabase CLI estiver configurado,
// gere de novo (substitui este arquivo):
//   npx supabase gen types typescript --linked > app/lib/supabase/database.types.ts
//
// Leitura rápida:
//   Row    = como a linha vem do banco
//   Insert = o que é preciso para criar uma linha ("?" = opcional, o banco preenche sozinho)
//   Update = o que pode ser alterado (tudo opcional)
//   string | null = pode vir vazio do banco

export type Json =
    | string
    | number
    | boolean
    | null
    | { [key: string]: Json | undefined }
    | Json[];

export type Database = {
    public: {
        Tables: {
            chats: {
                Row: {
                    created_at: string;
                    id: string;
                    nome: string | null;
                    so_admins_enviam: boolean;
                    tipo: string;
                    user_a: string | null;
                    user_b: string | null;
                };
                Insert: {
                    created_at?: string;
                    id?: string;
                    nome?: string | null;
                    so_admins_enviam?: boolean;
                    tipo?: string;
                    user_a?: string | null;
                    user_b?: string | null;
                };
                Update: {
                    created_at?: string;
                    id?: string;
                    nome?: string | null;
                    so_admins_enviam?: boolean;
                    tipo?: string;
                    user_a?: string | null;
                    user_b?: string | null;
                };
                Relationships: [];
            };
            chat_membros: {
                Row: {
                    admin: boolean;
                    chat_id: string;
                    entrou_em: string;
                    user_id: string;
                };
                Insert: {
                    admin?: boolean;
                    chat_id: string;
                    entrou_em?: string;
                    user_id: string;
                };
                Update: {
                    admin?: boolean;
                    chat_id?: string;
                    entrou_em?: string;
                    user_id?: string;
                };
                Relationships: [];
            };
            contatos: {
                Row: {
                    contato_user_id: string;
                    created_at: string;
                    id: string;
                    user_id: string;
                };
                Insert: {
                    contato_user_id: string;
                    created_at?: string;
                    id?: string;
                    user_id?: string;
                };
                Update: {
                    contato_user_id?: string;
                    created_at?: string;
                    id?: string;
                    user_id?: string;
                };
                Relationships: [];
            };
            downloads: {
                Row: {
                    baixado_em: string;
                    mensagem_id: string;
                    user_id: string;
                };
                Insert: {
                    baixado_em?: string;
                    mensagem_id: string;
                    user_id: string;
                };
                Update: {
                    baixado_em?: string;
                    mensagem_id?: string;
                    user_id?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "downloads_mensagem_id_fkey";
                        columns: ["mensagem_id"];
                        isOneToOne: false;
                        referencedRelation: "mensagens";
                        referencedColumns: ["id"];
                    },
                ];
            };
            // até onde cada um leu cada conversa: o app não lê nem escreve direto (só marcar_como_lida)
            leituras: {
                Row: {
                    chat_id: string;
                    lida_ate: string;
                    user_id: string;
                };
                Insert: {
                    chat_id: string;
                    lida_ate: string;
                    user_id: string;
                };
                Update: {
                    chat_id?: string;
                    lida_ate?: string;
                    user_id?: string;
                };
                Relationships: [];
            };
            mensagens: {
                Row: {
                    arquivo_mime: string | null;
                    arquivo_nome: string | null;
                    arquivo_path: string | null;
                    arquivo_tamanho: number | null;
                    autor_id: string | null;
                    baixado_em: string | null;
                    chat_id: string;
                    baixados: number;
                    created_at: string;
                    destinatarios: number | null;
                    expirado_em: string | null;
                    id: string;
                    texto: string | null;
                    tipo: string;
                };
                Insert: {
                    arquivo_mime?: string | null;
                    arquivo_nome?: string | null;
                    arquivo_path?: string | null;
                    arquivo_tamanho?: number | null;
                    autor_id?: string | null;
                    baixado_em?: string | null;
                    baixados?: number;
                    chat_id: string;
                    created_at?: string;
                    destinatarios?: number | null;
                    expirado_em?: string | null;
                    id?: string;
                    texto?: string | null;
                    tipo?: string;
                };
                Update: {
                    arquivo_mime?: string | null;
                    arquivo_nome?: string | null;
                    arquivo_path?: string | null;
                    arquivo_tamanho?: number | null;
                    autor_id?: string | null;
                    baixado_em?: string | null;
                    baixados?: number;
                    chat_id?: string;
                    created_at?: string;
                    destinatarios?: number | null;
                    expirado_em?: string | null;
                    id?: string;
                    texto?: string | null;
                    tipo?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "mensagens_chat_id_fkey";
                        columns: ["chat_id"];
                        isOneToOne: false;
                        referencedRelation: "chats";
                        referencedColumns: ["id"];
                    },
                ];
            };
            perfis: {
                Row: {
                    created_at: string;
                    email: string | null;
                    id: string;
                    login: string | null;
                    numero: string | null;
                };
                Insert: {
                    created_at?: string;
                    email?: string | null;
                    id: string;
                    login?: string | null;
                    numero?: string | null;
                };
                Update: {
                    created_at?: string;
                    email?: string | null;
                    id?: string;
                    login?: string | null;
                    numero?: string | null;
                };
                Relationships: [];
            };
        };
        Views: {
            [_ in never]: never;
        };
        Functions: {
            abrir_chat: {
                Args: { id_contato: string };
                Returns: string;
            };
            adicionar_membros: {
                Args: { id_chat: string; membros: string[] };
                Returns: undefined;
            };
            adicionar_contato: {
                Args: { email_contato: string };
                Returns: string;
            };
            arquivos_vencidos: {
                Args: never;
                Returns: { caminho: string; mensagem_id: string; motivo: string }[];
            };
            confirmar_download: {
                Args: { id_mensagem: string };
                Returns: boolean;
            };
            criar_grupo: {
                Args: { nome_do_grupo: string; membros: string[] };
                Returns: string;
            };
            definir_admin: {
                Args: { id_chat: string; usuario: string; e_admin: boolean };
                Returns: undefined;
            };
            definir_so_admins_enviam: {
                Args: { id_chat: string; ligado: boolean };
                Returns: undefined;
            };
            info_chat: {
                Args: { id_chat: string };
                Returns: { e_contato: boolean; email: string | null; login: string | null; outro_id: string }[];
            };
            info_grupo: {
                Args: { id_chat: string };
                Returns: {
                    membros: number;
                    nome: string;
                    responsavel: string | null;
                    so_admins_enviam: boolean;
                    sou_admin: boolean;
                    tipo: string;
                }[];
            };
            listar_contatos: {
                Args: never;
                Returns: { created_at: string; email: string | null; id: string; login: string | null }[];
            };
            listar_conversas: {
                Args: never;
                Returns: {
                    chat_id: string;
                    e_contato: boolean;
                    email: string | null;
                    login: string | null;
                    nome: string | null;
                    outro_id: string | null;
                    tipo: string;
                    ultima_em: string;
                    ultima_tipo: string | null;
                    ultima_texto: string | null;
                    ultima_minha: boolean;
                    ultima_autor: string | null;
                    nao_lidas: number;
                }[];
            };
            listar_membros: {
                Args: { id_chat: string };
                Returns: {
                    admin: boolean;
                    email: string | null;
                    entrou_em: string;
                    login: string | null;
                    user_id: string;
                }[];
            };
            marcar_arquivos_baixados: {
                Args: { ids: string[] };
                Returns: undefined;
            };
            marcar_arquivos_expirados: {
                Args: { ids: string[] };
                Returns: undefined;
            };
            marcar_como_lida: {
                Args: { id_chat: string; ate: string };
                Returns: undefined;
            };
            remover_membro: {
                Args: { id_chat: string; usuario: string };
                Returns: undefined;
            };
            renomear_grupo: {
                Args: { id_chat: string; novo_nome: string };
                Returns: undefined;
            };
            sair_do_grupo: {
                Args: { id_chat: string };
                Returns: undefined;
            };
        };
        Enums: {
            [_ in never]: never;
        };
        CompositeTypes: {
            [_ in never]: never;
        };
    };
};

// Atalhos (os mesmos nomes do arquivo oficial):
//   Tables<"mensagens">       -> uma linha de mensagens
//   TablesInsert<"mensagens"> -> o que é preciso para criar uma
type Publico = Database["public"];
export type Tables<Nome extends keyof Publico["Tables"]> = Publico["Tables"][Nome]["Row"];
export type TablesInsert<Nome extends keyof Publico["Tables"]> = Publico["Tables"][Nome]["Insert"];
export type TablesUpdate<Nome extends keyof Publico["Tables"]> = Publico["Tables"][Nome]["Update"];
