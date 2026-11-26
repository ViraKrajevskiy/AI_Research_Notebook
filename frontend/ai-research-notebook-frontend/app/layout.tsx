import type { Metadata } from "next";
import "./globals.css";
import { Manrope, Source_Serif_4, Fraunces } from "next/font/google";

const sans = Manrope({ subsets: ["latin", "cyrillic"], variable: "--f-sans" });
const serif = Source_Serif_4({ subsets: ["latin", "cyrillic"], variable: "--f-serif" });
const display = Fraunces({ subsets: ["latin"], variable: "--f-display" });

export const metadata: Metadata = { title: "AI Research Notebook" };

const boot = `try{var p=JSON.parse(localStorage.getItem('arn.prefs')||'{}'),r=document.documentElement,m=p.mode||'system';r.dataset.theme=m==='system'?(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'):m;r.dataset.accent=p.accent||'emerald';r.style.setProperty('--read',{s:'15px',m:'16px',l:'18px'}[p.size||'m'])}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className={`${sans.variable} ${serif.variable} ${display.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: boot }} /></head>
      <body>{children}</body>
    </html>
  );
}
