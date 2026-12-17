import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  // Remove o badge "N" do Next.js no canto inferior esquerdo (só aparece em dev)
  devIndicators: false,
  poweredByHeader: false,
  serverExternalPackages: ["mercadopago", "qrcode", "@prisma/client", "bcryptjs"],
  turbopack: {
    root: path.join(__dirname),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
