"use client";

import { signIn } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { LoginArtwork, LoginSurface } from "./login-artwork";
import styles from "./login.module.css";

function Icon({ name }: { name: "mail" | "lock" | "eye" | "eyeOff" | "arrow" }) {
  const paths = {
    mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3" /></>,
    eye: <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" /><circle cx="12" cy="12" r="2.5" /></>,
    eyeOff: <><path d="m3 3 18 18M10.5 6.1A12 12 0 0 1 22 12a14 14 0 0 1-3 3.4M6.6 7.4A14 14 0 0 0 2 12s3.5 6 10 6c1.5 0 2.9-.3 4.1-.8" /></>,
    arrow: <path d="M4 12h15m-6-6 6 6-6 6" />,
  };

  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

function LoginForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    const fields = new FormData(event.currentTarget);
    setLoading(true);
    setError("");

    try {
      const result = await signIn("credentials", {
        email: fields.get("email"),
        password: fields.get("password"),
        redirect: false,
      });

      if (result?.ok && !result.error) {
        const callback = new URLSearchParams(window.location.search).get("callbackUrl") ?? "";
        const origin = window.location.origin;
        const isLocal = callback.startsWith("/") && new URL(callback, origin).origin === origin;
        const destination = isLocal ? callback : "/app";
        router.push(destination);
        router.refresh();
        return;
      }

      setError(
        result?.code === "rate_limited"
          ? "Muitas tentativas. Aguarde 15 minutos e tente de novo."
          : result?.error === "CredentialsSignin"
            ? "E-mail ou senha inválidos."
            : "Não foi possível entrar. Tente novamente.",
      );
    } catch {
      setError("Não foi possível entrar. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className={styles.form} aria-busy={loading}>
      <div className={styles.field}>
        <label htmlFor="login-email">E-mail</label>
        <div className={styles.control}>
          <Icon name="mail" />
          <input id="login-email" name="email" type="email" placeholder="voce@loja.com" autoComplete="email" required />
        </div>
      </div>
      <div className={styles.field}>
        <label htmlFor="login-password">Senha</label>
        <div className={styles.control}>
          <Icon name="lock" />
          <input id="login-password" name="password" className={styles.password} type={showPassword ? "text" : "password"} placeholder="••••••••" autoComplete="current-password" required />
          <button className={styles.visibility} type="button" onClick={() => setShowPassword((current) => !current)} aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"} aria-controls="login-password">
            <Icon name={showPassword ? "eye" : "eyeOff"} />
          </button>
        </div>
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <button className={styles.submit} type="submit" disabled={loading}>
        {loading ? "Entrando…" : <>Continuar <Icon name="arrow" /></>}
      </button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <main className={styles.page}>
      <div className={styles.branding}>
        <LoginArtwork />
        <div className={styles.logo}>
          <svg viewBox="0 0 32 36" width="29" height="33" aria-hidden="true">
            <defs>
              <linearGradient id="login-logo-silver" x1="0" y1="0" x2="1" y2="1">
                <stop offset=".3" stopColor="#fff" />
                <stop offset="1" stopColor="#71717a" />
              </linearGradient>
            </defs>
            <path fill="url(#login-logo-silver)" d="M16 1c1.5 11 5 15 15 17-10 2-13.5 6-15 17C14.5 24 11 20 1 18 11 16 14.5 12 16 1Z" />
          </svg>
          <span>Zayon<span>OTP</span></span>
        </div>
        <div className={styles.tagline}>
          <p>Código no<br />seu <em>fluxo</em></p>
          <div className={styles.attributes}>Rápido <span>·</span> Seguro <span>·</span> Sem complicação</div>
        </div>
      </div>
      <section className={styles.panel} aria-labelledby="login-title">
        <LoginSurface />
        <div className={styles.content}>
          <header className={styles.heading}>
            <h1 id="login-title">Entrar</h1>
            <p>Acesse sua conta para continuar.</p>
          </header>
          <LoginForm />
          <p className={styles.footer}>Não tem uma conta? <Link href="/register">Crie sua conta</Link></p>
        </div>
      </section>
    </main>
  );
}
