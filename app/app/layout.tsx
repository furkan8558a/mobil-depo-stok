import "./globals.css";
import type { Metadata, Viewport } from "next";
import { AuthProvider } from "@/lib/auth";

export const metadata: Metadata = { title: "Mobil Depo ve Stok Takip", description: "CENG 409 dönem projesi – mobil depo ve stok takip sistemi" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1b2430" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body><AuthProvider>{children}</AuthProvider></body>
    </html>
  );
}
