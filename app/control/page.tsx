"use client";

import { useEffect, useState } from "react";
import { Board } from "@/lib/components";
import {
  BrandLogo,
  IconArrowLeft,
  IconBell,
  IconBolt,
  IconCheck,
  IconClock,
  IconEdit,
  IconFlag,
  IconMic,
  IconPause,
  IconPlay,
  IconPlus,
  IconRefresh,
  IconScale,
  IconSkipForward,
  IconSliders,
  IconStar,
  IconSwap,
  IconTrash,
  IconTrophy,
  IconTv,
  IconX,
} from "@/lib/icons";
import { CATEGORIES, FINAL_QUESTION, getQuestion, TIEBREAKERS, type Letter } from "@/lib/questions";
import { getActiveTeams, getRotationActiveMember, type Member, type Team } from "@/lib/types";
import { useGame, usePresence } from "@/lib/useGame";

const LETTERS: Letter[] = ["a", "b", "c", "d"];

function detectSecondPlaceTie(groupTeams: Team[]): string[] {
  if (groupTeams.length <= 2) return [];
  const sorted = [...groupTeams].sort((a, b) => b.score - a.score);
  const cutoffScore = sorted[1].score;
  const tied = sorted.filter((t) => t.score === cutoffScore);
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
        marginTop: 6,
        padding: 10,
        borderRadius: 10,
        background: "rgba(5, 10, 31, 0.72)",
        border: "1px solid var(--border-glass)",
        display: "flex",
        flexDirection: "column",
        gap: 8,
        width: "100%",
      }}
    >
      <div className="row" style={{ gap: 6 }}>
        <input
          className="text-input"
          style={{ flex: 1, minWidth: 140, padding: "6px 10px", fontSize: "0.88rem" }}
          maxLength={30}
          value={teamInput}
          onChange={(e) => setTeamInput(e.target.value)}
          aria-label="Nombre del equipo"
        />
        <button
          className="btn gold"
          style={{ padding: "6px 12px", fontSize: "0.82rem" }}
          disabled={busy || !teamInput.trim() || teamInput.trim() === team.name}
          onClick={() => api("rename_team", { teamId: team.id, name: teamInput })}
        >
          Guardar nombre
        </button>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span className="muted" style={{ fontSize: "0.78rem" }}>
          Integrantes (LED verde = conectado · gris = desconectado):
        </span>
        {teamMembers.length === 0 && (
          <p className="muted" style={{ fontSize: "0.82rem" }}>Sin integrantes registrados.</p>
        )}
        {teamMembers.map((m) => {
          const val = memberInputs[m.id] ?? m.name;
          const online = onlineIds.has(m.id);
          const paused = m.is_active === false;
          const isTurn = m.id === activeMemberId;
          return (
            <div key={m.id} className="row" style={{ gap: 5 }}>
              <span
                className={`led-dot ${online ? "online" : "offline"}`}
                title={online ? "Conectado ahora" : "Desconectado"}
              />
              {isTurn && (
                <span className="badge gold" style={{ fontSize: "0.68rem", padding: "2px 6px" }}>
                  Turno
                </span>
              )}
              <input
                className="text-input"
                style={{
                  flex: 1,
                  minWidth: 110,
                  padding: "5px 8px",
                  fontSize: "0.84rem",
                  opacity: paused ? 0.55 : 1,
                }}
                maxLength={30}
                value={val}
                onChange={(e) => setMemberInputs((prev) => ({ ...prev, [m.id]: e.target.value }))}
              />
              <button
                className="btn ghost"
                style={{ padding: "5px 8px", fontSize: "0.78rem" }}
                disabled={busy || !val.trim() || val.trim() === m.name}
                onClick={() => api("rename_member", { memberId: m.id, name: val })}
                title="Guardar nuevo nombre"
              >
                <IconCheck size={14} />
              </button>
              <button
                className="btn ghost"
                style={{ padding: "5px 8px", fontSize: "0.78rem" }}
                disabled={busy}
                onClick={() => api("toggle_member_active", { memberId: m.id })}
                title={paused ? "Reactivar en la rotación" : "Pausar de la rotación sin borrar"}
              >
                {paused ? <IconPlay size={14} /> : <IconPause size={14} />}
              </button>
              <button
                className="btn ghost"
                style={{ padding: "5px 8px", fontSize: "0.78rem", color: "#fca5a5" }}
                disabled={busy}
                onClick={() =>
                  confirm(`¿Quitar a "${m.name}" del equipo ${team.name}?`) &&
                  api("remove_member", { memberId: m.id })
                }
                title="Quitar integrante"
              >
                <IconTrash size={14} />
              </button>
            </div>
          );
        })}
      </div>

      <div className="row" style={{ gap: 6 }}>
        <input
          className="text-input"
          style={{ flex: 1, minWidth: 140, padding: "6px 10px", fontSize: "0.84rem" }}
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
          style={{ padding: "6px 12px", fontSize: "0.82rem" }}
          disabled={busy || !newMember.trim()}
          onClick={() =>
            api("add_member", { teamId: team.id, name: newMember }).then((ok) => {
              if (ok) setNewMember("");
            })
          }
        >
          <IconPlus size={14} />
          <span>Añadir</span>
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
      <main className="container center-col" style={{ minHeight: "100vh", justifyContent: "center", maxWidth: 420 }}>
        <BrandLogo size="md" />
        <div className="panel center-col" style={{ width: "100%", gap: 14, padding: 22 }}>
          <div style={{ textAlign: "center" }}>
            <h1 className="title-gold" style={{ fontSize: "1.65rem" }}>Panel del moderador</h1>
            <p className="muted" style={{ fontSize: "0.9rem" }}>Consola de operación · Inbound Marketing y SEO</p>
          </div>
          <input
            className="text-input"
            type="password"
            placeholder="Contraseña de administrador"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && login()}
          />
          {authError && <p style={{ color: "#fca5a5", fontWeight: 700, textAlign: "center" }}>{authError}</p>}
          <button className="btn gold" style={{ width: "100%", padding: 12 }} onClick={login} disabled={busy || !password}>
            <IconSliders size={18} />
            <span>Entrar a consola</span>
          </button>
        </div>
      </main>
    );
  }

  if (!state) {
    return (
      <main className="container center-col" style={{ minHeight: "100vh", justifyContent: "center" }}>
        <BrandLogo size="md" />
        <p className="muted">Cargando consola…</p>
      </main>
    );
  }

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
    <main className="control-shell">
      {/* Barra superior de producción */}
      <header className="control-topbar">
        <div className="row" style={{ gap: 14 }}>
          <BrandLogo size="sm" />
          <span className="broadcast-round-pill">
            Ronda {state.round} · {state.round === 1 ? "Grupo 1 (1–4)" : state.round === 2 ? "Grupo 2 (5–8)" : "Gran Final"}
          </span>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {state.phase === "board" && (
            <button
              className="btn ghost"
              disabled={busy}
              onClick={() => api("to_lobby")}
              title="Vuelve a mostrar la portada SEOpardy en la exhibición"
            >
              <IconTv size={16} />
              <span>Portada</span>
            </button>
          )}
          {state.round === 1 && (
            <button
              className="btn"
              disabled={busy}
              onClick={() => {
                const warn =
                  tieWarningNames.length > 0
                    ? `Hay empate en el 2.º lugar (${tieWarningNames.join(", ")}). Te recomendamos usar un desempate antes.\n\n`
                    : "";
                if (confirm(`${warn}¿Terminar Ronda 1? Los 2 mejores del Grupo 1 clasifican a la Final y arranca la Ronda 2 (Grupo 2).`)) {
                  api("end_round");
                }
              }}
            >
              <span>Terminar Ronda 1 → Ronda 2</span>
            </button>
          )}
          {state.round === 2 && (
            <button
              className="btn"
              disabled={busy}
              onClick={() => {
                const warn =
                  tieWarningNames.length > 0
                    ? `Hay empate en el 2.º lugar (${tieWarningNames.join(", ")}). Te recomendamos usar un desempate antes.\n\n`
                    : "";
                if (confirm(`${warn}¿Terminar Ronda 2 e iniciar la Gran Final (Ronda 3)? Los 4 finalistas iniciarán en 0 puntos.`)) {
                  api("end_round");
                }
              }}
            >
              <span>Terminar Ronda 2 → Gran Final</span>
            </button>
          )}
          {state.round === 3 && state.phase === "board" && (
            <button
              className="btn gold"
              disabled={busy || finalists.length === 0}
              onClick={() => confirm("¿Iniciar Apuesta Final para los 4 finalistas?") && api("start_final")}
            >
              <IconTrophy size={16} />
              <span>Apuesta Final</span>
            </button>
          )}
          <button
            className="btn red"
            disabled={busy}
            onClick={() => confirm("¿Terminar el juego y mostrar el ranking final?") && api("end_game")}
          >
            <IconFlag size={16} />
            <span>Terminar juego</span>
          </button>
          <button
            className="btn ghost"
            disabled={busy}
            onClick={async () => {
              if (!confirm("¿Reiniciar TODO? Se borran equipos, puntajes y progreso.")) return;
              const d = await api("reset");
              if (d) {
                const l = await api("login");
                if (l) setDailyDoubles(l.dailyDoubles ?? []);
              }
            }}
          >
            <IconRefresh size={16} />
            <span>Reiniciar</span>
          </button>
        </div>
      </header>

      {msg && (
        <div className="panel" style={{ marginBottom: 12, borderColor: "#ef4444", color: "#fca5a5", fontWeight: 700 }}>
          {msg}
        </div>
      )}

      <div className="control-grid">
        {/* Columna principal: escenario activo + tablero */}
        <div className="control-main">
          {tieWarningNames.length > 0 && state.phase === "board" && (
            <div className="panel" style={{ borderColor: "var(--jeo-gold)" }}>
              <div className="row" style={{ gap: 8 }}>
                <IconScale size={18} style={{ color: "var(--jeo-gold)" }} />
                <strong>Empate detectado en el puesto 2:</strong>
                <span>{tieWarningNames.join(", ")}. Usa un desempate abajo antes de avanzar de ronda.</span>
              </div>
            </div>
          )}

          {state.phase === "lobby" && (
            <div className="panel" style={{ borderColor: "var(--jeo-gold)" }}>
              <p style={{ fontWeight: 800, marginBottom: 4 }}>
                La exhibición muestra la portada de SEOpardy con las reglas del torneo.
              </p>
              <p className="muted" style={{ fontSize: "0.9rem", marginBottom: 12 }}>
                Los primeros 4 equipos en registrarse en /equipo entran al Grupo 1 (Ronda 1) y los siguientes 4 al Grupo 2 (Ronda 2).
              </p>
              <button className="btn gold" style={{ padding: "11px 22px", fontSize: "1rem" }} disabled={busy} onClick={() => api("start_game")}>
                <IconPlay size={17} />
                <span>Iniciar Ronda 1 — mostrar tablero</span>
              </button>
            </div>
          )}

          {pendingDD && (
            <div className="panel" style={{ borderColor: "var(--jeo-gold)" }}>
              <p style={{ fontWeight: 800, marginBottom: 10, display: "flex", alignItems: "center", gap: 8 }}>
                <IconStar size={18} style={{ color: "var(--jeo-gold)" }} fill="currentColor" />
                <span>Casilla Doble o nada — ¿qué equipo la eligió?</span>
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

          {inQuestion && q && (
            <div className="panel" style={{ borderColor: "var(--border-gold)" }}>
              <div className="lower-third">
                <span className="lower-third-cat">
                  {q.kind === "tiebreaker" ? <IconScale size={16} /> : null}
                  <span>{q.kind === "tiebreaker" ? "Desempate" : CATEGORIES[q.cat - 1]}</span>
                </span>
                <div className="row" style={{ gap: 8 }}>
                  {(state.phase === "question" || state.phase === "buzzer_open") && (
                    <button
                      className={`btn ${buzzerMode === "free" ? "gold" : "ghost"}`}
                      style={{ padding: "4px 10px", fontSize: "0.8rem" }}
                      disabled={busy}
                      onClick={() =>
                        api("set_buzzer_mode", { mode: buzzerMode === "free" ? "rotation" : "free" })
                      }
                      title="Cambiar entre Rotación con relevo y Buzzer libre"
                    >
                      {buzzerMode === "free" ? <IconBolt size={14} /> : <IconRefresh size={14} />}
                      <span>{buzzerMode === "free" ? "Modo: Buzzer libre" : "Modo: Rotación + relevo"}</span>
                    </button>
                  )}
                  <span className="lower-third-val">
                    {state.phase === "dd_answering"
                      ? `Doble o nada · ${state.dd_wager} (${ddTeam?.name})`
                      : q.kind === "tiebreaker"
                      ? `Ronda ${q.round}`
                      : isSteal && (state.phase === "buzzer_open" || state.phase === "answering")
                      ? `Rebote · ${Math.round(q.value / 2)} pts`
                      : `${q.value} pts`}
                  </span>
                </div>
              </div>

              <p className="question-text" style={{ fontSize: "1.05rem" }}>{q.text}</p>
              {LETTERS.map((l) => (
                <div
                  key={l}
                  className={`option${answer === l ? " answer-hint" : ""}${
                    state.phase === "revealed" && state.revealed_answer === l ? " correct-reveal" : ""
                  }`}
                  style={{ fontSize: "0.94rem", padding: "7px 10px" }}
                >
                  <span className="letter">{l}</span>
                  <span>{q.options[l]}</span>
                  {answer === l && (
                    <span
                      className="badge gold"
                      style={{ marginLeft: "auto", flexShrink: 0 }}
                    >
                      <IconCheck size={13} />
                      <span>Correcta</span>
                    </span>
                  )}
                </div>
              ))}
              {explanation && (
                <div className="explanation-box" style={{ fontSize: "0.88rem", padding: "9px 12px" }}>
                  <strong>Explicación para leer:</strong> {explanation}
                </div>
              )}

              <div className="row" style={{ marginTop: 12 }}>
                {state.phase === "question" && (
                  <>
                    <button className="btn green" disabled={busy} onClick={() => api("open_buzzer")}>
                      <IconBell size={16} />
                      <span>Habilitar buzzer</span>
                    </button>
                    <button className="btn ghost" disabled={busy} onClick={() => api("no_answer")}>
                      Pasar / Nadie responde — revelar
                    </button>
                  </>
                )}
                {state.phase === "buzzer_open" && (
                  <>
                    <span className="status-banner open" style={{ width: "auto", padding: "8px 14px", fontSize: "0.95rem" }}>
                      <IconBell size={16} />
                      <span>
                        {isSteal ? `Rebote abierto (${Math.round(q.value / 2)} pts)` : "Buzzer abierto"} · {buzzerMode === "free" ? "Libre" : "Rotación + relevo"}
                      </span>
                    </span>
                    <button className="btn ghost" disabled={busy} onClick={() => api("no_answer")}>
                      Pasar / Nadie responde — revelar
                    </button>
                  </>
                )}
                {state.phase === "answering" && (
                  <>
                    <span className="status-banner answering" style={{ width: "auto", padding: "8px 14px", fontSize: "0.95rem" }}>
                      <IconMic size={16} />
                      <span>{buzzedTeam?.name} — {state.buzzed_member_name}</span>
                    </span>
                    {q.kind === "tiebreaker" ? (
                      <>
                        <button className="btn green" disabled={busy} onClick={() => api("judge", { correct: true })}>
                          <IconCheck size={16} />
                          <span>Ganó el desempate</span>
                        </button>
                        <button className="btn red" disabled={busy} onClick={() => api("judge", { correct: false })}>
                          <IconX size={16} />
                          <span>Incorrecto (reabrir)</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <button className="btn green" disabled={busy} onClick={() => api("judge", { correct: true })}>
                          <IconCheck size={16} />
                          <span>
                            {isSteal
                              ? `Rebote correcto (+${Math.round(q.value / 2)})`
                              : `Correcto (+${q.value})`}
                          </span>
                        </button>
                        <button className="btn red" disabled={busy} onClick={() => api("judge", { correct: false })}>
                          <IconX size={16} />
                          <span>
                            {isSteal
                              ? `Rebote incorrecto (−${Math.round(q.value / 2)})`
                              : `Incorrecto (−${q.value})`}
                          </span>
                        </button>
                      </>
                    )}
                  </>
                )}
                {state.phase === "dd_answering" && (
                  <>
                    <button className="btn green" disabled={busy} onClick={() => api("judge", { correct: true })}>
                      <IconCheck size={16} />
                      <span>Correcto (+{state.dd_wager})</span>
                    </button>
                    <button className="btn red" disabled={busy} onClick={() => api("judge", { correct: false })}>
                      <IconX size={16} />
                      <span>Incorrecto (−{state.dd_wager})</span>
                    </button>
                  </>
                )}
                {state.phase === "revealed" && (
                  <button className="btn gold" disabled={busy} onClick={() => api("back_to_board")}>
                    <IconArrowLeft size={16} />
                    <span>Volver al tablero</span>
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

          {state.phase === "dd_wager" && (
            <div className="panel" style={{ borderColor: "var(--jeo-gold)" }}>
              <p style={{ fontWeight: 800, marginBottom: 8, display: "flex", alignItems: "center", gap: 8 }}>
                <IconStar size={18} style={{ color: "var(--jeo-gold)" }} fill="currentColor" />
                <span>Doble o nada — {ddTeam?.name} (puntaje actual: {ddTeam?.score ?? 0}). Teclea su apuesta:</span>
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

          {["final_wager", "final_answering", "final_revealed"].includes(state.phase) && (
            <div className="panel" style={{ borderColor: "var(--jeo-gold)" }}>
              <div className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
                <h2 className="title-gold" style={{ fontSize: "1.25rem", display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <IconTrophy size={18} />
                  <span>Control de Apuesta Final</span>
                </h2>
                {state.phase === "final_answering" && (
                  <span className="badge gold tabular" style={{ fontSize: "0.95rem", padding: "4px 12px" }}>
                    <IconClock size={14} />
                    <span>{finalSeconds}s</span>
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
                    <div key={t.id} className="row" style={{ background: "rgba(5,10,31,0.65)", padding: 8, borderRadius: 8 }}>
                      <strong style={{ minWidth: 130 }}>{t.name} ({t.score})</strong>
                      <span className={`badge ${wOk ? "green" : ""}`}>{wOk ? "Apuesta lista" : "Sin apuesta"}</span>
                      <span className={`badge ${aOk ? "green" : ""}`}>{aOk ? "Respondido" : "Sin respuesta"}</span>
                      {state.phase === "final_wager" && (
                        <input
                          type="number"
                          className="text-input"
                          style={{ width: 120, padding: "4px 8px", fontSize: "0.88rem" }}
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
                              style={{ padding: "4px 10px", fontSize: "0.82rem" }}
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
                      <IconPlay size={16} />
                      <span>Mostrar Pregunta Final (60s)</span>
                    </button>
                    <button className="btn ghost" disabled={busy} onClick={() => api("back_to_board")}>
                      Cancelar
                    </button>
                  </>
                )}
                {state.phase === "final_answering" && (
                  <button className="btn green" disabled={busy} onClick={() => api("reveal_final")}>
                    <IconCheck size={16} />
                    <span>Revelar y calificar Apuesta Final</span>
                  </button>
                )}
                {state.phase === "final_revealed" && (
                  <>
                    <button className="btn red" disabled={busy} onClick={() => api("end_game")}>
                      <IconTrophy size={16} />
                      <span>Ir al Ranking Final (Podio)</span>
                    </button>
                    <button className="btn ghost" disabled={busy} onClick={() => api("back_to_board")}>
                      <IconArrowLeft size={16} />
                      <span>Volver al tablero</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {state.phase !== "game_over" && (
            <>
              <div>
                <p className="muted" style={{ marginBottom: 6, fontSize: "0.82rem" }}>
                  Toca una casilla para revelarla. Las marcadas con estrella son Doble o nada (solo visibles aquí).
                </p>
                <Board
                  state={state}
                  onCellClick={state.phase === "board" ? clickCell : undefined}
                  showDD
                  dailyDoubles={dailyDoubles}
                />
              </div>

              <div className="panel">
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <span style={{ fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 8 }}>
                    <IconScale size={17} style={{ color: "var(--jeo-gold)" }} />
                    <span>Preguntas de desempate (Ronda {state.round})</span>
                  </span>
                  <div className="row">
                    {roundTiebreakers.map((tbQ, idx) => {
                      const used = state.used.includes(tbQ.id);
                      return (
                        <button
                          key={tbQ.id}
                          className="btn ghost"
                          style={{ padding: "6px 12px", fontSize: "0.86rem" }}
                          disabled={busy || state.phase !== "board" || used}
                          onClick={() => clickCell(tbQ.id)}
                        >
                          {used ? `Desempate ${idx + 1} (usado)` : `Desempate ${idx + 1}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          )}

          {state.phase === "game_over" && (
            <div className="panel">
              <p style={{ fontWeight: 800 }}>Juego terminado. El ranking se muestra en la pantalla de exhibición.</p>
              <button className="btn" style={{ marginTop: 10 }} disabled={busy} onClick={() => api("back_to_board")}>
                <IconArrowLeft size={16} />
                <span>Reabrir tablero</span>
              </button>
            </div>
          )}
        </div>

        {/* Columna derecha fija: modo de buzzer y gestión de equipos */}
        <aside className="control-sidebar">
          <div className="panel" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span style={{ fontWeight: 800, fontSize: "0.95rem" }}>Control de buzzer</span>
              {buzzerMode === "rotation" && (
                <button
                  className="btn ghost"
                  style={{ padding: "4px 10px", fontSize: "0.8rem" }}
                  disabled={busy}
                  onClick={() => api("skip_turn")}
                  title="Avanza 1 paso la rotación en todos los equipos"
                >
                  <IconSkipForward size={14} />
                  <span>Rotar turno</span>
                </button>
              )}
            </div>
            <div className="segmented" style={{ width: "100%", justifyContent: "space-between" }}>
              <button
                type="button"
                style={{ flex: 1, justifyContent: "center" }}
                className={buzzerMode === "rotation" ? "active" : ""}
                disabled={busy || buzzerMode === "rotation"}
                onClick={() => api("set_buzzer_mode", { mode: "rotation" })}
              >
                <IconRefresh size={14} />
                <span>Rotación + relevo</span>
              </button>
              <button
                type="button"
                style={{ flex: 1, justifyContent: "center" }}
                className={buzzerMode === "free" ? "active" : ""}
                disabled={busy || buzzerMode === "free"}
                onClick={() => api("set_buzzer_mode", { mode: "free" })}
              >
                <IconBolt size={14} />
                <span>Buzzer libre</span>
              </button>
            </div>
          </div>

          <div className="panel" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <p style={{ fontWeight: 800 }}>Equipos ({teams.length}/8)</p>
              <span className="muted" style={{ fontSize: "0.78rem" }}>LED verde = en línea</span>
            </div>
            {teams.length === 0 && <p className="muted" style={{ fontSize: "0.9rem" }}>Nadie se ha registrado todavía.</p>}
            {teams.map((t) => {
              const tm = members.filter((m) => m.team_id === t.id);
              const activeMember = getRotationActiveMember(tm, state.question_counter);
              const isEditing = editingTeamId === t.id;
              const isInCurrentRound =
                (state.round === 1 && t.group_num === 1) ||
                (state.round === 2 && t.group_num === 2) ||
                (state.round === 3 && t.is_finalist);

              return (
                <div
                  key={t.id}
                  className={`team-card-row${isInCurrentRound ? " active-turn" : ""}`}
                >
                  <div className="row" style={{ justifyContent: "space-between", gap: 6 }}>
                    <div className="row" style={{ gap: 6 }}>
                      <strong style={{ textTransform: "uppercase", fontSize: "0.95rem" }}>{t.name}</strong>
                      <span className="badge">G{t.group_num}</span>
                      {t.is_finalist && (
                        <span className="badge gold">
                          <IconTrophy size={11} />
                          <span>Final</span>
                        </span>
                      )}
                    </div>
                    <span className="title-gold tabular" style={{ fontSize: "1.4rem" }}>{t.score}</span>
                  </div>

                  <div className="row" style={{ gap: 4 }}>
                    <button className="btn ghost" style={{ padding: "3px 8px", fontSize: "0.78rem" }} disabled={busy} onClick={() => api("adjust_score", { teamId: t.id, delta: -100 })}>−100</button>
                    <button className="btn ghost" style={{ padding: "3px 8px", fontSize: "0.78rem" }} disabled={busy} onClick={() => api("adjust_score", { teamId: t.id, delta: -50 })}>−50</button>
                    <button className="btn ghost" style={{ padding: "3px 8px", fontSize: "0.78rem" }} disabled={busy} onClick={() => api("adjust_score", { teamId: t.id, delta: 50 })}>+50</button>
                    <button className="btn ghost" style={{ padding: "3px 8px", fontSize: "0.78rem" }} disabled={busy} onClick={() => api("adjust_score", { teamId: t.id, delta: 100 })}>+100</button>
                    <button
                      className="btn ghost"
                      style={{ padding: "3px 8px", fontSize: "0.76rem", marginLeft: "auto" }}
                      disabled={busy}
                      onClick={() => api("set_group", { teamId: t.id, groupNum: t.group_num === 1 ? 2 : 1 })}
                      title="Reasignar entre Grupo 1 y Grupo 2"
                    >
                      <IconSwap size={12} />
                      <span>G{t.group_num === 1 ? 2 : 1}</span>
                    </button>
                    <button
                      className={`btn ${t.is_finalist ? "gold" : "ghost"}`}
                      style={{ padding: "3px 8px", fontSize: "0.76rem" }}
                      disabled={busy}
                      onClick={() => api("toggle_finalist", { teamId: t.id })}
                      title="Marcar o desmarcar como finalista"
                    >
                      <IconStar size={12} fill={t.is_finalist ? "currentColor" : "none"} />
                    </button>
                    <button
                      className={`btn ${isEditing ? "gold" : "ghost"}`}
                      style={{ padding: "3px 8px", fontSize: "0.76rem" }}
                      onClick={() => setEditingTeamId(isEditing ? null : t.id)}
                      title="Editar equipo e integrantes"
                    >
                      <IconEdit size={12} />
                      <span>{isEditing ? "Cerrar" : "Editar"}</span>
                    </button>
                    <button
                      className="btn ghost"
                      style={{ padding: "3px 7px", fontSize: "0.76rem", color: "#fca5a5" }}
                      disabled={busy}
                      onClick={() => confirm(`¿Eliminar al equipo ${t.name}?`) && api("remove_team", { teamId: t.id })}
                      title="Eliminar equipo"
                    >
                      <IconX size={13} />
                    </button>
                  </div>

                  <div className="row" style={{ gap: 6 }}>
                    {tm.length === 0 ? (
                      <span className="muted" style={{ fontSize: "0.8rem" }}>Sin integrantes</span>
                    ) : (
                      tm.map((m) => {
                        const online = onlineMemberIds.has(m.id);
                        const isTurn = buzzerMode === "rotation" && m.id === activeMember?.id;
                        const paused = m.is_active === false;
                        return (
                          <span
                            key={m.id}
                            className={`member-pill${isTurn ? " turn" : ""}${paused ? " paused" : ""}`}
                            style={{ padding: "3px 9px", fontSize: "0.78rem" }}
                          >
                            <span className={`led-dot ${online ? "online" : "offline"}`} />
                            <span>{m.name}</span>
                            {paused && <span>(pausa)</span>}
                          </span>
                        );
                      })
                    )}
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
        </aside>
      </div>
    </main>
  );
}
