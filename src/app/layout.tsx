import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Antelo Trade — Copiloto de Gestión de Riesgo y Auditoría Anti-Sesgo",
  description:
    "Antelo Trade: Auditoría cuantitativa de ideas de trading, datos de mercado en tiempo real, preservación de capital y Liga Semanal inspirada en Apple HIG.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#0B0B0E] text-[#F5F5F7] font-sans antialiased selection:bg-emerald-500/20 selection:text-emerald-200">
        {/* Luz ambiental sutil superior estilo Fey / macOS */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[420px] bg-[radial-gradient(ellipse_70%_50%_at_50%_-15%,rgba(255,255,255,0.06),transparent)]"
        />
        {children}
      </body>
    </html>
  );
}
