import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "SEOpardy · Modo Individual",
  description: "Versión de 1 jugador a tu ritmo para repasar Inbound Marketing y SEO.",
};

export default function JuegoSingularLayout({ children }: { children: React.ReactNode }) {
  return children;
}
