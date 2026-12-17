/** Decoração leve só na página Comprar (não compete com conteúdo) */
export function ComprarFlowDecor() {
  return (
    <div className="pointer-events-none absolute inset-0 hidden overflow-hidden lg:block" aria-hidden>
      <svg className="absolute right-0 top-8 h-[320px] w-[420px] opacity-70" viewBox="0 0 420 320" fill="none">
        <defs>
          <linearGradient id="buyFlow" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#FFFFFF" />
            <stop offset="1" stopColor="#8A8A8A" />
          </linearGradient>
        </defs>
        <path
          d="M40 40 C 120 60, 160 140, 220 160 S 340 180, 390 120"
          stroke="url(#buyFlow)"
          strokeWidth="1.5"
          opacity="0.55"
        />
        <path
          d="M80 80 C 140 120, 180 200, 250 220 S 360 240, 400 200"
          stroke="url(#buyFlow)"
          strokeWidth="1.2"
          opacity="0.35"
        />
      </svg>
      <div className="absolute right-8 top-16 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-zinc-300">
        ✓ Pedido organizado
      </div>
      <div className="absolute right-16 top-36 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-zinc-300">
        ✓ Código recebido
      </div>
    </div>
  );
}
