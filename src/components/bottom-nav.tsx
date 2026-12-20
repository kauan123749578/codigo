"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const SUPPORT_URL = "https://wa.me/5511960453298";

const items = [
  { href: "/app", label: "Home", icon: HomeIcon, exact: true },
  { href: "/app/historico", label: "Histórico", icon: HistoryIcon },
  { href: "/app/carteira", label: "Carteira", icon: WalletIcon },
] as const;

export function BottomNav() {
  const pathname = usePathname();
  const isActive = (href: string, exact?: boolean) => (exact ? pathname === href : pathname.startsWith(href));
  const cls = (active: boolean) =>
    `flex flex-1 flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition ${
      active ? "text-white" : "text-[#62626B] hover:text-zinc-300"
    }`;

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#1E1E26] bg-[#060608]/95 backdrop-blur-xl lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      aria-label="Navegação"
    >
      <div className="mx-auto flex h-16 max-w-md items-stretch px-2">
        {items.map(({ href, label, icon: Icon, ...rest }) => {
          const active = isActive(href, "exact" in rest ? rest.exact : false);
          return (
            <Link key={href} href={href} className={cls(active)} aria-current={active ? "page" : undefined}>
              <Icon />
              {label}
            </Link>
          );
        })}
        <a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer" className={cls(false)}>
          <SupportIcon />
          Suporte
        </a>
      </div>
    </nav>
  );
}

const p = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", "aria-hidden": true } as const;

function HomeIcon() {
  return (
    <svg {...p}>
      <path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5H15v-5h-6v5H5.5A1.5 1.5 0 0 1 4 19v-8.5Z" fill="currentColor" />
    </svg>
  );
}

function HistoryIcon() {
  return (
    <svg {...p}>
      <path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12 8v4.5l3 1.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function WalletIcon() {
  return (
    <svg {...p}>
      <rect x="3" y="6" width="18" height="13" rx="2.5" stroke="currentColor" strokeWidth="1.7" />
      <path d="M3 10h18M16 14.5h2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function SupportIcon() {
  return (
    <svg {...p}>
      <path d="M4 13v-1a8 8 0 0 1 16 0v1" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <rect x="3" y="13" width="4" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.7" />
      <rect x="17" y="13" width="4" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  );
}
