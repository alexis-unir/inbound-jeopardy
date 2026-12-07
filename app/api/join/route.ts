import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

const MAX_TEAMS = 8;
const MAX_PER_GROUP = 4;

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const teamName = String(body.teamName ?? "").trim().slice(0, 30);
  const memberName = String(body.memberName ?? "").trim().slice(0, 30);
  if (!teamName || !memberName) {
    return NextResponse.json(
      { error: "Escribe el nombre del equipo y tu nombre" },
      { status: 400 }
    );
  }

  const admin = getAdmin();
  try {
    // Buscar equipo por nombre (case-insensitive); crearlo si no existe.
    const { data: existing, error: e1 } = await admin
      .from("teams")
      .select("*")
      .ilike("name", teamName)
      .maybeSingle();
    if (e1) throw new Error(e1.message);

    let team = existing;
    if (!team) {
      const { data: allTeams, error: ec } = await admin
        .from("teams")
        .select("id, group_num");
      if (ec) throw new Error(ec.message);
      const list = allTeams ?? [];
      if (list.length >= MAX_TEAMS) {
        return NextResponse.json(
          { error: `Ya hay ${MAX_TEAMS} equipos registrados. Únete a uno existente.` },
          { status: 400 }
        );
      }

      // Asignar Grupo 1 (equipos 1–4, Ronda 1) o Grupo 2 (equipos 5–8, Ronda 2).
      const g1Count = list.filter((t) => t.group_num === 1).length;
      const groupNum = g1Count < MAX_PER_GROUP ? 1 : 2;

      const { data: created, error: e2 } = await admin
        .from("teams")
        .insert({ name: teamName, group_num: groupNum })
        .select()
        .single();
      if (e2) {
        if (e2.code === "23505") {
          const { data: raced, error: e2b } = await admin
            .from("teams")
            .select("*")
            .ilike("name", teamName)
            .maybeSingle();
          if (e2b) throw new Error(e2b.message);
          if (!raced) throw new Error(e2.message);
          team = raced;
        } else {
          throw new Error(e2.message);
        }
      } else {
        team = created;
      }
    }

    // Buscar integrante por nombre dentro del equipo; crearlo si no existe (reconexión).
    const { data: existingMember, error: e3 } = await admin
      .from("members")
      .select("*")
      .eq("team_id", team.id)
      .ilike("name", memberName)
      .maybeSingle();
    if (e3) throw new Error(e3.message);

    let member = existingMember;
    if (!member) {
      const { data: createdM, error: e4 } = await admin
        .from("members")
        .insert({ team_id: team.id, name: memberName })
        .select()
        .single();
      if (e4) {
        if (e4.code === "23505") {
          const { data: racedM, error: e4b } = await admin
            .from("members")
            .select("*")
            .eq("team_id", team.id)
            .ilike("name", memberName)
            .maybeSingle();
          if (e4b) throw new Error(e4b.message);
          if (!racedM) throw new Error(e4.message);
          member = racedM;
        } else {
          throw new Error(e4.message);
        }
      } else {
        member = createdM;
      }
    }

    return NextResponse.json({ team, member });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Error interno";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
