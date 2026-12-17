/** Pausa RAF quando a aba está oculta — evita CPU/GPU ociosa. */
export function bindVisibilityRaf(opts: {
  tick: (now: number) => void;
  onHidden?: () => void;
}): () => void {
  let raf = 0;
  let alive = true;

  function loop(now: number) {
    if (!alive) return;
    if (typeof document !== "undefined" && document.hidden) {
      raf = 0;
      opts.onHidden?.();
      return;
    }
    opts.tick(now);
    raf = requestAnimationFrame(loop);
  }

  function onVis() {
    if (!alive) return;
    if (document.hidden) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      opts.onHidden?.();
      return;
    }
    if (!raf) raf = requestAnimationFrame(loop);
  }

  document.addEventListener("visibilitychange", onVis);
  if (!document.hidden) raf = requestAnimationFrame(loop);

  return () => {
    alive = false;
    if (raf) cancelAnimationFrame(raf);
    document.removeEventListener("visibilitychange", onVis);
  };
}
