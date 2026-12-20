import { ApiKeyCard } from "@/components/api-key-card";

export default function ApiKeysPage() {
  return (
    <div className="w-full max-w-3xl space-y-6">
      <div className="animate-fade-up">
        <h1
          className="text-3xl font-semibold tracking-tight"
          style={{ fontFamily: "var(--font-syne), sans-serif" }}
        >
          Chaves de API
        </h1>
        <p className="mt-1 text-[var(--text-muted)]">
          Use no header{" "}
          <code className="text-zinc-300">Authorization: Bearer mf_xxx</code> —{" "}
          <a href="/app/docs" className="text-zinc-300 hover:underline">
            ver documentação
          </a>
        </p>
      </div>

      <ApiKeyCard />
    </div>
  );
}
