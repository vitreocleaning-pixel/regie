import type { Metadata } from "next";
import { Inter, Poppins } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Pubnevo",
  description: "Pubnevo prépare, fait valider et suit les publications, sans envoi avant accord.",
};

const themeBoot = `try{var t=localStorage.getItem("pubnevo-theme");document.documentElement.dataset.theme=t==="light"?"light":"dark";var s=localStorage.getItem("pubnevo-sidebar");if(s==="collapsed")document.documentElement.dataset.sidebar="collapsed";}catch(e){document.documentElement.dataset.theme="dark";}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" data-theme="dark" className={`${inter.variable} ${poppins.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBoot }} />
      </head>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
