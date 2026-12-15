/* Análise ao vivo Meta — ritmo chart + globo + toggle BR */
(function () {
  function drawRhythm(canvas) {
    if (!canvas) return;
    let buckets = [];
    try {
      buckets = JSON.parse(canvas.getAttribute("data-buckets") || "[]");
    } catch (_) {
      buckets = [];
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = canvas.clientWidth || 640;
    const cssH = 120;
    canvas.width = Math.floor(cssW * dpr);
    canvas.height = Math.floor(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const vals = buckets.map(function (b) {
      return Number(b.value) || 0;
    });
    const n = Math.max(vals.length, 2);
    const max = Math.max(1, Math.max.apply(null, vals.concat([1])));
    const padX = 8;
    const padY = 14;
    const w = cssW - padX * 2;
    const h = cssH - padY * 2;

    function pt(i, v) {
      const x = padX + (i / (n - 1)) * w;
      const y = padY + h - (v / max) * h;
      return { x: x, y: y };
    }

    const points = vals.map(function (v, i) {
      return pt(i, v);
    });

    // Area
    const grad = ctx.createLinearGradient(0, padY, 0, cssH);
    grad.addColorStop(0, "rgba(255,255,255,0.28)");
    grad.addColorStop(0.55, "rgba(255,255,255,0.08)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.beginPath();
    ctx.moveTo(points[0].x, cssH - 4);
    for (let i = 0; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.lineTo(points[points.length - 1].x, cssH - 4);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Line
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const cur = points[i];
      const cx = (prev.x + cur.x) / 2;
      ctx.bezierCurveTo(cx, prev.y, cx, cur.y, cur.x, cur.y);
    }
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.stroke();

    // Dots
    for (let i = 0; i < points.length; i++) {
      if (vals[i] <= 0) continue;
      ctx.beginPath();
      ctx.arc(points[i].x, points[i].y, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  function initGeoToggle() {
    const callouts = document.getElementById("rtm-br-callouts");
    document.querySelectorAll("[data-rtm-geo]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        document.querySelectorAll("[data-rtm-geo]").forEach(function (b) {
          b.classList.toggle("is-on", b === btn);
        });
        const mode = btn.getAttribute("data-rtm-geo");
        if (callouts) callouts.hidden = mode !== "brasil";
      });
    });
  }

  function boot() {
    if (!document.querySelector("[data-page-realtime-meta]")) return;
    drawRhythm(document.getElementById("rtm-rhythm-canvas"));
    initGeoToggle();
    // Globo: carregar depois do dash-globe.js (este arquivo vem no block scripts)
    function tryGlobe(attempt) {
      if (typeof window.initDashGlobe === "function") {
        // Força show no desktop mesmo se CSS mobile escondeu em outro breakpoint
        const wrap = document.getElementById("rtm-globe-wrap");
        if (wrap && window.matchMedia("(min-width: 861px)").matches) {
          wrap.removeAttribute("hidden");
        }
        window.initDashGlobe();
        return;
      }
      if (attempt < 20) setTimeout(function () {
        tryGlobe(attempt + 1);
      }, 50);
    }
    tryGlobe(0);
    if (window.lucide && typeof window.lucide.createIcons === "function") {
      window.lucide.createIcons();
    }
    window.addEventListener("resize", function () {
      drawRhythm(document.getElementById("rtm-rhythm-canvas"));
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
