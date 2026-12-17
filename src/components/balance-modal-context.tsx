"use client";

import dynamic from "next/dynamic";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

const AddBalanceModal = dynamic(
  () => import("./add-balance-modal").then((m) => m.AddBalanceModal),
  { ssr: false }
);

type BalanceModalContextValue = {
  openBalanceModal: () => void;
  closeBalanceModal: () => void;
  balance: number;
  setBalance: (n: number) => void;
  refreshBalance: () => Promise<void>;
};

const BalanceModalContext = createContext<BalanceModalContextValue | null>(null);

export function BalanceModalProvider({
  initialBalance,
  children,
}: {
  initialBalance: number;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [balance, setBalance] = useState(initialBalance);

  useEffect(() => {
    setBalance(initialBalance);
  }, [initialBalance]);

  const refreshBalance = useCallback(async () => {
    try {
      const res = await fetch("/api/wallet?summary=1");
      const data = await res.json();
      if (typeof data.balance === "number") setBalance(data.balance);
    } catch {
      // ignore
    }
  }, []);

  const value = useMemo(
    () => ({
      openBalanceModal: () => setOpen(true),
      closeBalanceModal: () => setOpen(false),
      balance,
      setBalance,
      refreshBalance,
    }),
    [balance, refreshBalance]
  );

  return (
    <BalanceModalContext.Provider value={value}>
      {children}
      {open ? (
        <AddBalanceModal
          open={open}
          onClose={() => setOpen(false)}
          balance={balance}
          onPaid={(newBalance) => {
            setBalance(newBalance);
          }}
        />
      ) : null}
    </BalanceModalContext.Provider>
  );
}

export function useBalanceModal() {
  const ctx = useContext(BalanceModalContext);
  if (!ctx) {
    throw new Error("useBalanceModal must be used within BalanceModalProvider");
  }
  return ctx;
}
