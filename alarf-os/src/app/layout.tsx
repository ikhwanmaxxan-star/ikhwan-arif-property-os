import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import "./globals.css";

export const metadata: Metadata = { title: { default: "Al-Arf OS", template: "%s · Al-Arf OS" }, description: "Records of the houses Al-Arf flips.", icons: { icon: "/icon.svg", apple: "/app-180.png" }, appleWebApp: { title: "Al-Arf OS", statusBarStyle: "black" }, robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: "#101211" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}<Toaster theme="dark" position="top-center" toastOptions={{ style: { background: "#232726", border: "1px solid #3a413f", color: "#f5f2ec", borderRadius: 16, fontFamily: "inherit" } }} /></body></html>;
}
