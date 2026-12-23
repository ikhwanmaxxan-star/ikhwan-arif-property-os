import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Wealth Lens", description: "Investment Performance & Wealth Intelligence", applicationName: "Wealth Lens",
  appleWebApp: { capable: true, title: "Wealth Lens", statusBarStyle: "black-translucent" },
  icons: { icon: "/icon.svg", apple: "/apple-icon.png" }, robots: { index: false, follow: false }, formatDetection: { telephone: false },
};
export const viewport: Viewport = { themeColor: "#0b1220", viewportFit: "cover", width: "device-width", initialScale: 1 };

/** Applies the saved theme before the first paint. */
const theme = `try{var s=JSON.parse(localStorage.getItem("wl-settings")||"{}");document.documentElement.dataset.theme=s.theme==="light"?"light":"dark";if(s.lang==="en")document.documentElement.lang="en"}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="ms" data-theme="dark" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: theme }} /></head><body>{children}</body></html>;
}
