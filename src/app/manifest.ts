import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "HartaOS", short_name: "HartaOS", description: "Property database and buyer matching", start_url: "/dashboard", display: "standalone", background_color: "#f3f5f9", theme_color: "#10234a",
    icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }],
  };
}
