/* Desenho em Canvas 2D da estrela de partículas e dos pontos de luz (coordenadas da arte 660 x 660). */
export const CX = 329;
export const CY = 268;
export const RINGS = [150, 190, 212] as const;

type Point = readonly [number, number];
type Curve = readonly [Point, Point, Point, Point];
type Particle = { x: number; y: number; size: number; alpha: number; phase: number };

const TOP: Curve = [[142, 0], [50, -11], [7, -62], [0, -156]];
const BOTTOM: Curve = [[142, 0], [52, 10], [8, 50], [0, 140]];
/* mesma curva do canto inferior esquerdo em <svg class="zl-waves"> */
const LEFT_WAVE: Curve = [[0, 345], [70, 390], [105, 455], [155, 515]];
const LEVELS = 12;

function bezier([a, b, c, d]: Curve, t: number): Point {
  const u = 1 - t;
  const k0 = u * u * u, k1 = 3 * u * u * t, k2 = 3 * u * t * t, k3 = t * t * t;
  return [k0 * a[0] + k1 * b[0] + k2 * c[0] + k3 * d[0], k0 * a[1] + k1 * b[1] + k2 * c[1] + k3 * d[1]];
}

function createParticles(): Particle[] {
  const particles: Particle[] = [];
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  /* r: 0 = centro, 1 = contorno; f: 0 = ponta lateral, 1 = ponta vertical */
  const add = (r: number, f: number, sx: number, sy: number, dust: boolean) => {
    const [x, y] = bezier(sy < 0 ? TOP : BOTTOM, f);
    const tip = r * r * Math.abs(2 * f - 1) ** 3;
    const edge = r ** 9;
    const center = (1 - r) ** 3;
    const light = 0.17 + 0.5 * edge + 0.55 * tip + 0.45 * center;
    particles.push({
      x: sx * x * r,
      y: y * r,
      size: (dust ? 0.3 + random() * 0.65 : 0.5 + random() * 0.22) + tip * 0.22,
      alpha: Math.min(1, light * (0.7 + random() * 0.5)),
      phase: r * 5 + f * 3 * sx + (sy < 0 ? 0 : 1.2),
    });
  };

  const N = 38;
  for (let i = -N; i <= N; i++) {
    for (let j = -N; j <= N; j++) {
      const sum = Math.abs(i) + Math.abs(j);
      if (sum > N) continue;
      add((sum / N) ** 1.12, sum ? Math.abs(j) / sum : 0, i < 0 ? -1 : 1, j < 0 ? -1 : 1, false);
    }
  }
  for (let k = 0; k < 900; k++) {
    /* metade da poeira no contorno, o resto puxado para o centro */
    const r = k % 2 ? 1 - random() ** 2 * 0.12 : random();
    add(r, random(), random() < 0.5 ? -1 : 1, random() < 0.5 ? -1 : 1, true);
  }
  return particles;
}

export function createStar(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const particles = createParticles();
  const buckets: Particle[][] = Array.from({ length: LEVELS }, () => []);
  for (const p of particles) buckets[Math.min(LEVELS - 1, Math.floor(p.alpha * LEVELS))].push(p);

  let width = 0, height = 0, dpr = 1, scale = 1, waveWidth = 0;

  function resize(nextWaveWidth: number) {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    waveWidth = nextWaveWidth;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    /* mesmo encaixe do SVG com preserveAspectRatio="xMidYMid meet" */
    scale = Math.min(width / 660, height / 660);
  }

  function glow(x: number, y: number, radius: number, stops: [number, number][]) {
    const gradient = ctx!.createRadialGradient(x, y, 0, x, y, radius);
    for (const [offset, alpha] of stops) gradient.addColorStop(offset, `rgba(255,255,255,${alpha})`);
    ctx!.fillStyle = gradient;
    ctx!.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  function flare(x: number, y: number) {
    glow(x, y, 15, [[0, 0.5], [0.25, 0.16], [1, 0]]);
    glow(x, y, 3.2, [[0, 1], [0.55, 1], [1, 0]]);
  }

  function ringFlare(radius: number, angle: number) {
    const tail = 0.5, steps = 22;
    ctx!.lineWidth = 1.2;
    for (let k = 0; k < steps; k++) {
      const from = angle - tail * (1 - k / steps);
      ctx!.strokeStyle = `rgba(255,255,255,${(0.55 * (k / steps) ** 2).toFixed(3)})`;
      ctx!.beginPath();
      ctx!.arc(CX, CY, radius, from, from + tail / steps);
      ctx!.stroke();
    }
    flare(CX + radius * Math.cos(angle), CY + radius * Math.sin(angle));
  }

  /* time em segundos; time = 0 é o quadro parado de prefers-reduced-motion */
  function draw(time: number) {
    if (!width || !height) return;
    const k = scale * dpr;
    ctx!.setTransform(1, 0, 0, 1, 0, 0);
    ctx!.clearRect(0, 0, canvas.width, canvas.height);
    ctx!.globalCompositeOperation = "lighter";
    ctx!.setTransform(k, 0, 0, k, ((width - 660 * scale) / 2) * dpr, ((height - 660 * scale) / 2) * dpr);

    const breath = Math.sin(time * 0.8);
    glow(CX, CY, 165, [[0, 0.14 + breath * 0.02], [0.35, 0.06], [0.7, 0.014], [1, 0]]);
    glow(CX, CY - 154, 26, [[0, 0.3], [0.3, 0.08], [1, 0]]);
    glow(CX - 140, CY, 26, [[0, 0.3], [0.3, 0.08], [1, 0]]);
    glow(CX + 140, CY, 26, [[0, 0.22], [0.3, 0.06], [1, 0]]);
    glow(CX, CY + 138, 26, [[0, 0.22], [0.3, 0.06], [1, 0]]);

    buckets.forEach((bucket, level) => {
      ctx!.fillStyle = `rgba(255,255,255,${(level + 0.7) / LEVELS})`;
      ctx!.beginPath();
      for (const p of bucket) {
        const wave = Math.sin(time * 1.3 - p.phase);
        const stretch = 1 + breath * 0.008 + wave * 0.014;
        const x = CX + p.x * stretch;
        const y = CY + p.y * stretch;
        const size = p.size * (1 + wave * 0.16);
        ctx!.moveTo(x + size, y);
        ctx!.arc(x, y, size, 0, Math.PI * 2);
      }
      ctx!.fill();
    });

    ringFlare(RINGS[2], -1.22 + time * 0.16);
    ringFlare(RINGS[2], 0.95 + time * 0.16);
    ringFlare(RINGS[0], 2.6 + time * 0.22);

    const [wx, wy] = bezier(LEFT_WAVE, 0.5 + 0.35 * Math.sin(time * 0.25));
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx!.translate((wx * waveWidth) / 660, (wy * height) / 660);
    ctx!.scale(scale, scale);
    flare(0, 0);
  }

  return { resize, draw };
}
