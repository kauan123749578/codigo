"use client";

import { useBalanceModal } from "./balance-modal-context";

export function OpenBalanceButton({
  className = "mf-btn mf-btn-primary",
  children = "+ Adicionar saldo",
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  const { openBalanceModal } = useBalanceModal();
  return (
    <button type="button" className={className} onClick={openBalanceModal}>
      {children}
    </button>
  );
}
