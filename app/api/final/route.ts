import { NextResponse } from "next/server";
import { rebuildFinalReady } from "@/lib/finalHelper.server";
import { getAdmin } from "@/lib/supabaseAdmin";
import type { Letter } from "@/lib/questions";

export const dynamic = "force-dynamic";

const VALID_LETTERS: Letter[] = ["a", "b", "c", "d"];

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");
  const teamId = String(body.teamId ?? "");
  if (!teamId) {
    return NextResponse.json({ error: "Equipo requerido" }, { status: 400 });
  }

  const admin = getAdmin();
  try {
    const [stRes, teamRes] = await Promise.all([
      admin.from("game_state").select("phase, round").eq("id", 1).single(),
      admin.from("teams").select("id, score, is_finalist").eq("id", teamId).single(),
    ]);
    if (stRes.error) throw new Error(stRes.error.message);
    if (teamRes.error) throw new Error(teamRes.error.message);

    const st = stRes.data;
    const team = teamRes.data;
    if (!team.is_finalist) {
      return NextResponse.json({ error: "Solo los equipos finalistas participan en la Apuesta Final" }, { status: 403 });
    }

    if (action === "wager") {
      if (st.phase !== "final_wager") {
        return NextResponse.json({ error: "La ventana de apuestas ya cerró" }, { status: 400 });
      }
      const maxWager = Math.max(0, team.score as number);
      const raw = Math.floor(Number(body.amount) || 0);
      const wager = Math.min(maxWager, Math.max(0, raw));

      const { error } = await admin
        .from("final_submissions")
        .upsert(
          { team_id: teamId, wager, updated_at: new Date().toISOString() },
          { onConflict: "team_id" }
        );
      if (error) throw new Error(error.message);
      await rebuildFinalReady();
      return NextResponse.json({ ok: true, wager });
    }

    if (action === "answer") {
      if (st.phase !== "final_answering") {
        return NextResponse.json({ error: "La ventana de respuesta final no está abierta" }, { status: 400 });
      }
      const letter = String(body.letter ?? "").toLowerCase() as Letter;
      if (!VALID_LETTERS.includes(letter)) {
        return NextResponse.json({ error: "Opción inválida" }, { status: 400 });
      }
      const { error } = await admin
        .from("final_submissions")
        .upsert(
          { team_id: teamId, answer: letter, updated_at: new Date().toISOString() },
          { onConflict: "team_id" }
        );
      if (error) throw new Error(error.message);
      await rebuildFinalReady();
      return NextResponse.json({ ok: true, answer: letter });
    }

    return NextResponse.json({ error: "Acción inválida" }, { status: 400 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Error interno";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
