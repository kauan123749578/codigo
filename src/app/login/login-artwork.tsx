import brandPaths from "@/lib/brand-paths.json";

const brands = [
  { name: "whatsapp", x: 161, y: 177 },
  { name: "google", x: 497, y: 177 },
  { name: "facebook", x: 117, y: 265 },
  { name: "instagram", x: 539, y: 265 },
  { name: "telegram", x: 161, y: 348 },
  { name: "tiktok", x: 497, y: 348 },
  { name: "x", x: 329, y: 427 },
] as const;

const contour = "M0 -156C7 -64 52 -12 142 0C54 11 9 52 0 138C-9 52 -54 11 -142 0C-52 -12 -7 -64 0 -156Z";
const N = 28;
type Point = readonly [number, number];

function bezier(t: number, [a, b, c, d]: readonly Point[]): Point {
  const u = 1 - t;
  const k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return [
    k[0] * a[0] + k[1] * b[0] + k[2] * c[0] + k[3] * d[0],
    k[0] * a[1] + k[1] * b[1] + k[2] * c[1] + k[3] * d[1],
  ];
}

/* Grade de pontos num losango, deformada até o contorno côncavo da estrela. */
const mesh = (() => {
  const top: Point[] = [[142, 0], [52, -12], [7, -64], [0, -156]];
  const bottom: Point[] = [[142, 0], [54, 11], [9, 52], [0, 138]];
  const rings = ["", "", ""];
  for (let i = -N; i <= N; i++) {
    for (let j = -N; j <= N; j++) {
      const sum = Math.abs(i) + Math.abs(j);
      if (sum > N) continue;
      const r = sum / N;
      const [x, y] = bezier(sum ? Math.abs(j) / sum : 0, j < 0 ? top : bottom);
      rings[r > 0.82 ? 2 : r > 0.5 ? 1 : 0] += `M${(Math.sign(i) * x * r).toFixed(1)} ${(y * r).toFixed(1)}h0`;
    }
  }
  return rings;
})();

export function LoginArtwork() {
  return (
    <div className="zl-artwork" aria-hidden="true">
      <svg className="zl-waves" viewBox="0 0 660 660" preserveAspectRatio="none">
        <defs>
          <linearGradient id="zl-wave" x1="0" y1="1" x2="1" y2="0">
            <stop offset=".3" stopColor="#fff" stopOpacity="0" />
            <stop offset="1" stopColor="#fff" stopOpacity=".13" />
          </linearGradient>
          <linearGradient id="zl-edge">
            <stop stopColor="#fff" stopOpacity="0" />
            <stop offset=".65" stopColor="#fff" stopOpacity=".5" />
            <stop offset="1" stopColor="#fff" stopOpacity=".12" />
          </linearGradient>
        </defs>
        <path d="M390 0C500 30 540 130 660 165V0Z" fill="url(#zl-wave)" />
        <path d="M400 0C505 32 545 125 660 162" fill="none" stroke="url(#zl-edge)" />
        <path d="M520 660C555 570 600 530 660 512V660Z" fill="url(#zl-wave)" />
        <path d="M470 660C560 630 575 540 660 512" fill="none" stroke="url(#zl-edge)" />
        <path d="M0 345C70 390 105 455 155 515" fill="none" stroke="url(#zl-edge)" strokeOpacity=".4" />
        <circle cx="78" cy="413" r="2.2" fill="#fff" />
      </svg>
      <svg className="zl-orbits" viewBox="0 0 660 660">
        <defs>
          <radialGradient id="zl-glow">
            <stop stopColor="#fff" stopOpacity=".16" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="329" cy="268" r="190" fill="url(#zl-glow)" />
        <g fill="none" stroke="#fff" strokeOpacity=".11">
          <circle cx="329" cy="268" r="207" />
          <circle cx="329" cy="268" r="150" />
        </g>
        <g className="zl-lights" fill="#fff">
          <circle cx="400" cy="74" r="8" opacity=".15" />
          <circle cx="400" cy="74" r="2.4" />
          <circle cx="451" cy="435" r="8" opacity=".15" />
          <circle cx="451" cy="435" r="2.4" />
        </g>
        <g className="zl-mesh" transform="translate(329 268)" fill="none" stroke="#fff">
          <path d={contour} fill="#fff" fillOpacity=".05" strokeOpacity=".75" strokeWidth=".8" />
          {mesh.map((d, index) => (
            <path key={index} d={d} strokeLinecap="round" strokeWidth={1.5 + index * 0.15} strokeOpacity={0.45 + index * 0.22} />
          ))}
          <path d="M-142 0H142M0 -156V138" strokeOpacity=".35" strokeWidth=".6" />
        </g>
        {brands.map(({ name, x, y }) => (
          <g key={name} transform={`translate(${x - 21} ${y - 22})`}>
            <rect width="42" height="44" rx="12" fill="#0e0e11" stroke="#fff" strokeOpacity=".16" />
            <path transform="translate(11 12) scale(.8333)" d={brandPaths[name]} fill="#fff" />
          </g>
        ))}
      </svg>
    </div>
  );
}

export function LoginSurface() {
  return (
    <div className="zl-surface" aria-hidden="true">
      <svg className="zl-curve" viewBox="0 0 43 660" preserveAspectRatio="none">
        <path d="M42 0C16 20 0 48 0 95V612C0 636 -7 650 -22 660H43V0Z" fill="#fff" />
      </svg>
      <svg className="zl-paper" viewBox="0 0 477 660" preserveAspectRatio="none">
        <defs>
          <linearGradient id="zl-paper-wave" x1="1" y1="0" x2=".4" y2="1">
            <stop stopColor="#e5e7eb" stopOpacity=".75" />
            <stop offset="1" stopColor="#f8f9fa" stopOpacity="0" />
          </linearGradient>
        </defs>
        <g fill="url(#zl-paper-wave)">
          <path d="M385 0C340 75 250 125 130 135C300 165 430 110 477 40V0Z" opacity=".6" />
          <path d="M477 30C440 105 340 140 230 140C340 175 440 150 477 105Z" />
          <path d="M80 660C200 575 390 600 477 505V660Z" opacity=".55" />
          <path d="M240 660C340 610 430 600 477 560V660Z" />
        </g>
      </svg>
    </div>
  );
}
