import type { Metadata } from "next";
import "./globals.css";
import { Manrope, Source_Serif_4 } from "next/font/google";
import { I18nProvider } from "@/lib/i18n";

const sans = Manrope({ subsets: ["latin", "latin-ext", "cyrillic"], variable: "--f-sans" });
const serif = Source_Serif_4({ subsets: ["latin", "latin-ext", "cyrillic"], variable: "--f-serif" });

export const metadata: Metadata = { title: "AI Research Notebook" };

const boot = `try{var p=JSON.parse(localStorage.getItem('arn.prefs')||'{}'),r=document.documentElement,m=p.mode||'system',A=['ink','teal','plum','graphite'];r.dataset.theme=m==='system'?(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'):m;r.dataset.accent=A.indexOf(p.accent)>=0?p.accent:'ink';r.style.setProperty('--read',{s:'15px',m:'16px',l:'18px'}[p.size||'m'])}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className={`${sans.variable} ${serif.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: boot }} /></head>
      <body><I18nProvider>{children}</I18nProvider></body>
    </html>
  );
}
