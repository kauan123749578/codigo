"use client";

import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useState } from "react";
import {
  AuthField,
  AuthLinks,
  AuthPrimaryButton,
  AuthShell,
  authInputClassName,
} from "@/components/auth-shell";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState(process.env.NODE_ENV === "production" ? "" : "demo@mailflow.app");
  const [password, setPassword] = useState(process.env.NODE_ENV === "production" ? "" : "demo123");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const res = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });
    setLoading(false);
    if (res?.error) {
      setError(
        res.code === "rate_limited"
          ? "Muitas tentativas. Aguarde 15 minutos e tente de novo."
          : "Email ou senha inválidos"
      );
      return;
    }
    const callback = params.get("callbackUrl") || "";
    router.push(callback.startsWith("/") && !callback.startsWith("//") && !callback.startsWith("/\\") ? callback : "/app");
    router.refresh();
  }

  return (
    <AuthShell
      title="Entrar"
      subtitle="Acesse sua conta para continuar."
      tagline={
        <>
          Código no
          <br />
          seu fluxo
        </>
      }
      footer={
        <AuthLinks leftHref="/register" leftLabel="Crie sua conta" />
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <AuthField label="E-mail">
          <input
            className={authInputClassName}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="voce@loja.com"
            required
            autoComplete="email"
            autoFocus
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
              required
              autoComplete="current-password"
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
            "Entrando…"
          ) : (
            <>
              Continuar
              <span aria-hidden className="text-base leading-none">
                →
              </span>
            </>
          )}
        </AuthPrimaryButton>
      </form>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
