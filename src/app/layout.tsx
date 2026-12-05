import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { PwaRegister } from "@/components/damas/pwa-register";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// El basePath se fija en build para GitHub Pages (NEXT_PUBLIC_BASE_PATH=/damas).
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const metadata: Metadata = {
  title: "Damas — damas criollas con soplo",
  description:
    "Jugá damas criollas (base española con soplo) contra bots de 11 niveles, en persona con amigos o online por salas. Tablero 8x8 o 10x10.",
  keywords: ["damas", "criollas", "soplo", "checkers", "draughts", "juego"],
  authors: [{ name: "Damas" }],
  manifest: `${basePath}/manifest.json`,
  icons: {
    icon: [{ url: `${basePath}/icon.svg`, type: "image/svg+xml" }],
    apple: [{ url: `${basePath}/icon.svg` }],
  },
  appleWebApp: {
    capable: true,
    title: "Damas",
    statusBarStyle: "black-translucent",
  },
  applicationName: "Damas",
  openGraph: {
    title: "Damas — damas criollas con soplo",
    description: "Contra bots de 11 niveles, dos jugadores en persona o online por salas.",
    siteName: "Damas",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#111111",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="dark" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster />
        <PwaRegister />
      </body>
    </html>
  );
}
