"use client";

import { useEffect, useState } from "react";
import { formatBRL, toCentavos } from "@/lib/format";
import { MAX_DEPOSIT_BRL, MIN_DEPOSIT_BRL } from "@/lib/wallet-limits";
import { CopyButton } from "./copy-button";

type Deposit = {
  id: string;
  amount: number;
  status: string;
  pixQrCode: string | null;
  pixQrCodeBase64: string | null;
  pixCopyPaste: string | null;
  mock?: boolean;
};

const QUICK = [20, 50, 100];

export function AddBalanceModal({
  open,
  onClose,
  balance,
  onPaid,
}: {
  open: boolean;
  onClose: () => void;
  balance: number;
  onPaid: (newBalanceCentavos: number) => void;
}) {
  const [amount, setAmount] = useState("20");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [deposit, setDeposit] = useState<Deposit | null>(null);
  const [minDeposit, setMinDeposit] = useState(MIN_DEPOSIT_BRL);

  useEffect(() => {
    if (!open) return;
    setError("");
    setDeposit(null);
    setAmount("20");
    fetch("/api/wallet?summary=1")
      .then((r) => r.json())
      .then((d) => {
        if (d.minDepositBrl) {
          setMinDeposit(d.minDepositBrl);
          setAmount((prev) => {
            const reais = Number(String(prev).replace(",", "."));
            if (!Number.isFinite(reais) || toCentavos(reais) < d.minDepositBrl) {
              return String(d.minDepositBrl / 100);
            }
            return prev;
          });
        }
      })
      .catch(() => undefined);
  }, [open]);

  useEffect(() => {
    if (!open || !deposit || deposit.status === "paid") return;
    const timer = setInterval(async () => {
      const res = await fetch(`/api/wallet/deposit/${deposit.id}`);
      const data = await res.json();
      if (data.deposit) {
        setDeposit(data.deposit);
        if (data.deposit.status === "paid") {
          const wallet = await fetch("/api/wallet?summary=1").then((r) => r.json());
          onPaid(wallet.balance ?? balance);
        }
      }
    }, 3500);
    return () => clearInterval(timer);
  }, [open, deposit, onPaid, balance]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const selectedQuick = QUICK.find((v) => String(v) === amount);

  async function createDeposit() {
    setCreating(true);
    setError("");
    try {
      const reais = Number(amount.replace(",", "."));
      if (!Number.isFinite(reais) || toCentavos(reais) < minDeposit) {
        setError(`Valor mínimo é ${formatBRL(minDeposit)}`);
        return;
      }
      if (toCentavos(reais) > MAX_DEPOSIT_BRL) {
        setError(`Valor máximo é ${formatBRL(MAX_DEPOSIT_BRL)}`);
        return;
      }
      const res = await fetch("/api/wallet/deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: reais }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao gerar PIX");
        return;
      }
      setDeposit(data.deposit);
    } catch {
      setError("Erro de conexão");
    } finally {
      setCreating(false);
    }
  }

  async function confirmMock() {
    if (!deposit) return;
    const res = await fetch(`/api/wallet/deposit/${deposit.id}`, { method: "POST" });
    const data = await res.json();
    if (res.ok) {
      setDeposit(data.deposit);
      const wallet = await fetch("/api/wallet?summary=1").then((r) => r.json());
      onPaid(wallet.balance ?? balance);
    } else {
      setError(data.error || "Falha ao confirmar");
    }
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center px-4">
      <button
        type="button"
        className="absolute inset-0 bg-black/70 backdrop-blur-md transition-opacity"
        aria-label="Fechar"
        onClick={onClose}
      />

      <div className="mf-glass mf-glass-lit relative z-10 w-full max-w-md p-6 animate-fade-up">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Adicionar saldo</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            ✕
          </button>
        </div>

        <div className="mb-5 flex items-center justify-between rounded-xl border border-white/10 bg-[#0d0d0f] p-4">
          <span className="text-sm text-zinc-400">Saldo atual</span>
          <span className="text-2xl font-bold tracking-tight text-white">
            {formatBRL(balance)}
          </span>
        </div>

        {!deposit || deposit.status === "paid" ? (
          <>
            <label className="mb-2 block text-xs text-zinc-400">
              Valor da recarga (R$) · de {formatBRL(minDeposit)} a {formatBRL(MAX_DEPOSIT_BRL)}
            </label>
            <input
              className="mb-3 w-full rounded-xl border border-white/10 bg-[#0a0a0a] px-4 py-3 font-medium text-white outline-none transition-all focus:border-white/30 focus:ring-1 focus:ring-white/20"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              inputMode="decimal"
            />

            <div className="mb-6 grid grid-cols-3 gap-1.5 sm:gap-2">
              {QUICK.map((v) => {
                const active = selectedQuick === v;
                return (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setAmount(String(v))}
                    className={`whitespace-nowrap rounded-lg border px-0.5 py-2 text-[11px] font-medium transition sm:px-1 sm:text-xs ${
                      active
                        ? "border-white/40 bg-white/15 text-white shadow-[0_0_12px_rgba(255,255,255,0.12)]"
                        : "border-white/10 bg-[#141414] text-zinc-400 hover:border-white/20 hover:text-zinc-200"
                    }`}
                  >
                    R$ {v}
                  </button>
                );
              })}
            </div>

            {error && <p className="mb-3 text-sm text-red-400">{error}</p>}
            {deposit?.status === "paid" && (
              <p className="mb-3 text-sm text-emerald-400">PIX confirmado! Saldo atualizado.</p>
            )}

            <button
              type="button"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-white to-zinc-300 py-3.5 font-semibold text-black shadow-[0_8px_24px_rgba(0,0,0,0.35)] transition-all hover:brightness-105 active:scale-[0.99] disabled:opacity-50"
              disabled={creating}
              onClick={createDeposit}
            >
              {creating ? "Gerando..." : "Gerar Pix →"}
            </button>
          </>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-zinc-400">Pagamento PIX</div>
                <div className="text-xl font-semibold">{formatBRL(deposit.amount)}</div>
              </div>
              <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-xs text-amber-300">
                Aguardando
              </span>
            </div>

            {deposit.pixQrCodeBase64 && (
              <div className="mx-auto w-fit rounded-2xl bg-white p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`data:image/png;base64,${deposit.pixQrCodeBase64}`}
                  alt="QR Code PIX"
                  width={180}
                  height={180}
                />
              </div>
            )}

            {deposit.pixCopyPaste && (
              <div>
                <div className="mb-1 text-xs text-zinc-400">Copia e cola</div>
                <div className="break-all rounded-xl bg-[#0B0C12] p-3 text-[11px] text-zinc-300">
                  {deposit.pixCopyPaste}
                </div>
                <div className="mt-2">
                  <CopyButton value={deposit.pixCopyPaste} label="Copiar código PIX" />
                </div>
              </div>
            )}

            {error && <p className="text-sm text-red-400">{error}</p>}

            {deposit.mock && (
              <button
                type="button"
                className="mf-btn mf-btn-primary w-full"
                onClick={confirmMock}
              >
                Confirmar pagamento (dev)
              </button>
            )}

            <button
              type="button"
              className="mf-btn mf-btn-secondary w-full text-sm"
              onClick={() => setDeposit(null)}
            >
              Voltar / novo valor
            </button>
          </div>
        )}

        <div className="mt-4 flex items-center justify-center gap-1.5 text-xs text-zinc-400">
          <ShieldCheck />
          Confirmação automática após o pagamento
        </div>
      </div>
    </div>
  );
}

function ShieldCheck() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
      <path
        d="M12 3 4 7v5c0 5 3.4 8.4 8 9 4.6-.6 8-4 8-9V7l-8-4Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="m9 12 2 2 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
