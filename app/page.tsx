import Link from "next/link";
import { BrandLogo, IconGamepad, IconSliders, IconTv, IconUser } from "@/lib/icons";

export default function Home() {
  return (
    <main
      className="container center-col"
      style={{ minHeight: "100vh", justifyContent: "center", gap: 18 }}
    >
      <BrandLogo size="lg" />
      <div style={{ textAlign: "center" }}>
        <p style={{ fontSize: "1.18rem", fontWeight: 700, color: "var(--jeo-gold)" }}>
          Posiciona tu respuesta antes que los demás.
        </p>
        <p className="muted" style={{ fontSize: "0.95rem", marginTop: 4 }}>
          Inbound Marketing y SEO · Maestría en Marketing Digital
        </p>
      </div>
      <div
        className="panel center-col"
        style={{ marginTop: 12, width: "100%", maxWidth: 400, gap: 12, padding: 20 }}
      >
        <Link
          href="/equipo"
          className="btn gold"
          style={{ width: "100%", textDecoration: "none", padding: 15, fontSize: "1.08rem" }}
        >
          <IconGamepad size={20} />
          <span>Soy participante (equipo)</span>
        </Link>
        <Link
          href="/juego-singular"
          className="btn"
          style={{ width: "100%", textDecoration: "none", padding: 14 }}
        >
          <IconUser size={20} />
          <span>Modo individual (1 jugador)</span>
        </Link>
        <Link
          href="/exhibicion"
          className="btn"
          style={{ width: "100%", textDecoration: "none", padding: 14 }}
        >
          <IconTv size={20} />
          <span>Pantalla de exhibición (Zoom)</span>
        </Link>
        <Link
          href="/control"
          className="btn ghost"
          style={{ width: "100%", textDecoration: "none", padding: 14 }}
        >
          <IconSliders size={20} />
          <span>Panel del moderador</span>
        </Link>
      </div>
    </main>
  );
}
