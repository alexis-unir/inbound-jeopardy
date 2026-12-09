import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/supabaseAdmin";
import { ANSWERS, BANK_DAILY_DOUBLES, EXPLANATIONS } from "@/lib/answers.server";
import { getQuestion, type Letter } from "@/lib/questions";
import {
  cleanDisplayName,
  getActiveTeams,
  normalizeNameKey,
  type BuzzerMode,
  type FinalResultItem,
  type GameState,
  type Member,
  type Team,
} from "@/lib/types";
import { rebuildFinalReady } from "@/lib/finalHelper.server";

export const dynamic = "force-dynamic";

function unauthorized() {
  return NextResponse.json({ error: "Contraseña incorrecta" }, { status: 401 });
}

async function getState(): Promise<GameState> {
  const { data, error } = await getAdmin()
    .from("game_state")
    .select("*")
    .eq("id", 1)
    .single();
  if (error) throw new Error(error.message);
  return data as GameState;
}

async function setState(patch: Partial<GameState>) {
  const { error } = await getAdmin()
    .from("game_state")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", 1);
  if (error) throw new Error(error.message);
}

async function getTeams(): Promise<Team[]> {
  const { data, error } = await getAdmin()
    .from("teams")
    .select("*")
    .order("created_at");
  if (error) throw new Error(error.message);
  return (data ?? []) as Team[];
}

async function addScore(teamId: string, delta: number): Promise<number> {
  if (delta === 0) {
    const { data, error } = await getAdmin().from("teams").select("score").eq("id", teamId).single();
    if (error) throw new Error(error.message);
    return data.score as number;
  }
  const admin = getAdmin();
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data, error } = await admin
      .from("teams")
      .select("score")
      .eq("id", teamId)
      .single();
    if (error) throw new Error(error.message);
    const prevScore = data.score as number;
    const nextScore = prevScore + delta;
    const { data: updated, error: e2 } = await admin
      .from("teams")
      .update({ score: nextScore })
      .eq("id", teamId)
      .eq("score", prevScore)
      .select();
    if (e2) throw new Error(e2.message);
    if (updated && updated.length > 0) return nextScore;
  }
  throw new Error("No se pudo actualizar el puntaje (demasiada concurrencia)");
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const password = (req.headers.get("x-admin-password") ?? "").trim();
  const adminPassword = (process.env.ADMIN_PASSWORD ?? "").trim();
  if (!adminPassword) {
    return NextResponse.json(
      { error: "Falta configurar ADMIN_PASSWORD en las variables del servidor" },
      { status: 500 }
    );
  }
  if (password !== adminPassword) {
    return unauthorized();
  }

  const action: string = body.action;

  try {
    switch (action) {
      case "login": {
        const st = await getState();
        if (!st.daily_doubles || st.daily_doubles.length === 0) {
          await setState({ daily_doubles: BANK_DAILY_DOUBLES });
        }
        const st2 = await getState();
        return NextResponse.json({ ok: true, dailyDoubles: st2.daily_doubles });
      }

      case "get_answer": {
        const id: string = body.questionId;
        return NextResponse.json({
          answer: ANSWERS[id] ?? null,
          explanation: EXPLANATIONS[id] ?? null,
        });
      }

      case "reveal": {
        const id: string = body.questionId;
        const q = getQuestion(id);
        const st = await getState();
        if (!q || q.kind === "final") {
          return NextResponse.json({ error: "Pregunta no existe" }, { status: 400 });
        }
        if (st.used.includes(id)) {
          return NextResponse.json({ error: "Pregunta ya usada" }, { status: 400 });
        }
        const isDD = q.kind === "board" && st.daily_doubles.includes(id);
        if (isDD) {
          const teamId: string | null = body.teamId ?? null;
          if (!teamId) {
            return NextResponse.json({ error: "Doble o nada requiere elegir equipo" }, { status: 400 });
          }
          await setState({
            current_question_id: id,
            phase: "dd_wager",
            dd_team_id: teamId,
            dd_wager: null,
            buzzed_team_id: null,
            buzzed_member_name: null,
            locked_out: [],
            last_result: null,
            revealed_answer: null,
            revealed_explanation: null,
            question_counter: st.question_counter + 1,
          });
        } else {
          await setState({
            current_question_id: id,
            phase: "question",
            dd_team_id: null,
            dd_wager: null,
            buzzed_team_id: null,
            buzzed_member_name: null,
            locked_out: [],
            last_result: null,
            revealed_answer: null,
            revealed_explanation: null,
            question_counter: st.question_counter + 1,
          });
        }
        return NextResponse.json({
          ok: true,
          isDailyDouble: isDD,
          answer: ANSWERS[id],
          explanation: EXPLANATIONS[id],
        });
      }

      case "set_wager": {
        const amount = Math.max(0, Math.floor(Number(body.amount) || 0));
        await setState({ dd_wager: amount, phase: "dd_answering" });
        return NextResponse.json({ ok: true });
      }

      case "open_buzzer": {
        await setState({
          phase: "buzzer_open",
          buzzed_team_id: null,
          buzzed_member_name: null,
          last_result: null,
        });
        return NextResponse.json({ ok: true });
      }

      case "set_buzzer_mode": {
        const mode = String(body.mode ?? "") as BuzzerMode;
        if (mode !== "rotation" && mode !== "free") {
          return NextResponse.json({ error: "Modo de buzzer inválido" }, { status: 400 });
        }
        await setState({ buzzer_mode: mode });
        return NextResponse.json({ ok: true, mode });
      }

      case "skip_turn": {
        const st = await getState();
        await setState({ question_counter: st.question_counter + 1 });
        return NextResponse.json({ ok: true });
      }

      case "judge": {
        const correct: boolean = !!body.correct;
        const st = await getState();
        const id = st.current_question_id;
        if (!id) return NextResponse.json({ error: "No hay pregunta activa" }, { status: 400 });
        const q = getQuestion(id)!;
        const isDD = st.phase === "dd_answering";

        if (isDD) {
          const wager = st.dd_wager ?? 0;
          if (st.dd_team_id) await addScore(st.dd_team_id, correct ? wager : -wager);
          await setState({
            phase: "revealed",
            used: [...st.used, id],
            last_result: correct ? "correct" : "incorrect",
            revealed_answer: ANSWERS[id],
            revealed_explanation: EXPLANATIONS[id],
            buzzed_team_id: null,
            buzzed_member_name: null,
          });
          return NextResponse.json({ ok: true });
        }

        const teamId = st.buzzed_team_id;
        if (!teamId) {
          return NextResponse.json({ error: "Ningún equipo tiene la palabra" }, { status: 400 });
        }

        const isTiebreaker = q.kind === "tiebreaker";
        const isSteal = !isTiebreaker && st.locked_out.length >= 1;
        const effectiveValue = isSteal ? Math.round(q.value / 2) : q.value;

        if (correct) {
          if (!isTiebreaker) {
            await addScore(teamId, effectiveValue);
          }
          await setState({
            phase: "revealed",
            used: [...st.used, id],
            last_result: "correct",
            revealed_answer: ANSWERS[id],
            revealed_explanation: EXPLANATIONS[id],
          });
        } else {
          if (!isTiebreaker) {
            await addScore(teamId, -effectiveValue);
          }
          const locked = [...st.locked_out, teamId];
          const activeTeams = getActiveTeams(await getTeams(), st.round);
          const allLocked =
            activeTeams.length > 0 && activeTeams.every((t) => locked.includes(t.id));
          // En tablero normal solo se permite 1 robo por pregunta (opción múltiple).
          const stealUsed = !isTiebreaker && st.locked_out.length >= 1;
          if (allLocked || stealUsed) {
            await setState({
              phase: "revealed",
              used: [...st.used, id],
              locked_out: locked,
              last_result: "incorrect",
              revealed_answer: ANSWERS[id],
              revealed_explanation: EXPLANATIONS[id],
              buzzed_team_id: null,
              buzzed_member_name: null,
            });
          } else {
            await setState({
              phase: "buzzer_open",
              locked_out: locked,
              last_result: "incorrect",
              buzzed_team_id: null,
              buzzed_member_name: null,
            });
          }
        }
        return NextResponse.json({ ok: true });
      }

      case "no_answer": {
        const st = await getState();
        const id = st.current_question_id;
        if (!id) return NextResponse.json({ error: "No hay pregunta activa" }, { status: 400 });
        await setState({
          phase: "revealed",
          used: [...st.used, id],
          last_result: null,
          revealed_answer: ANSWERS[id],
          revealed_explanation: EXPLANATIONS[id],
          buzzed_team_id: null,
          buzzed_member_name: null,
        });
        return NextResponse.json({ ok: true });
      }

      case "start_game": {
        await setState({ phase: "board" });
        return NextResponse.json({ ok: true });
      }

      case "to_lobby": {
        await setState({
          phase: "lobby",
          current_question_id: null,
          buzzed_team_id: null,
          buzzed_member_name: null,
          locked_out: [],
          last_result: null,
          revealed_answer: null,
          revealed_explanation: null,
          dd_team_id: null,
          dd_wager: null,
        });
        return NextResponse.json({ ok: true });
      }

      case "back_to_board": {
        await setState({
          phase: "board",
          current_question_id: null,
          buzzed_team_id: null,
          buzzed_member_name: null,
          locked_out: [],
          last_result: null,
          revealed_answer: null,
          revealed_explanation: null,
          dd_team_id: null,
          dd_wager: null,
          final_results: null,
        });
        return NextResponse.json({ ok: true });
      }

      case "end_round": {
        const admin = getAdmin();
        const st = await getState();
        const teams = await getTeams();

        if (st.round === 1) {
          // Clasificar top 2 del Grupo 1 como finalistas.
          const g1 = teams
            .filter((t) => t.group_num === 1)
            .sort((a, b) => b.score - a.score || a.created_at.localeCompare(b.created_at));
          const top2Ids = g1.slice(0, 2).map((t) => t.id);

          for (const t of g1) {
            const shouldBeFinalist = top2Ids.includes(t.id);
            if (t.is_finalist !== shouldBeFinalist) {
              await admin.from("teams").update({ is_finalist: shouldBeFinalist }).eq("id", t.id);
            }
          }

          await setState({
            round: 2,
            phase: "board",
            current_question_id: null,
            buzzed_team_id: null,
            buzzed_member_name: null,
            locked_out: [],
            last_result: null,
            revealed_answer: null,
            revealed_explanation: null,
            dd_team_id: null,
            dd_wager: null,
          });
          return NextResponse.json({ ok: true, nextRound: 2, advancedIds: top2Ids });
        }

        if (st.round === 2) {
          // Clasificar top 2 del Grupo 2 como finalistas y reiniciar puntajes de los 4 finalistas a 0.
          const g2 = teams
            .filter((t) => t.group_num === 2)
            .sort((a, b) => b.score - a.score || a.created_at.localeCompare(b.created_at));
          const g2Top2Ids = g2.slice(0, 2).map((t) => t.id);

          for (const t of g2) {
            const shouldBeFinalist = g2Top2Ids.includes(t.id);
            if (t.is_finalist !== shouldBeFinalist) {
              await admin.from("teams").update({ is_finalist: shouldBeFinalist }).eq("id", t.id);
            }
          }

          // Releer finalistas (top 2 de G1 + top 2 de G2) y poner su puntaje en 0 para la Final.
          await admin.from("teams").update({ score: 0 }).eq("is_finalist", true);

          await setState({
            round: 3,
            phase: "board",
            current_question_id: null,
            buzzed_team_id: null,
            buzzed_member_name: null,
            locked_out: [],
            last_result: null,
            revealed_answer: null,
            revealed_explanation: null,
            dd_team_id: null,
            dd_wager: null,
          });
          return NextResponse.json({ ok: true, nextRound: 3, advancedIds: g2Top2Ids });
        }

        return NextResponse.json({ error: "Ya estás en la Ronda 3 (Final)" }, { status: 400 });
      }

      case "set_group": {
        const teamId: string = body.teamId;
        const groupNum = Number(body.groupNum);
        if (!teamId || (groupNum !== 1 && groupNum !== 2)) {
          return NextResponse.json({ error: "Grupo inválido" }, { status: 400 });
        }
        const { error } = await getAdmin()
          .from("teams")
          .update({ group_num: groupNum })
          .eq("id", teamId);
        if (error) throw new Error(error.message);
        return NextResponse.json({ ok: true });
      }

      case "toggle_finalist": {
        const teamId: string = body.teamId;
        if (!teamId) return NextResponse.json({ error: "Equipo inválido" }, { status: 400 });
        const admin = getAdmin();
        const { data: t, error: e1 } = await admin
          .from("teams")
          .select("is_finalist")
          .eq("id", teamId)
          .single();
        if (e1) throw new Error(e1.message);
        const { error: e2 } = await admin
          .from("teams")
          .update({ is_finalist: !t.is_finalist })
          .eq("id", teamId);
        if (e2) throw new Error(e2.message);
        return NextResponse.json({ ok: true });
      }

      case "start_final": {
        const admin = getAdmin();
        await admin.from("final_submissions").delete().not("team_id", "is", null);
        await setState({
          round: 3,
          phase: "final_wager",
          current_question_id: "R3-FINAL",
          buzzed_team_id: null,
          buzzed_member_name: null,
          locked_out: [],
          last_result: null,
          revealed_answer: null,
          revealed_explanation: null,
          dd_team_id: null,
          dd_wager: null,
          final_ready: { wagers: [], answers: [] },
          final_results: null,
        });
        return NextResponse.json({ ok: true });
      }

      case "admin_final_entry": {
        const teamId: string = body.teamId;
        if (!teamId) return NextResponse.json({ error: "Equipo inválido" }, { status: 400 });
        const admin = getAdmin();
        const { data: team, error: et } = await admin
          .from("teams")
          .select("id, score")
          .eq("id", teamId)
          .single();
        if (et) throw new Error(et.message);

        const patch: Record<string, unknown> = {
          team_id: teamId,
          updated_at: new Date().toISOString(),
        };
        if (body.wager !== undefined && body.wager !== null && body.wager !== "") {
          const maxWager = Math.max(0, team.score as number);
          patch.wager = Math.min(maxWager, Math.max(0, Math.floor(Number(body.wager) || 0)));
        }
        if (body.answer !== undefined && body.answer !== null && body.answer !== "") {
          const letter = String(body.answer).toLowerCase() as Letter;
          if (!["a", "b", "c", "d"].includes(letter)) {
            return NextResponse.json({ error: "Letra inválida" }, { status: 400 });
          }
          patch.answer = letter;
        }
        const { error } = await admin
          .from("final_submissions")
          .upsert(patch, { onConflict: "team_id" });
        if (error) throw new Error(error.message);
        await rebuildFinalReady();
        return NextResponse.json({ ok: true });
      }

      case "open_final_question": {
        await setState({ phase: "final_answering" });
        return NextResponse.json({ ok: true });
      }

      case "reveal_final": {
        const admin = getAdmin();
        const teams = await getTeams();
        const finalists = teams.filter((t) => t.is_finalist);
        const { data: subs, error: es } = await admin
          .from("final_submissions")
          .select("team_id, wager, answer");
        if (es) throw new Error(es.message);

        const correctLetter = ANSWERS["R3-FINAL"];
        const results: FinalResultItem[] = [];

        for (const t of finalists) {
          const sub = (subs ?? []).find((s) => s.team_id === t.id);
          const maxWager = Math.max(0, t.score);
          const wager = Math.min(maxWager, Math.max(0, sub?.wager ?? 0));
          const ans = (sub?.answer as string | null) ?? null;
          const isCorrect = ans === correctLetter;
          const delta = isCorrect ? wager : -wager;
          const newScore = await addScore(t.id, delta);
          results.push({
            teamId: t.id,
            teamName: t.name,
            wager,
            answer: ans,
            correct: isCorrect,
            delta,
            newScore,
          });
        }

        await setState({
          phase: "final_revealed",
          revealed_answer: correctLetter,
          revealed_explanation: EXPLANATIONS["R3-FINAL"],
          final_results: results,
        });
        return NextResponse.json({ ok: true, results });
      }

      case "end_game": {
        await setState({ phase: "game_over", current_question_id: null });
        return NextResponse.json({ ok: true });
      }

      case "adjust_score": {
        const teamId: string = body.teamId;
        const delta = Math.floor(Number(body.delta) || 0);
        if (!teamId || !delta) {
          return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
        }
        await addScore(teamId, delta);
        return NextResponse.json({ ok: true });
      }

      case "rename_team": {
        const teamId: string = body.teamId;
        const name = cleanDisplayName(String(body.name ?? ""));
        if (!teamId || !name) {
          return NextResponse.json({ error: "Escribe un nombre válido para el equipo" }, { status: 400 });
        }
        const teams = await getTeams();
        const key = normalizeNameKey(name);
        if (teams.some((t) => t.id !== teamId && normalizeNameKey(t.name) === key)) {
          return NextResponse.json({ error: "Ya existe otro equipo con ese nombre" }, { status: 400 });
        }
        const { error } = await getAdmin().from("teams").update({ name }).eq("id", teamId);
        if (error) throw new Error(error.message);
        return NextResponse.json({ ok: true });
      }

      case "add_member": {
        const teamId: string = body.teamId;
        const name = cleanDisplayName(String(body.name ?? ""));
        if (!teamId || !name) {
          return NextResponse.json({ error: "Escribe el nombre del integrante" }, { status: 400 });
        }
        const admin = getAdmin();
        const { data: existing, error: e1 } = await admin
          .from("members")
          .select("*")
          .eq("team_id", teamId);
        if (e1) throw new Error(e1.message);
        const key = normalizeNameKey(name);
        if (((existing ?? []) as Member[]).some((m) => normalizeNameKey(m.name) === key)) {
          return NextResponse.json(
            { error: "Ya existe un integrante con ese nombre en el equipo" },
            { status: 400 }
          );
        }
        const { error: e2 } = await admin
          .from("members")
          .insert({ team_id: teamId, name, is_active: true });
        if (e2) throw new Error(e2.message);
        return NextResponse.json({ ok: true });
      }

      case "rename_member": {
        const memberId: string = body.memberId;
        const name = cleanDisplayName(String(body.name ?? ""));
        if (!memberId || !name) {
          return NextResponse.json({ error: "Escribe un nombre válido" }, { status: 400 });
        }
        const admin = getAdmin();
        const { data: target, error: e1 } = await admin
          .from("members")
          .select("id, team_id")
          .eq("id", memberId)
          .single();
        if (e1) throw new Error(e1.message);
        const { data: siblings, error: e2 } = await admin
          .from("members")
          .select("id, name")
          .eq("team_id", target.team_id);
        if (e2) throw new Error(e2.message);
        const key = normalizeNameKey(name);
        if ((siblings ?? []).some((m) => m.id !== memberId && normalizeNameKey(m.name) === key)) {
          return NextResponse.json(
            { error: "Ya existe otro integrante con ese nombre en el equipo" },
            { status: 400 }
          );
        }
        const { error: e3 } = await admin.from("members").update({ name }).eq("id", memberId);
        if (e3) throw new Error(e3.message);
        return NextResponse.json({ ok: true });
      }

      case "toggle_member_active": {
        const memberId: string = body.memberId;
        if (!memberId) return NextResponse.json({ error: "Integrante inválido" }, { status: 400 });
        const admin = getAdmin();
        const { data: m, error: e1 } = await admin
          .from("members")
          .select("is_active")
          .eq("id", memberId)
          .single();
        if (e1) throw new Error(e1.message);
        const { error: e2 } = await admin
          .from("members")
          .update({ is_active: !(m.is_active ?? true) })
          .eq("id", memberId);
        if (e2) throw new Error(e2.message);
        return NextResponse.json({ ok: true });
      }

      case "remove_member": {
        const memberId: string = body.memberId;
        if (!memberId) return NextResponse.json({ error: "Integrante inválido" }, { status: 400 });
        const { error } = await getAdmin().from("members").delete().eq("id", memberId);
        if (error) throw new Error(error.message);
        return NextResponse.json({ ok: true });
      }

      case "remove_team": {
        const teamId: string = body.teamId;
        const { error } = await getAdmin().from("teams").delete().eq("id", teamId);
        if (error) throw new Error(error.message);
        return NextResponse.json({ ok: true });
      }

      case "reset": {
        const admin = getAdmin();
        await admin.from("final_submissions").delete().not("team_id", "is", null);
        await admin.from("members").delete().not("id", "is", null);
        await admin.from("teams").delete().not("id", "is", null);
        await setState({
          round: 1,
          phase: "lobby",
          buzzer_mode: "rotation",
          current_question_id: null,
          buzzed_team_id: null,
          buzzed_member_name: null,
          locked_out: [],
          used: [],
          daily_doubles: BANK_DAILY_DOUBLES,
          dd_wager: null,
          dd_team_id: null,
          question_counter: 0,
          last_result: null,
          revealed_answer: null,
          revealed_explanation: null,
          final_ready: { wagers: [], answers: [] },
          final_results: null,
        });
        return NextResponse.json({ ok: true });
      }

      default:
        return NextResponse.json({ error: "Acción desconocida" }, { status: 400 });
    }
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Error interno";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
