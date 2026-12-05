import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Ledgerly — personal finance & wealth",
    short_name: "Ledgerly",
    description: "Track income, expenses, loans, investments and net worth in one place.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#080A18",
    theme_color: "#080A18",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
