import brandPaths from "@/lib/brand-paths.json";
import styles from "./login.module.css";

const brands = [
  { name: "whatsapp", x: 161, y: 117 },
  { name: "google", x: 497, y: 117 },
  { name: "facebook", x: 117, y: 205 },
  { name: "instagram", x: 539, y: 205 },
  { name: "telegram", x: 161, y: 288 },
  { name: "tiktok", x: 497, y: 288 },
  { name: "x", x: 329, y: 367 },
] as const;

export function LoginArtwork() {
  return (
    <div className={styles.artwork} aria-hidden="true">
      <svg className={styles.darkWaves} viewBox="0 0 660 660" preserveAspectRatio="none">
        <defs>
          <linearGradient id="login-wave-light" x1="0" y1="1" x2="0.8" y2="0">
            <stop offset=".35" stopColor="#fff" stopOpacity="0" />
            <stop offset="1" stopColor="#fff" stopOpacity=".12" />
          </linearGradient>
          <radialGradient id="login-wave-spark">
            <stop stopColor="#fff" stopOpacity=".65" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
        </defs>
        <g fill="url(#login-wave-light)" stroke="#fff" strokeOpacity=".12">
          <path d="M 360,-9 C 513,10 531,109 660,172 L 700,172 V -9 Z" />
          <path d="M 328,669 C 496,645 507,562 665,511 L 700,511 V 669 Z" />
        </g>
        <g fill="none" stroke="#fff" strokeOpacity=".07">
          <path d="M 550,-9 C 628,55 636,110 660,172" />
          <path d="M -19,334 C 70,392 97,447 153,508" />
          <path d="M 458,668 C 539,642 564,617 660,591" />
        </g>
        <circle cx="78" cy="414" r="12" fill="url(#login-wave-spark)" />
        <circle cx="78" cy="414" r="2" fill="#fff" />
        <g fill="#fff" opacity=".17">
          <circle cx="18" cy="59" r=".7" /><circle cx="243" cy="55" r=".6" />
          <circle cx="102" cy="361" r=".7" /><circle cx="642" cy="228" r=".7" />
          <circle cx="560" cy="108" r=".7" /><circle cx="511" cy="541" r=".8" />
        </g>
      </svg>
      <svg className={styles.orbits} viewBox="0 0 660 430">
        <defs>
          <linearGradient id="login-ring" x1="0" y1="1" x2=".65" y2="0">
            <stop stopColor="#fff" stopOpacity=".025" />
            <stop offset=".46" stopColor="#fff" stopOpacity=".17" />
            <stop offset=".7" stopColor="#fff" stopOpacity=".035" />
            <stop offset="1" stopColor="#fff" stopOpacity=".22" />
          </linearGradient>
          <linearGradient id="login-mesh" x1="0" y1="0" x2="1" y2=".72">
            <stop stopColor="#fff" />
            <stop offset=".36" stopColor="#fff" stopOpacity=".22" />
            <stop offset=".62" stopColor="#fff" stopOpacity=".18" />
            <stop offset=".85" stopColor="#fff" stopOpacity=".85" />
            <stop offset="1" stopColor="#fff" stopOpacity=".2" />
          </linearGradient>
          <linearGradient id="login-badge" x2="1" y2="1">
            <stop stopColor="#0a0a0c" />
            <stop offset="1" stopColor="#17171a" />
          </linearGradient>
          <radialGradient id="login-orbit-spark">
            <stop stopColor="#fff" stopOpacity=".7" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <path id="login-star-contour" d="M0 -152 C 8 -61 59 -11 142 0 C 61 9 12 52 0 137 C -12 52 -61 9 -142 0 C -59 -11 -8 -61 0 -152Z" />
        </defs>
        <g fill="none" stroke="url(#login-ring)">
          <ellipse cx="329" cy="212" rx="212" ry="212" />
          <ellipse cx="329" cy="208" rx="143" ry="153" />
        </g>
        <g className={styles.orbitLights}>
          <circle cx="401" cy="13" r="14" fill="url(#login-orbit-spark)" />
          <circle cx="401" cy="13" r="2.4" fill="#fff" />
          <circle cx="452" cy="385" r="14" fill="url(#login-orbit-spark)" />
          <circle cx="452" cy="385" r="2.4" fill="#fff" />
        </g>
        <g className={styles.mesh}>
          <g transform="translate(329 208)" fill="none" stroke="url(#login-mesh)">
            <use href="#login-star-contour" fill="#fff" fillOpacity=".025" strokeOpacity=".55" />
            {Array.from({ length: 39 }, (_, index) => {
              const size = 1 - index * .024;
              return (
                <use
                  key={index}
                  href="#login-star-contour"
                  transform={`rotate(${index * 1.65}) scale(${size})`}
                  strokeDasharray={`.38 ${3.8 + index * .076}`}
                  strokeDashoffset={index * 1.1}
                  strokeWidth={1.05}
                  strokeLinecap="round"
                />
              );
            })}
          </g>
        </g>
        {brands.map(({ name, x, y }) => (
          <g key={name} transform={`translate(${x - 21} ${y - 22})`}>
            <rect width="42" height="44" rx="13" fill="url(#login-badge)" stroke="#fff" strokeOpacity=".14" />
            <path transform="translate(11 12) scale(.8333)" d={brandPaths[name]} fill="#fff" />
          </g>
        ))}
      </svg>
    </div>
  );
}

export function LoginSurface() {
  return (
    <svg className={styles.surface} viewBox="-20 0 540 660" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="login-paper" x2=".3" y2="1">
          <stop stopColor="#fff" />
          <stop offset=".6" stopColor="#fff" />
          <stop offset="1" stopColor="#f8f9fa" />
        </linearGradient>
        <linearGradient id="login-paper-wave" x2=".4" y2="1">
          <stop stopColor="#e5e7eb" stopOpacity=".7" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <clipPath id="login-paper-clip">
          <path d="M45 0 H520 V660 H-20 C-7 646 0 631 0 602 V88 C0 48 17 25 45 0Z" />
        </clipPath>
      </defs>
      <g clipPath="url(#login-paper-clip)">
        <path d="M-20 0 H520 V660 H-20Z" fill="url(#login-paper)" />
        <path d="M424 0 C376 57 302 91 186 126 C350 139 491 97 520 0Z" fill="url(#login-paper-wave)" opacity=".48" />
        <path d="M520 0 C495 67 403 119 244 130 C380 170 490 122 520 89Z" fill="url(#login-paper-wave)" opacity=".65" />
        <path d="M22 660 C109 597 187 581 280 580 C381 578 457 550 520 516 V660Z" fill="url(#login-paper-wave)" opacity=".33" stroke="#fff" />
        <path d="M260 660 C345 621 450 586 520 531 V660Z" fill="url(#login-paper-wave)" opacity=".6" />
      </g>
    </svg>
  );
}
