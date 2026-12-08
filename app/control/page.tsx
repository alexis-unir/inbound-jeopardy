"use client";

import { useEffect, useState } from "react";
import { Board } from "@/lib/components";
import { CATEGORIES, FINAL_QUESTION, getQuestion, TIEBREAKERS, type Letter } from "@/lib/questions";
import { getActiveTeams, getRotationActiveMember, type Member, type Team } from "@/lib/types";
import { useGame, usePresence } from "@/lib/useGame";

const LETTERS: Letter[] = ["a", "b", "c", "d"];

function detectSecondPlaceTie(groupTeams: Team[]): string[] {
  if (groupTeams.length <= 2) return [];
  const sorted = [...groupTeams].sort((a, b) => b.score - a.score);
  const cutoffScore = sorted[1].score;
  const tied = sorted.filter((t) => t.score === cutoffScore);
  // Hay ambigüedad en el puesto 2 si el 2.º y el 3.º empatan en puntaje
  if (sorted[2] && sorted[2].score === cutoffScore) {
    return tied.map((t) => t.name);
  }
  return [];
}

function TeamEditPanel({
  team,
  teamMembers,
  activeMemberId,
  onlineIds,
  busy,
  api,
}: {
  team: Team;
  teamMembers: Member[];
  activeMemberId?: string;
  onlineIds: Set<string>;
  busy: boolean;
  api: (action: string, extra?: Record<string, unknown>) => Promise<unknown>;
}) {
  const [teamInput, setTeamInput] = useState(team.name);
  const [newMember, setNewMember] = useState("");
  const [memberInputs, setMemberInputs] = useState<Record<string, string>>({});

  useEffect(() => {
    setTeamInput(team.name);
  }, [team.name]);

  return (
    <div
      style={{
        marginTop: 8,
        padding: 10,
        borderRadius: 8,
        background: "rgba(0,0,0,0.28)",
        display: "flex",
        flexDirection: "column",
        gap: 8,
        width: "100%",
      }}
    >
      <div className="row" style={{ gap: 6 }}>
        <span className="muted" style={{ fontSize: "0.8rem", minWidth: 110 }}>Nombre del equipo:</span>
        <input
          className="text-input"
          style={{ flex: 1, minWidth: 160, padding: "5px 10px", fontSize: "0.9rem" }}
          maxLength={30}
          value={teamInput}
          onChange={(e) => setTeamInput(e.target.value)}
        />
        <button
          className="btn gold"
          style={{ padding: "5px 12px", fontSize: "0.85rem" }}
          disabled={busy || !teamInput.trim() || teamInput.trim() === team.name}
          onClick={() => api("rename_team", { teamId: team.id, name: teamInput })}
        >
          Guardar nombre
        </button>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span className="muted" style={{ fontSize: "0.8rem" }}>
          Integrantes (🟢 conectado · ⚪ desconectado · ▶ turno actual):
        </span>
        {teamMembers.length === 0 && (
          <p className="muted" style={{ fontSize: "0.85rem" }}>Sin integrantes registrados.</p>
        )}
        {teamMembers.map((m) => {
          const val = memberInputs[m.id] ?? m.name;
          const online = onlineIds.has(m.id);
          const paused = m.is_active === false;
          const isTurn = m.id === activeMemberId;
          return (
            <div key={m.id} className="row" style={{ gap: 6 }}>
              <span title={online ? "Conectado ahora" : "Desconectado"} style={{ fontSize: "0.85rem" }}>
                {online ? "🟢" : "⚪"}
              </span>
              {isTurn && (
                <span className="badge gold" style={{ fontSize: "0.7rem", padding: "2px 6px" }}>
                  ▶ Turno
                </span>
              )}
              <input
                className="text-input"
                style={{
                  flex: 1,
                  minWidth: 130,
                  padding: "4px 8px",
                  fontSize: "0.85rem",
                  opacity: paused ? 0.55 : 1,
                }}
                maxLength={30}
                value={val}
                onChange={(e) => setMemberInputs((prev) => ({ ...prev, [m.id]: e.target.value }))}
              />
              <button
                className="btn ghost"
                style={{ padding: "4px 8px", fontSize: "0.8rem" }}
                disabled={busy || !val.trim() || val.trim() === m.name}
                onClick={() => api("rename_member", { memberId: m.id, name: val })}
              >
                Renombrar
              </button>
              <button
                className="btn ghost"
                style={{ padding: "4px 8px", fontSize: "0.8rem" }}
                disabled={busy}
                onClick={() => api("toggle_member_active", { memberId: m.id })}
                title={paused ? "Reactivar en la rotación" : "Pausar de la rotación sin borrar"}
              >
                {paused ? "▶️ Activar" : "⏸️ Pausar"}
              </button>
              <button
                className="btn ghost"
                style={{ padding: "4px 8px", fontSize: "0.8rem", color: "#ff8080" }}
                disabled={busy}
                onClick={() =>
                  confirm(`¿Quitar a "${m.name}" del equipo ${team.name}?`) &&
                  api("remove_member", { memberId: m.id })
                }
                title="Eliminar integrante (p. ej. duplicado)"
              >
                🗑️ Quitar
              </button>
            </div>
          );
        })}
      </div>

      <div className="row" style={{ gap: 6 }}>
        <input
          className="text-input"
          style={{ flex: 1, minWidth: 160, padding: "5px 10px", fontSize: "0.85rem" }}
          placeholder="Añadir integrante…"
          maxLength={30}
          value={newMember}
          onChange={(e) => setNewMember(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && newMember.trim() && !busy) {
              api("add_member", { teamId: team.id, name: newMember }).then((ok) => {
                if (ok) setNewMember("");
              });
            }
          }}
        />
        <button
          className="btn green"
          style={{ padding: "5px 12px", fontSize: "0.85rem" }}
          disabled={busy || !newMember.trim()}
          onClick={() =>
            api("add_member", { teamId: team.id, name: newMember }).then((ok) => {
              if (ok) setNewMember("");
            })
          }
        >
          + Añadir
        </button>
      </div>
    </div>
  );
}

export default function ControlPage() {
  const { state, teams, members, refetch } = useGame();
  const onlineMemberIds = usePresence(null);
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [authed, setAuthed] = useState(false);
  const [authError, setAuthError] = useState("");
  const [dailyDoubles, setDailyDoubles] = useState<string[]>([]);
  const [answer, setAnswer] = useState<Letter | null>(null);
  const [explanation, setExplanation] = useState<string | null>(null);
  const [pendingDD, setPendingDD] = useState<string | null>(null);
  const [wagerInput, setWagerInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [finalSeconds, setFinalSeconds] = useState(60);

  async function api(action: string, extra: Record<string, unknown> = {}) {
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch("/api/control", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-password": password.trim(),
        },
        body: JSON.stringify({ action, ...extra }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg(data.error ?? "Error");
        return null;
      }
      refetch();
      return data;
    } catch {
      setMsg("Error de conexión");
      return null;
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const saved = sessionStorage.getItem("jeo-admin");
    if (saved) setPassword(saved);
  }, []);

  useEffect(() => {
    if (authed && state?.current_question_id && !answer) {
      api("get_answer", { questionId: state.current_question_id }).then((d) => {
        if (d) {
          setAnswer(d.answer);
          setExplanation(d.explanation);
        }
      });
    }
    if (!state?.current_question_id) {
      setAnswer(null);
      setExplanation(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed, state?.current_question_id]);

  // Temporizador visual de 60s durante la Apuesta Final.
  useEffect(() => {
    if (state?.phase !== "final_answering") {
      setFinalSeconds(60);
      return;
    }
    const timer = setInterval(() => {
      setFinalSeconds((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [state?.phase]);

  async function login() {
    setAuthError("");
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch("/api/control", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-password": password.trim(),
        },
        body: JSON.stringify({ action: "login" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthError(data.error ?? `Error (${res.status})`);
        return;
      }
      sessionStorage.setItem("jeo-admin", password.trim());
      setDailyDoubles(data.dailyDoubles ?? []);
      setAuthed(true);
      refetch();
    } catch {
      setAuthError("Error de conexión con el servidor");
    } finally {
      setBusy(false);
    }
  }

  async function clickCell(qid: string) {
    if (busy) return;
    if (dailyDoubles.includes(qid)) {
      setPendingDD(qid);
      return;
    }
    const d = await api("reveal", { questionId: qid });
    if (d) {
      setAnswer(d.answer);
      setExplanation(d.explanation);
    }
  }

  async function revealDD(teamId: string) {
    if (!pendingDD || busy) return;
    const d = await api("reveal", { questionId: pendingDD, teamId });
    if (d) {
      setAnswer(d.answer);
      setExplanation(d.explanation);
    }
    setPendingDD(null);
    setWagerInput("");
  }

  if (!authed) {
    return (
      <main className="container center-col" style={{ minHeight: "100vh", justifyContent: "center", maxWidth: 400 }}>
        <h1 className="title-gold" style={{ fontSize: "2rem" }}>Panel del moderador</h1>
        <p className="muted">SEOpardy · Inbound Marketing y SEO</p>
        <input
          className="text-input"
          type="password"
          placeholder="Contraseña"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && login()}
        />
        {authError && <p style={{ color: "#ff8080", fontWeight: 700 }}>{authError}</p>}
        <button className="btn gold" style={{ width: "100%", padding: 12 }} onClick={login} disabled={busy || !password}>
          Entrar
        </button>
      </main>
    );
  }

  if (!state) return <main className="container"><p>Cargando…</p></main>;

  const activeTeams = getActiveTeams(teams, state.round);
  const q = state.current_question_id ? getQuestion(state.current_question_id) : null;
  const buzzedTeam = teams.find((t) => t.id === state.buzzed_team_id);
  const ddTeam = teams.find((t) => t.id === state.dd_team_id);
  const inQuestion =
    !!q &&
    !["board", "lobby", "game_over", "dd_wager", "final_wager", "final_answering", "final_revealed"].includes(
      state.phase
    );

  const g1Teams = teams.filter((t) => t.group_num === 1);
  const g2Teams = teams.filter((t) => t.group_num === 2);
  const finalists = teams.filter((t) => t.is_finalist);
  const tieWarningNames =
    state.round === 1 ? detectSecondPlaceTie(g1Teams) : state.round === 2 ? detectSecondPlaceTie(g2Teams) : [];

  const roundTiebreakers = TIEBREAKERS.filter((t) => t.round === state.round);
  const readyWagers = state.final_ready?.wagers ?? [];
  const readyAnswers = state.final_ready?.answers ?? [];
  const isSteal = state.locked_out.length >= 1 && q?.kind === "board";
  const buzzerMode = state.buzzer_mode ?? "rotation";

  return (
    <main className="container" style={{ paddingBottom: 40 }}>
      {/* Barra superior */}
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
        <h1 className="title-gold" style={{ fontSize: "1.4rem" }}>
          🎛️ SEOpardy · Ronda {state.round}{" "}
          <span className="muted" style={{ fontSize: "0.95rem" }}>
            ({state.round === 1 ? "Grupo 1: Equipos 1–4" : state.round === 2 ? "Grupo 2: Equipos 5–8" : "Gran Final"})
          </span>
        </h1>
        <div className="row">
          {state.phase === "board" && (
            <button
              className="btn ghost"
              disabled={busy}
              onClick={() => api("to_lobby")}
              title="Vuelve a mostrar la portada SEOpardy en la exhibición"
            >
              🎬 Portada
            </button>
          )}
          {state.round === 1 && (
            <button
              className="btn"
              disabled={busy}
              onClick={() => {
                const warn =
                  tieWarningNames.length > 0
                    ? `⚠️ Hay empate en el 2.º lugar (${tieWarningNames.join(", ")}). Te recomendamos usar un desempate antes.\n\n`
                    : "";
                if (confirm(`${warn}¿Terminar Ronda 1? Los 2 mejores del Grupo 1 clasifican a la Final y arranca la Ronda 2 (Grupo 2).`)) {
                  api("end_round");
                }
              }}
            >
              Terminar Ronda 1 → Ronda 2
            </button>
          )}
          {state.round === 2 && (
            <button
              className="btn"
              disabled={busy}
              onClick={() => {
                const warn =
                  tieWarningNames.length > 0
                    ? `⚠️ Hay empate en el 2.º lugar (${tieWarningNames.join(", ")}). Te recomendamos usar un desempate antes.\n\n`
                    : "";
                if (confirm(`${warn}¿Terminar Ronda 2 e iniciar la Gran Final (Ronda 3)? Los 4 finalistas iniciarán en 0 puntos.`)) {
                  api("end_round");
                }
              }}
            >
              Terminar Ronda 2 → Gran Final
            </button>
          )}
          {state.round === 3 && state.phase === "board" && (
            <button
              className="btn gold"
              disabled={busy || finalists.length === 0}
              onClick={() => confirm("¿Iniciar Apuesta Final para los 4 finalistas?") && api("start_final")}
            >
              🏆 Apuesta Final
            </button>
          )}
          <button
            className="btn red"
            disabled={busy}
            onClick={() => confirm("¿Terminar el juego y mostrar el ranking final?") && api("end_game")}
          >
            🏁 Terminar juego
          </button>
          <button
            className="btn ghost"
            disabled={busy}
            onClick={async () => {
              if (!confirm("⚠️ ¿Reiniciar TODO? Se borran equipos, puntajes y progreso.")) return;
              const d = await api("reset");
              if (d) {
                const l = await api("login");
                if (l) setDailyDoubles(l.dailyDoubles ?? []);
              }
            }}
          >
            ♻️ Reiniciar
          </button>
        </div>
      </div>

      {msg && <p style={{ color: "#ff8080", fontWeight: 700, marginBottom: 8 }}>{msg}</p>}

      {tieWarningNames.length > 0 && state.phase === "board" && (
        <div className="panel" style={{ marginBottom: 12, border: "2px solid var(--jeo-gold)" }}>
          <strong>⚖️ Empate detectado en el puesto 2:</strong> {tieWarningNames.join(", ")}. Usa una de las preguntas de
          desempate abajo antes de avanzar de ronda (o ajusta manualmente quién es finalista).
        </div>
      )}

      {/* Portada SEOpardy activa */}
      {state.phase === "lobby" && (
        <div className="panel" style={{ marginBottom: 12, border: "2px solid var(--jeo-gold)" }}>
          <p style={{ fontWeight: 800, marginBottom: 4 }}>
            🎬 La exhibición muestra la portada de SEOpardy (con las reglas del torneo).
          </p>
          <p className="muted" style={{ fontSize: "0.9rem", marginBottom: 10 }}>
            Los primeros 4 equipos en registrarse en /equipo entran al Grupo 1 (Ronda 1) y los siguientes 4 al Grupo 2 (Ronda 2).
          </p>
          <button className="btn gold" style={{ padding: "12px 24px", fontSize: "1.05rem" }} disabled={busy} onClick={() => api("start_game")}>
            ▶️ Iniciar Ronda 1 — mostrar tablero
          </button>
        </div>
      )}

      {/* Elegir equipo para Doble o nada */}
      {pendingDD && (
        <div className="panel" style={{ marginBottom: 12, border: "2px solid var(--jeo-gold)" }}>
          <p style={{ fontWeight: 800, marginBottom: 8 }}>
            ⭐ ¡Esa casilla es DOBLE O NADA! ¿Qué equipo la eligió?
          </p>
          <div className="row">
            {(activeTeams.length > 0 ? activeTeams : teams).map((t) => (
              <button key={t.id} className="btn gold" disabled={busy} onClick={() => revealDD(t.id)}>
                {t.name}
              </button>
            ))}
            <button className="btn ghost" onClick={() => setPendingDD(null)}>Cancelar</button>
          </div>
        </div>
      )}

      {/* Pregunta activa (tablero o desempate) */}
      {inQuestion && q && (
        <div className="panel" style={{ marginBottom: 12 }}>
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}>
            <p className="title-gold">
              {q.kind === "tiebreaker" ? "⚖️ DESEMPATE" : CATEGORIES[q.cat - 1]} ·{" "}
              {state.phase === "dd_answering"
                ? `⭐ Doble o nada · apuesta ${state.dd_wager} (${ddTeam?.name})`
                : q.kind === "tiebreaker"
                ? `Ronda ${q.round} (0 pts)`
                : `${q.value} pts`}
            </p>
            {(state.phase === "question" || state.phase === "buzzer_open") && (
              <button
                className={`btn ${buzzerMode === "free" ? "gold" : "ghost"}`}
                style={{ padding: "3px 10px", fontSize: "0.8rem" }}
                disabled={busy}
                onClick={() =>
                  api("set_buzzer_mode", { mode: buzzerMode === "free" ? "rotation" : "free" })
                }
                title="Cambiar entre Rotación con relevo y Buzzer libre"
              >
                {buzzerMode === "free" ? "🔥 Modo: Buzzer libre" : "🔄 Modo: Rotación + relevo"}
              </button>
            )}
          </div>
          <p className="question-text" style={{ fontSize: "1.05rem" }}>{q.text}</p>
          {LETTERS.map((l) => (
            <div
              key={l}
              className={`option${answer === l ? " answer-hint" : ""}${
                state.phase === "revealed" && state.revealed_answer === l ? " correct-reveal" : ""
              }`}
              style={{ fontSize: "0.95rem", padding: "6px 10px" }}
            >
              <span className="letter">{l})</span>
              <span>{q.options[l]}</span>
              {answer === l && <strong style={{ marginLeft: "auto", color: "var(--jeo-gold)" }}>✓ CORRECTA</strong>}
            </div>
          ))}
          {explanation && (
            <div className="explanation-box" style={{ fontSize: "0.9rem", padding: "8px 12px" }}>
              <strong>Explicación para leer:</strong> {explanation}
            </div>
          )}

          {/* Controles según fase */}
          <div className="row" style={{ marginTop: 12 }}>
            {state.phase === "question" && (
              <>
                <button className="btn green" disabled={busy} onClick={() => api("open_buzzer")}>
                  🟢 Habilitar buzzer
                </button>
                <button className="btn ghost" disabled={busy} onClick={() => api("no_answer")}>
                  Pasar / Nadie responde — revelar
                </button>
              </>
            )}
            {state.phase === "buzzer_open" && (
              <>
                <span className="status-banner open" style={{ padding: "8px 14px" }}>
                  Buzzer abierto ({buzzerMode === "free" ? "Libre" : "Rotación + relevo"}) — esperando…
                </span>
                <button className="btn ghost" disabled={busy} onClick={() => api("no_answer")}>
                  Pasar / Nadie responde — revelar
                </button>
              </>
            )}
            {state.phase === "answering" && (
              <>
                <span className="status-banner answering" style={{ padding: "8px 14px" }}>
                  🎤 {buzzedTeam?.name} — {state.buzzed_member_name}
                </span>
                {q.kind === "tiebreaker" ? (
                  <>
                    <button className="btn green" disabled={busy} onClick={() => api("judge", { correct: true })}>
                      ✅ Ganó el desempate
                    </button>
                    <button className="btn red" disabled={busy} onClick={() => api("judge", { correct: false })}>
                      ❌ Incorrecto (reabrir)
                    </button>
                  </>
                ) : (
                  <>
                    <button className="btn green" disabled={busy} onClick={() => api("judge", { correct: true })}>
                      ✅ Correcto (+{q.value})
                    </button>
                    {isSteal && (
                      <button
                        className="btn green"
                        disabled={busy}
                        onClick={() => api("judge", { correct: true, halfValue: true })}
                        title="Regla opcional de rebote a mitad de valor"
                      >
                        ✅ Rebote mitad (+{Math.round(q.value / 2)})
                      </button>
                    )}
                    <button className="btn red" disabled={busy} onClick={() => api("judge", { correct: false })}>
                      ❌ Incorrecto (−{q.value})
                    </button>
                  </>
                )}
              </>
            )}
            {state.phase === "dd_answering" && (
              <>
                <button className="btn green" disabled={busy} onClick={() => api("judge", { correct: true })}>
                  ✅ Correcto (+{state.dd_wager})
                </button>
                <button className="btn red" disabled={busy} onClick={() => api("judge", { correct: false })}>
                  ❌ Incorrecto (−{state.dd_wager})
                </button>
              </>
            )}
            {state.phase === "revealed" && (
              <button className="btn gold" disabled={busy} onClick={() => api("back_to_board")}>
                ← Volver al tablero
              </button>
            )}
          </div>
          {state.phase === "buzzer_open" && state.locked_out.length > 0 && (
            <p className="muted" style={{ marginTop: 8, fontSize: "0.85rem" }}>
              Bloqueados por fallar:{" "}
              {state.locked_out.map((id) => teams.find((t) => t.id === id)?.name).filter(Boolean).join(", ")}
            </p>
          )}
        </div>
      )}

      {/* Apuesta Doble o nada */}
      {state.phase === "dd_wager" && (
        <div className="panel" style={{ marginBottom: 12, border: "2px solid var(--jeo-gold)" }}>
          <p style={{ fontWeight: 800, marginBottom: 8 }}>
            ⭐ Doble o nada — equipo {ddTeam?.name} (puntaje actual: {ddTeam?.score ?? 0}).
            Teclea su apuesta:
          </p>
          <div className="row">
            <input
              className="text-input"
              style={{ width: 140 }}
              type="number"
              min={0}
              placeholder="Apuesta"
              value={wagerInput}
              onChange={(e) => setWagerInput(e.target.value)}
            />
            <button
              className="btn gold"
              disabled={busy || !wagerInput}
              onClick={() => api("set_wager", { amount: Number(wagerInput) })}
            >
              Fijar apuesta y mostrar pregunta
            </button>
            <button className="btn ghost" disabled={busy} onClick={() => api("back_to_board")}>
              Cancelar
            </button>
          </div>
          <p className="muted" style={{ marginTop: 6, fontSize: "0.85rem" }}>
            Mínimo {state.round === 3 ? 200 : 100} · Máximo: el mayor entre su puntaje y {state.round === 3 ? 1000 : 500}.
          </p>
        </div>
      )}

      {/* Control de Apuesta Final */}
      {["final_wager", "final_answering", "final_revealed"].includes(state.phase) && (
        <div className="panel" style={{ marginBottom: 12, border: "2px solid var(--jeo-gold)" }}>
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
            <h2 className="title-gold" style={{ fontSize: "1.2rem" }}>🏆 Control de Apuesta Final</h2>
            {state.phase === "final_answering" && (
              <span className="badge gold" style={{ fontSize: "0.95rem", padding: "4px 12px" }}>
                ⏱ {finalSeconds}s
              </span>
            )}
          </div>
          <p style={{ marginBottom: 8 }}>{FINAL_QUESTION.text}</p>
          <p className="muted" style={{ fontSize: "0.85rem", marginBottom: 10 }}>
            Correcta: <strong style={{ color: "var(--jeo-gold)" }}>A)</strong> {FINAL_QUESTION.options.a}
          </p>

          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
            {finalists.map((t) => {
              const wOk = readyWagers.includes(t.id);
              const aOk = readyAnswers.includes(t.id);
              return (
                <div key={t.id} className="row" style={{ background: "rgba(0,0,0,0.25)", padding: 8, borderRadius: 8 }}>
                  <strong style={{ minWidth: 130 }}>{t.name} ({t.score})</strong>
                  <span className={`badge ${wOk ? "green" : ""}`}>{wOk ? "✓ Apuesta" : "Sin apuesta"}</span>
                  <span className={`badge ${aOk ? "green" : ""}`}>{aOk ? "✓ Respuesta" : "Sin respuesta"}</span>
                  {state.phase === "final_wager" && (
                    <input
                      type="number"
                      className="text-input"
                      style={{ width: 110, padding: "4px 8px", fontSize: "0.9rem" }}
                      placeholder="Apuesta manual"
                      onBlur={(e) => {
                        if (e.target.value !== "") {
                          api("admin_final_entry", { teamId: t.id, wager: Number(e.target.value) });
                        }
                      }}
                    />
                  )}
                  {state.phase === "final_answering" && (
                    <div className="row" style={{ gap: 4 }}>
                      {LETTERS.map((l) => (
                        <button
                          key={l}
                          className="btn ghost"
                          style={{ padding: "4px 10px", fontSize: "0.85rem" }}
                          disabled={busy}
                          onClick={() => api("admin_final_entry", { teamId: t.id, answer: l })}
                        >
                          {l.toUpperCase()}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="row">
            {state.phase === "final_wager" && (
              <>
                <button className="btn gold" disabled={busy} onClick={() => api("open_final_question")}>
                  ▶️ Mostrar Pregunta Final (60s)
                </button>
                <button className="btn ghost" disabled={busy} onClick={() => api("back_to_board")}>
                  Cancelar
                </button>
              </>
            )}
            {state.phase === "final_answering" && (
              <button className="btn green" disabled={busy} onClick={() => api("reveal_final")}>
                🎯 Revelar y calificar Apuesta Final
              </button>
            )}
            {state.phase === "final_revealed" && (
              <>
                <button className="btn red" disabled={busy} onClick={() => api("end_game")}>
                  🏁 Ir al Ranking Final (Podio)
                </button>
                <button className="btn ghost" disabled={busy} onClick={() => api("back_to_board")}>
                  ← Volver al tablero
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Tablero y desempates */}
      {state.phase !== "game_over" && (
        <>
          <p className="muted" style={{ margin: "8px 0", fontSize: "0.85rem" }}>
            Toca una casilla para revelarla. Las marcadas con ★ son Doble o nada (solo tú las ves).
          </p>
          <Board
            state={state}
            onCellClick={state.phase === "board" ? clickCell : undefined}
            showDD
            dailyDoubles={dailyDoubles}
          />

          <div className="panel" style={{ marginTop: 12 }}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span style={{ fontWeight: 800 }}>⚖️ Preguntas de desempate (Ronda {state.round})</span>
              <div className="row">
                {roundTiebreakers.map((tbQ, idx) => {
                  const used = state.used.includes(tbQ.id);
                  return (
                    <button
                      key={tbQ.id}
                      className="btn ghost"
                      disabled={busy || state.phase !== "board" || used}
                      onClick={() => clickCell(tbQ.id)}
                    >
                      {used ? `✓ Desempate ${idx + 1} (usado)` : `Desempate ${idx + 1}`}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}

      {state.phase === "game_over" && (
        <div className="panel" style={{ marginBottom: 12 }}>
          <p style={{ fontWeight: 800 }}>🏁 Juego terminado. El ranking se muestra en la pantalla de exhibición.</p>
          <button className="btn" style={{ marginTop: 8 }} disabled={busy} onClick={() => api("back_to_board")}>
            ← Reabrir tablero
          </button>
        </div>
      )}

      {/* Modo de buzzer y Equipos */}
      <div className="panel" style={{ marginTop: 16 }}>
        <div className="row" style={{ justifyContent: "space-between", marginBottom: 10, gap: 8 }}>
          <p style={{ fontWeight: 800 }}>Equipos ({teams.length}/8)</p>
          <div className="row" style={{ gap: 6 }}>
            <span className="muted" style={{ fontSize: "0.85rem" }}>Modo de buzzer:</span>
            <button
              className={`btn ${buzzerMode === "rotation" ? "gold" : "ghost"}`}
              style={{ padding: "4px 10px", fontSize: "0.85rem" }}
              disabled={busy || buzzerMode === "rotation"}
              onClick={() => api("set_buzzer_mode", { mode: "rotation" })}
              title="Rota entre integrantes activos y habilita botón de relevo para compañeros"
            >
              🔄 Rotación + relevo
            </button>
            <button
              className={`btn ${buzzerMode === "free" ? "gold" : "ghost"}`}
              style={{ padding: "4px 10px", fontSize: "0.85rem" }}
              disabled={busy || buzzerMode === "free"}
              onClick={() => api("set_buzzer_mode", { mode: "free" })}
              title="Cualquier integrante del equipo puede picar el buzzer en cualquier pregunta"
            >
              🔥 Buzzer libre
            </button>
            {buzzerMode === "rotation" && (
              <button
                className="btn ghost"
                style={{ padding: "4px 10px", fontSize: "0.85rem" }}
                disabled={busy}
                onClick={() => api("skip_turn")}
                title="Avanza 1 paso la rotación en todos los equipos"
              >
                ⏭️ Rotar turno
              </button>
            )}
          </div>
        </div>
        {teams.length === 0 && <p className="muted">Nadie se ha registrado todavía.</p>}
        {teams.map((t) => {
          const tm = members.filter((m) => m.team_id === t.id);
          const activeMember = getRotationActiveMember(tm, state.question_counter);
          const isEditing = editingTeamId === t.id;
          return (
            <div key={t.id} style={{ marginBottom: 10, borderBottom: "1px solid rgba(255,255,255,0.1)", paddingBottom: 10 }}>
              <div className="row">
                <strong style={{ minWidth: 120, textTransform: "uppercase" }}>{t.name}</strong>
                <span className="badge">G{t.group_num}</span>
                {t.is_finalist && <span className="badge gold">🏆 Finalista</span>}
                <span className="title-gold" style={{ fontSize: "1.2rem", minWidth: 55 }}>{t.score}</span>
                <button className="btn ghost" style={{ padding: "2px 8px" }} disabled={busy} onClick={() => api("adjust_score", { teamId: t.id, delta: 100 })}>+100</button>
                <button className="btn ghost" style={{ padding: "2px 8px" }} disabled={busy} onClick={() => api("adjust_score", { teamId: t.id, delta: 50 })}>+50</button>
                <button className="btn ghost" style={{ padding: "2px 8px" }} disabled={busy} onClick={() => api("adjust_score", { teamId: t.id, delta: -50 })}>−50</button>
                <button className="btn ghost" style={{ padding: "2px 8px" }} disabled={busy} onClick={() => api("adjust_score", { teamId: t.id, delta: -100 })}>−100</button>
                <button
                  className="btn ghost"
                  style={{ padding: "2px 8px", fontSize: "0.8rem" }}
                  disabled={busy}
                  onClick={() => api("set_group", { teamId: t.id, groupNum: t.group_num === 1 ? 2 : 1 })}
                  title="Cambiar entre Grupo 1 (Ronda 1) y Grupo 2 (Ronda 2)"
                >
                  ↔ G{t.group_num === 1 ? 2 : 1}
                </button>
                <button
                  className="btn ghost"
                  style={{ padding: "2px 8px", fontSize: "0.8rem" }}
                  disabled={busy}
                  onClick={() => api("toggle_finalist", { teamId: t.id })}
                  title="Marcar o desmarcar como finalista para Ronda 3"
                >
                  {t.is_finalist ? "Quitar Finalista" : "⭐ Finalista"}
                </button>
                <span className="muted" style={{ fontSize: "0.85rem" }}>
                  {tm.length === 0
                    ? "sin integrantes"
                    : tm.map((m, idx) => {
                        const dot = onlineMemberIds.has(m.id) ? "🟢" : "⚪";
                        const turn = buzzerMode === "rotation" && m.id === activeMember?.id ? "▶" : "";
                        const paused = m.is_active === false ? " (pausa)" : "";
                        return `${idx > 0 ? " · " : ""}${dot}${turn}${m.name}${paused}`;
                      })}
                </span>
                <button
                  className={`btn ${isEditing ? "gold" : "ghost"}`}
                  style={{ padding: "2px 8px", marginLeft: "auto", fontSize: "0.8rem" }}
                  onClick={() => setEditingTeamId(isEditing ? null : t.id)}
                >
                  {isEditing ? "Cerrar" : "✏️ Editar"}
                </button>
                <button
                  className="btn ghost"
                  style={{ padding: "2px 8px", color: "#ff8080" }}
                  disabled={busy}
                  onClick={() => confirm(`¿Eliminar al equipo ${t.name}?`) && api("remove_team", { teamId: t.id })}
                >
                  ✕
                </button>
              </div>
              {isEditing && (
                <TeamEditPanel
                  team={t}
                  teamMembers={tm}
                  activeMemberId={buzzerMode === "rotation" ? activeMember?.id : undefined}
                  onlineIds={onlineMemberIds}
                  busy={busy}
                  api={api}
                />
              )}
            </div>
          );
        })}
      </div>
    </main>
  );
}
