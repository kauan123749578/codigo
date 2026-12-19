"use client";

import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import {
  AuthField,
  AuthLinks,
  AuthPrimaryButton,
  AuthShell,
  authInputClassName,
} from "@/components/auth-shell";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      setLoading(false);
      setError(data.error || "Erro ao criar conta");
      return;
    }
    await signIn("credentials", { email, password, redirect: false });
    setLoading(false);
    router.push("/app");
    router.refresh();
  }

  return (
    <AuthShell
      title="Criar conta"
      subtitle="Comece a comprar códigos em minutos."
      tagline={
        <>
          Código no
          <br />
          seu fluxo
        </>
      }
      footer={
        <AuthLinks
          leftHref="/login"
          leftLabel="Entrar"
          prefix="Já tem uma conta?"
        />
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <AuthField label="Nome">
          <input
            className={authInputClassName}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Seu nome"
            required
            autoComplete="name"
            minLength={2}
          />
        </AuthField>

        <AuthField label="E-mail">
          <input
            className={authInputClassName}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="voce@loja.com"
            required
            autoComplete="email"
          />
        </AuthField>

        <AuthField label="Senha">
          <div className="relative">
            <input
              className={`${authInputClassName} pr-20`}
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              minLength={8}
              required
              autoComplete="new-password"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-[#111]"
              aria-pressed={showPassword}
            >
              {showPassword ? "Ocultar" : "Mostrar"}
            </button>
          </div>
        </AuthField>

        {error ? (
          <p className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-800">
            {error}
          </p>
        ) : null}

        <AuthPrimaryButton loading={loading}>
          {loading ? (
            "Criando…"
          ) : (
            <>
              Continuar
              <span aria-hidden className="text-base leading-none">
                →
              </span>
            </>
          )}
        </AuthPrimaryButton>
        <p className="text-center text-xs leading-relaxed text-zinc-500">
          Ao continuar, você concorda com os{" "}
          <a href="/politicas#termos" target="_blank" className="text-[#111] underline underline-offset-2">
            Termos de uso
          </a>{" "}
          e a{" "}
          <a href="/politicas#privacidade" target="_blank" className="text-[#111] underline underline-offset-2">
            Política de privacidade
          </a>
          .
        </p>
      </form>
    </AuthShell>
  );
}
