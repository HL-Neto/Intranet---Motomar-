"use client";

import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import styles from "../auth.module.css"
import { getSupabaseBrowserClient } from "../../lib/supabase/browser-client"

export default function Register(){

    const router = useRouter()
    const [login, setLogin] = useState("")
    const [number, setNumber] = useState("")
    const [email, setEmail] = useState("")
    const [password, setPassword] = useState("")
    const [confirmPassword, setConfirmPassword] = useState("")
    const [errorMessage, setErrorMessage] = useState("")
    const [successMessage, setSuccessMessage] = useState("")
    const [loading, setLoading] = useState(false)

    async function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {

        event.preventDefault()
        setErrorMessage("")
        setSuccessMessage("")

        if (password !== confirmPassword) {
            setErrorMessage("As senhas não conferem.")
            return
        }

        setLoading(true)

        const supabase = getSupabaseBrowserClient()
        const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: { data: { login, number } },
        })

        if (error) {
            setErrorMessage(error.code === "user_already_exists" ? "Esse email já está cadastrado." : error.message)
            setLoading(false)
            return
        }

       
        if (data.session) {
            router.replace("/home")
        } else {
            setSuccessMessage("Cadastro feito! Confirme pelo link que enviamos para o seu email e depois faça login.")
            setLoading(false)
        }

    }

    return(
        <div className={styles.container}>

            <section className={styles.card}>

                <Link href="/login" className={styles.voltar} aria-label="Voltar para o login">
                    <Image src="/icones/seta-voltar.svg" alt="" width={20} height={20} />
                </Link>

                <form onSubmit={handleSubmit}>

                    <h1>registro</h1>

                    <label htmlFor="login">login</label>
                    <input id="login" type="text" autoComplete="username" value={login} onChange={(event) => setLogin(event.target.value)} />

                    <label htmlFor="number">numero</label>
                    <input id="number" type="tel" autoComplete="tel" value={number} onChange={(event) => setNumber(event.target.value)} />

                    <label htmlFor="email">email corporativo</label>
                    <input id="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="seuemail@motomar.com.br" required />

                    <label htmlFor="senha">senha</label>
                    <input id="senha" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={6} required />

                    <label htmlFor="confisenha">confirme sua senha</label>
                    <input id="confisenha" type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength={6} required />

                    {errorMessage && <p className={styles.erro} role="alert">{errorMessage}</p>}
                    {successMessage && <p className={styles.sucesso} role="status">{successMessage}</p>}

                    <button type="submit" disabled={loading}>{loading ? "cadastrando..." : "cadastrar"}</button>

                </form>
            </section>

        </div>
    )

}
