import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { GeistMono } from "geist/font/mono";
import { Toaster } from "sonner";
import "./globals.css";
import "./os-glass.css";

export const metadata: Metadata = {
  title: { default: "HartaOS", template: "%s · HartaOS" },
  description: "Your property database and buyer matching assistant.",
  icons: { icon: "/icon.svg", apple: "/icon-192.png" },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#10234a" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  const dark = jar.get("look")?.value === "dark";
  return (
    <html lang="en" className={`${GeistMono.variable} ${dark ? "dark" : ""}`} data-nav={jar.get("nav")?.value === "mini" ? "mini" : undefined} suppressHydrationWarning>
      <body>
        {children}
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  );
}
