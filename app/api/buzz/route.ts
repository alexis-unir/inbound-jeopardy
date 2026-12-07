import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/supabaseAdmin";
import { isTeamActiveInRound, type Team } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const teamId = String(body.teamId ?? "");
  const memberId = String(body.memberId ?? "");
  if (!teamId || !memberId) {
    return NextResponse.json({ error: "Datos incompletos" }, { status: 400 });
  }

  const admin = getAdmin();
  try {
    // Lecturas independientes en paralelo para minimizar latencia.
    const [stRes, teamRes, membersRes] = await Promise.all([
      admin.from("game_state").select("*").eq("id", 1).single(),
      admin.from("teams").select("*").eq("id", teamId).single(),
      admin
        .from("members")
        .select("id,name")
        .eq("team_id", teamId)
        .order("created_at", { ascending: true }),
    ]);
    if (stRes.error) throw new Error(stRes.error.message);
    if (teamRes.error) throw new Error(teamRes.error.message);
    if (membersRes.error) throw new Error(membersRes.error.message);

    const st = stRes.data;
    const team = teamRes.data as Team;
    const members = membersRes.data;

    if (!isTeamActiveInRound(team, st.round as 1 | 2 | 3)) {
      return NextResponse.json({ ok: false, reason: "not_in_round" });
    }
    if (st.phase !== "buzzer_open") {
      return NextResponse.json({ ok: false, reason: "closed" });
    }
    if ((st.locked_out as string[]).includes(teamId)) {
      return NextResponse.json({ ok: false, reason: "locked" });
    }

    // Validar rotación: solo el integrante activo del equipo puede picar.
    if (!members || members.length === 0) {
      return NextResponse.json({ ok: false, reason: "no_members" });
    }
    const activeIdx = st.question_counter % members.length;
    const active = members[activeIdx];
    if (active.id !== memberId) {
      return NextResponse.json({ ok: false, reason: "not_your_turn", activeName: active.name });
    }

    // Actualización condicional atómica: solo gana el primero en llegar.
    const { data: won, error: e3 } = await admin
      .from("game_state")
      .update({
        phase: "answering",
        buzzed_team_id: teamId,
        buzzed_member_name: active.name,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1)
      .eq("phase", "buzzer_open")
      .is("buzzed_team_id", null)
      .select();
    if (e3) throw new Error(e3.message);

    if (!won || won.length === 0) {
      return NextResponse.json({ ok: false, reason: "too_late" });
    }
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Error interno";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
