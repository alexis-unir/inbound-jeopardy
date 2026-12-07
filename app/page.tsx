import Link from "next/link";

export default function Home() {
  return (
    <main
      className="container center-col"
      style={{ minHeight: "100vh", justifyContent: "center" }}
    >
      <h1 className="seopardy-logo-text impact" style={{ fontSize: "clamp(2.4rem,7vw,5rem)", textAlign: "center" }}>
        SEOpardy
      </h1>
      <p style={{ textAlign: "center", fontSize: "1.2rem", fontWeight: 700, color: "var(--jeo-gold)" }}>
        Posiciona tu respuesta antes que los demás.
      </p>
      <p className="muted" style={{ textAlign: "center", fontSize: "1rem" }}>
        Inbound Marketing y SEO · Maestría en Marketing Digital
      </p>
      <div className="center-col" style={{ marginTop: 24, width: "100%", maxWidth: 380 }}>
        <Link href="/equipo" className="btn gold" style={{ width: "100%", textAlign: "center", textDecoration: "none", padding: 16, fontSize: "1.2rem" }}>
          🎮 Soy participante (equipo)
        </Link>
        <Link href="/exhibicion" className="btn" style={{ width: "100%", textAlign: "center", textDecoration: "none", padding: 16 }}>
          📺 Pantalla de exhibición (Zoom)
        </Link>
        <Link href="/control" className="btn ghost" style={{ width: "100%", textAlign: "center", textDecoration: "none", padding: 16 }}>
          🎛️ Panel del moderador
        </Link>
      </div>
    </main>
  );
}
