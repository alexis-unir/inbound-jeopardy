import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/supabaseAdmin";
import { cleanDisplayName, normalizeNameKey, type Member, type Team } from "@/lib/types";

export const dynamic = "force-dynamic";

const MAX_TEAMS = 8;
const MAX_PER_GROUP = 4;

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const teamName = cleanDisplayName(String(body.teamName ?? ""));
  const memberName = cleanDisplayName(String(body.memberName ?? ""));
  if (!teamName || !memberName) {
    return NextResponse.json(
      { error: "Escribe el nombre del equipo y tu nombre" },
      { status: 400 }
    );
  }

  const admin = getAdmin();
  try {
    const teamKey = normalizeNameKey(teamName);
    const { data: allTeams, error: e1 } = await admin
      .from("teams")
      .select("*")
      .order("created_at");
    if (e1) throw new Error(e1.message);

    const teamList = (allTeams ?? []) as Team[];
    let team = teamList.find((t) => normalizeNameKey(t.name) === teamKey) ?? null;

    if (!team) {
      if (teamList.length >= MAX_TEAMS) {
        return NextResponse.json(
          { error: `Ya hay ${MAX_TEAMS} equipos registrados. Únete a uno existente.` },
          { status: 400 }
        );
      }

      // Asignar Grupo 1 (equipos 1–4, Ronda 1) o Grupo 2 (equipos 5–8, Ronda 2).
      const g1Count = teamList.filter((t) => t.group_num === 1).length;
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
          team = raced as Team;
        } else {
          throw new Error(e2.message);
        }
      } else {
        team = created as Team;
      }
    }

    // Buscar integrante por clave normalizada (sin acentos, mayúsculas ni espacios extra)
    // para reutilizar la misma ficha al reconectarse y evitar nombres duplicados.
    const memberKey = normalizeNameKey(memberName);
    const { data: teamMembers, error: e3 } = await admin
      .from("members")
      .select("*")
      .eq("team_id", team.id)
      .order("created_at");
    if (e3) throw new Error(e3.message);

    let member =
      ((teamMembers ?? []) as Member[]).find((m) => normalizeNameKey(m.name) === memberKey) ??
      null;

    if (member && member.is_active === false) {
      const { data: reactivated, error: er } = await admin
        .from("members")
        .update({ is_active: true })
        .eq("id", member.id)
        .select()
        .single();
      if (!er && reactivated) member = reactivated as Member;
    }

    if (!member) {
      const { data: createdM, error: e4 } = await admin
        .from("members")
        .insert({ team_id: team.id, name: memberName, is_active: true })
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
          member = racedM as Member;
        } else {
          throw new Error(e4.message);
        }
      } else {
        member = createdM as Member;
      }
    }

    return NextResponse.json({ team, member });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Error interno";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
