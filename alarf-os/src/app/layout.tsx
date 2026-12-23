import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import "./globals.css";

export const metadata: Metadata = { title: { default: "Al-Arf OS", template: "%s · Al-Arf OS" }, description: "Rekod projek flip rumah Al-Arf.", icons: { icon: "/icon.svg" }, robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: "#14181a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="ms"><body>{children}<Toaster theme="dark" position="top-center" richColors closeButton /></body></html>;
}
