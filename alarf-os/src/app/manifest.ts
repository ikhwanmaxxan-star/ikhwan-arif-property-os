import type { MetadataRoute } from "next";

/** Lets the app sit on the phone's home screen, which iPhone needs before it allows notifications. */
export default function manifest(): MetadataRoute.Manifest {
  return { id: "/", name: "Al-Arf OS", short_name: "Al-Arf OS", start_url: "/", scope: "/", display: "standalone", background_color: "#101211", theme_color: "#101211", icons: [{ src: "/app-192.png", sizes: "192x192", type: "image/png" }, { src: "/app-512.png", sizes: "512x512", type: "image/png" }, { src: "/app-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }] };
}
