"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "./auth.module.css";
import { getSupabaseBrowserClient } from "../lib/supabase/browser-client";


export default function Login() {

    const router = useRouter();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [errorMessage, setErrorMessage] = useState("");
    const [loading, setLoading] = useState(false);


    async function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {

        event.preventDefault();
        setErrorMessage("");
        setLoading(true);

        const supabase = getSupabaseBrowserClient();
        const { error } = await supabase.auth.signInWithPassword({email,password})

        if (error) {

            setErrorMessage(
                error.code === "invalid_credentials" ? "Email ou senha incorretos." :
                error.code === "email_not_confirmed" ? "Confirme seu email pelo link que enviamos antes de entrar." :
                error.message
            );
            setLoading(false);
            return;

        }

        router.replace("/home");

    }
    return (

        <div className={styles.container}>

            <section className={styles.card}>

                <form onSubmit={handleSubmit}>
                    <h1>Intranet Motomar</h1>

                    <label htmlFor="email">email</label>
                    <input id="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="seuemail@motomar.com.br" required />

                    <label htmlFor="senha">senha</label>
                    <input id="senha" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={6} required />

                    {errorMessage && <p className={styles.erro} role="alert">{errorMessage}</p>}

                    <button type="submit" disabled={loading}>{loading ? "entrando..." : "entrar"}</button>
                </form>

                <p className={styles.registro}>
                    Não tem conta? <Link href="/login/register">Registre-se</Link>
                </p>

            </section>

        </div>

    );
} 
