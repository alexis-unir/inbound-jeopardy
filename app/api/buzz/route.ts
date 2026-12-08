import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const teamId = String(body.teamId ?? "");
  const memberId = String(body.memberId ?? "");
  const relay = Boolean(body.relay);
  if (!teamId || !memberId) {
    return NextResponse.json({ error: "Datos incompletos" }, { status: 400 });
  }

  try {
    const admin = getAdmin();
    // Un solo viaje a PostgreSQL: valida estado, equipo, rotación/relevo y asigna atómicamente.
    const { data, error } = await admin.rpc("try_buzz", {
      p_team_id: teamId,
      p_member_id: memberId,
      p_relay: relay,
    });
    if (error) {
      if (error.message.includes("try_buzz")) {
        throw new Error("Falta ejecutar el schema.sql actualizado en Supabase (función try_buzz)");
      }
      throw new Error(error.message);
    }
    return NextResponse.json(data ?? { ok: false, reason: "closed" });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Error interno";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
