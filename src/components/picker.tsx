"use client";

import { useEffect, useRef, useState } from "react";

export type PickerItem = { id: string; search: string; render: React.ReactNode };

export function Picker({
  value,
  items,
  placeholder,
  searchPlaceholder,
  onChange,
}: {
  value: string;
  items: PickerItem[];
  placeholder: string;
  searchPlaceholder: string;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const current = items.find((i) => i.id === value);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const filtered = q ? items.filter((i) => i.search.toLowerCase().includes(q.toLowerCase())) : items;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          setQ("");
        }}
        className="flex h-10 w-full items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-left text-sm text-zinc-100 transition hover:border-white/25"
      >
        <span className="min-w-0 flex-1 truncate">
          {current ? current.render : <span className="text-zinc-500">{placeholder}</span>}
        </span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" className="shrink-0 text-zinc-500" aria-hidden>
          <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </button>
      {open && (
        <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-40 overflow-hidden rounded-xl border border-white/15 bg-[#0b0b0d] shadow-[0_18px_40px_rgba(0,0,0,0.6)]">
          <input
            autoFocus
            className="w-full border-b border-white/10 bg-transparent px-3 py-2 text-xs text-white outline-none placeholder:text-zinc-500"
            placeholder={searchPlaceholder}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <div className="max-h-64 overflow-y-auto py-1">
            {filtered.length === 0 && <p className="px-3 py-3 text-xs text-zinc-500">Nada encontrado.</p>}
            {filtered.map((i) => (
              <button
                key={i.id}
                type="button"
                onClick={() => {
                  onChange(i.id);
                  setOpen(false);
                }}
                className={`flex w-full items-center px-3 py-2 text-left text-xs transition hover:bg-white/[0.06] ${
                  i.id === value ? "bg-white/[0.05] text-white" : "text-zinc-300"
                }`}
              >
                {i.render}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
