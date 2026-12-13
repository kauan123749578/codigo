/* Partículas no fundo + halo — estrela central é SVG da logo (auth_hero_star) */
(function () {
  const canvas = document.getElementById("auth-orbit");
  const dustCanvas = document.getElementById("auth-dust");
  const visual = document.querySelector(".auth-visual");
  const halo = document.getElementById("auth-halo");
  if (!visual) return;

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const mobile = window.matchMedia("(max-width: 900px)").matches;

  let dustCtx = null;
  let dustW = 0;
  let dustH = 0;
  const stars = [];
  const mouse = { x: -9999, y: -9999, active: false };
  let dustUnbind = null;
  let t = 0;
  let last = performance.now();

  function spawnStar() {
    const edge = Math.random() > 0.35;
    let x = Math.random() * dustW;
    let y = Math.random() * dustH;
    if (edge) {
      const side = Math.floor(Math.random() * 4);
      if (side === 0) {
        x = Math.random() * dustW;
        y = Math.random() * dustH * 0.22;
      } else if (side === 1) {
        x = Math.random() * dustW;
        y = dustH * (0.72 + Math.random() * 0.28);
      } else if (side === 2) {
        x = Math.random() * dustW * 0.22;
        y = Math.random() * dustH;
      } else {
        x = dustW * (0.78 + Math.random() * 0.22);
        y = Math.random() * dustH;
      }
    }
    return {
      x,
      y,
      vx: (Math.random() - 0.5) * 0.22,
      vy: (Math.random() - 0.5) * 0.22,
      size: 0.35 + Math.random() * 0.9,
      a: 0.2 + Math.random() * 0.45,
      tw: Math.random() * Math.PI * 2,
      tws: 0.02 + Math.random() * 0.04,
      rot: Math.random() * Math.PI,
      spikes: Math.random() > 0.58 ? 4 : 0,
      drift: 0.08 + Math.random() * 0.18,
    };
  }

  function drawMiniStar(x, y, size, rot, alpha, spikes) {
    if (!dustCtx) return;
    dustCtx.save();
    dustCtx.translate(x, y);
    dustCtx.rotate(rot);
    dustCtx.globalAlpha = alpha;
    if (spikes) {
      dustCtx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? size : size * 0.28;
        const px = Math.cos(ang) * r;
        const py = Math.sin(ang) * r;
        if (i === 0) dustCtx.moveTo(px, py);
        else dustCtx.lineTo(px, py);
      }
      dustCtx.closePath();
      dustCtx.fillStyle = "#fff";
      dustCtx.fill();
    } else {
      const g = dustCtx.createRadialGradient(0, 0, 0, 0, 0, size * 2.2);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.35, "rgba(255,255,255,0.55)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      dustCtx.beginPath();
      dustCtx.fillStyle = g;
      dustCtx.arc(0, 0, size * 2.2, 0, Math.PI * 2);
      dustCtx.fill();
      dustCtx.beginPath();
      dustCtx.fillStyle = "#fff";
      dustCtx.arc(0, 0, Math.max(0.45, size * 0.35), 0, Math.PI * 2);
      dustCtx.fill();
    }
    dustCtx.restore();
  }

  function initDust() {
    if (!dustCanvas || reduce) return;
    dustCtx = dustCanvas.getContext("2d", { alpha: true });
    if (!dustCtx) return;
    const rect = visual.getBoundingClientRect();
    dustW = Math.max(320, Math.floor(rect.width));
    dustH = Math.max(320, Math.floor(rect.height));
    dustCanvas.width = Math.floor(dustW * dpr);
    dustCanvas.height = Math.floor(dustH * dpr);
    dustCanvas.style.width = dustW + "px";
    dustCanvas.style.height = dustH + "px";
    dustCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const n = mobile ? 55 : 100;
    if (!stars.length) {
      for (let i = 0; i < n; i++) stars.push(spawnStar());
    } else {
      while (stars.length < n) stars.push(spawnStar());
      stars.length = n;
    }

    if (!dustUnbind) {
      const onMove = (e) => {
        const r = visual.getBoundingClientRect();
        mouse.x = e.clientX - r.left;
        mouse.y = e.clientY - r.top;
        mouse.active = true;
      };
      const onLeave = () => {
        mouse.active = false;
      };
      visual.addEventListener("pointermove", onMove);
      visual.addEventListener("pointerleave", onLeave);
      dustUnbind = () => {
        visual.removeEventListener("pointermove", onMove);
        visual.removeEventListener("pointerleave", onLeave);
      };
    }
  }

  function drawDust() {
    if (!dustCtx || !stars.length) return;
    dustCtx.clearRect(0, 0, dustW, dustH);
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      s.tw += s.tws;
      s.rot += s.tws * 0.15;

      if (mouse.active) {
        const dx = s.x - mouse.x;
        const dy = s.y - mouse.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        if (dist < 140) {
          const force = (1 - dist / 140) * 0.35;
          s.vx += (dx / dist) * force * 0.15;
          s.vy += (dy / dist) * force * 0.15;
        }
      }

      s.vx *= 0.985;
      s.vy *= 0.985;
      s.x += s.vx + Math.sin(s.tw) * s.drift;
      s.y += s.vy + Math.cos(s.tw * 0.85) * s.drift * 0.75;

      if (s.x < -8) s.x = dustW + 8;
      if (s.x > dustW + 8) s.x = -8;
      if (s.y < -8) s.y = dustH + 8;
      if (s.y > dustH + 8) s.y = -8;

      const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(s.tw));
      drawMiniStar(
        s.x,
        s.y,
        s.size * (0.75 + twinkle * 0.35),
        s.rot,
        s.a * twinkle,
        s.spikes
      );
    }
  }

  function resize() {
    initDust();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!reduce) t += dt;

    const pulse = reduce ? 1 : 0.92 + 0.08 * Math.sin(t * 0.65);
    if (halo) halo.style.opacity = String(0.7 + pulse * 0.3);

    if (!reduce) drawDust();
    requestAnimationFrame(loop);
  }

  if (canvas) return;

  resize();
  window.addEventListener("resize", resize);
  requestAnimationFrame(loop);
})();