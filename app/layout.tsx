import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SEOpardy — Posiciona tu respuesta antes que los demás.",
  description: "Juego de repaso tipo Jeopardy · Inbound Marketing y SEO · Maestría en Marketing Digital",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
