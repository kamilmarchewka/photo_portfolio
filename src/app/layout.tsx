import type { Metadata } from "next";
import { Inter_Tight, JetBrains_Mono } from "next/font/google";
import { getSiteSettings } from "@/lib/content";
import "./globals.css";

const ui = Inter_Tight({ subsets: ["latin", "latin-ext"], weight: ["400", "500", "600", "800"], variable: "--font-ui" });
const mono = JetBrains_Mono({ subsets: ["latin", "latin-ext"], weight: ["400", "500"], variable: "--font-mono" });

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSiteSettings();
  return {
    title: { default: `${s.name} · Fotografia`, template: `%s · ${s.name}` },
    description: s.tagline,
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pl" className={`${ui.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
