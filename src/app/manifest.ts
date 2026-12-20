import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ZayonOTP",
    short_name: "ZayonOTP",
    description: "Gmail, iCloud e números virtuais para receber códigos de verificação.",
    start_url: "/app",
    display: "standalone",
    background_color: "#050505",
    theme_color: "#050505",
    icons: [{ src: "/zayon-logo.png", sizes: "any", type: "image/png" }],
  };
}
