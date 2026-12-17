"use client";

import { SessionProvider } from "next-auth/react";
import { CardBeams } from "./card-beams";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <CardBeams />
      {children}
    </SessionProvider>
  );
}
