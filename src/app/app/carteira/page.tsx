"use client";

import { useCallback, useEffect, useState } from "react";
import { formatBRL } from "@/lib/format";
import { useBalanceModal } from "@/components/balance-modal-context";

type Tx = {
  id: string;
  type: string;
  amount: number;
  balanceAfter: number;
  description: string;
  createdAt: string;
};

export default function CarteiraPage() {
  const { balance, openBalanceModal, refreshBalance, setBalance } = useBalanceModal();
  const [transactions, setTransactions] = useState<Tx[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const res = await fetch("/api/wallet");
    const data = await res.json();
    if (typeof data.balance === "number") setBalance(data.balance);
    setTransactions(data.transactions || []);
    setLoading(false);
  }, [setBalance]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const onFocus = () => refreshBalance().then(load);
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refreshBalance, load]);

  return (
    <div className="w-full space-y-6">
      <div className="animate-fade-up">
        <h1
          className="text-3xl font-semibold tracking-tight"
          style={{ fontFamily: "var(--font-syne), sans-serif" }}
        >
          Minha carteira
        </h1>
        <p className="mt-1 text-zinc-400">Saldo, histórico e recarga via PIX</p>
      </div>

      <div className="mf-panel p-6 animate-fade-up-delay">
        <div className="text-sm text-zinc-400">Saldo disponível</div>
        <div
          className="mt-2 text-4xl font-semibold"
          style={{ fontFamily: "var(--font-syne), sans-serif" }}
        >
          {loading ? "..." : formatBRL(balance)}
        </div>
        <button
          type="button"
          className="mf-btn mf-btn-primary mt-6"
          onClick={openBalanceModal}
        >
          + Adicionar saldo
        </button>
      </div>

      <div className="mf-panel overflow-hidden animate-fade-up-delay-2">
        <div className="border-b border-zinc-800/80 px-5 py-4 font-medium">Histórico</div>
        <div className="divide-y divide-zinc-800/80">
          {transactions.length === 0 ? (
            <div className="px-5 py-8 text-sm text-zinc-500">Nenhuma movimentação ainda.</div>
          ) : (
            transactions.map((tx) => (
              <div key={tx.id} className="flex items-center justify-between gap-4 px-5 py-3">
                <div>
                  <div className="text-sm">{tx.description}</div>
                  <div className="text-xs text-zinc-500">
                    {new Date(tx.createdAt).toLocaleString("pt-BR")} · {tx.type}
                  </div>
                </div>
                <div
                  className={`text-sm font-semibold ${
                    tx.amount >= 0 ? "text-emerald-400" : "text-red-400"
                  }`}
                >
                  {tx.amount >= 0 ? "+" : ""}
                  {formatBRL(tx.amount)}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
