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
                    user_a: string;
                    user_b: string;
                };
                Insert: {
                    created_at?: string;
                    id?: string;
                    user_a: string;
                    user_b: string;
                };
                Update: {
                    created_at?: string;
                    id?: string;
                    user_a?: string;
                    user_b?: string;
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
            mensagens: {
                Row: {
                    arquivo_mime: string | null;
                    arquivo_nome: string | null;
                    arquivo_path: string | null;
                    arquivo_tamanho: number | null;
                    autor_id: string;
                    baixado_em: string | null;
                    chat_id: string;
                    created_at: string;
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
                    autor_id?: string;
                    baixado_em?: string | null;
                    chat_id: string;
                    created_at?: string;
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
                    autor_id?: string;
                    baixado_em?: string | null;
                    chat_id?: string;
                    created_at?: string;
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
            adicionar_contato: {
                Args: { email_contato: string };
                Returns: string;
            };
            arquivos_vencidos: {
                Args: never;
                Returns: { caminho: string; mensagem_id: string | null }[];
            };
            confirmar_download: {
                Args: { id_mensagem: string };
                Returns: undefined;
            };
            info_chat: {
                Args: { id_chat: string };
                Returns: { e_contato: boolean; email: string | null; login: string | null; outro_id: string }[];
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
                    outro_id: string;
                    ultima_em: string;
                }[];
            };
            marcar_arquivos_expirados: {
                Args: { ids: string[] };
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
