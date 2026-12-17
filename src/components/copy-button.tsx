"use client";

import { useState } from "react";

export function CopyButton({
  value,
  label = "Copiar",
  className = "mf-btn mf-btn-secondary py-1.5 text-xs",
}: {
  value: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  }

  return (
    <button type="button" className={className} onClick={onCopy}>
      {copied ? "Copiado!" : label}
    </button>
  );
}
