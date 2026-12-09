"use client";

import type { ReactNode } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Scoreboard } from "@/lib/components";
import {
  BrandLogo,
  IconBell,
  IconBolt,
  IconCheck,
  IconClock,
  IconGamepad,
  IconHand,
  IconLock,
  IconMic,
  IconPause,
  IconStar,
  IconTrophy,
  IconX,
} from "@/lib/icons";
import { FINAL_QUESTION, getQuestion, type Letter } from "@/lib/questions";
import { getActiveTeams, getRotationActiveMember, isTeamActiveInRound } from "@/lib/types";
import { sounds, unlockAudio, useGame, usePresence } from "@/lib/useGame";

type Session = { teamId: string; teamName: string; memberId: string; memberName: string };
const LETTERS: Letter[] = ["a", "b", "c", "d"];

function TeamLogoBar() {
  return (
    <div className="team-logo-bar">
      <BrandLogo size="sm" />
    </div>
  );
}

export default function EquipoPage() {
  const { state, teams, members, refetch } = useGame();
  const [session, setSession] = useState<Session | null>(null);
  const onlineMemberIds = usePresence(
    session ? { memberId: session.memberId, teamId: session.teamId } : null
  );
  const [teamName, setTeamName] = useState("");
  const [memberName, setMemberName] = useState("");
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [sendingBuzz, setSendingBuzz] = useState(false);
  const [finalWagerInput, setFinalWagerInput] = useState("");
  const [finalBusy, setFinalBusy] = useState(false);
  const [finalMsg, setFinalMsg] = useState("");
  const [chosenFinalLetter, setChosenFinalLetter] = useState<Letter | null>(null);

  useEffect(() => {
    const raw = localStorage.getItem("jeo-session");
    if (raw) {
      try {
        setSession(JSON.parse(raw));
      } catch {}
    }
  }, []);

  // Desbloquea el audio una sola vez al primer toque en la página (clave si recargan sesión).
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  // Sincroniza cambios hechos por el moderador (renombres o eliminación de equipo/integrante).
  useEffect(() => {
    if (!session || !state) return;
    const teamExists = teams.find((t) => t.id === session.teamId);
    if (teams.length > 0 && !teamExists) {
      localStorage.removeItem("jeo-session");
      setSession(null);
      return;
    }
    const memberExists = members.find((m) => m.id === session.memberId);
    if (teamExists && !memberExists) {
      localStorage.removeItem("jeo-session");
      setSession(null);
      setError("Tu registro fue actualizado o eliminado por el moderador. Vuelve a entrar.");
      return;
    }
    if (
      teamExists &&
      memberExists &&
      (teamExists.name !== session.teamName || memberExists.name !== session.memberName)
    ) {
      const updated: Session = {
        ...session,
        teamName: teamExists.name,
        memberName: memberExists.name,
      };
      localStorage.setItem("jeo-session", JSON.stringify(updated));
      setSession(updated);
    }
  }, [session, state, teams, members]);

  useEffect(() => {
    if (state?.phase !== "final_wager" && state?.phase !== "final_answering") {
      setFinalMsg("");
    }
    if (state?.phase === "board" || state?.phase === "lobby") {
      setFinalWagerInput("");
      setChosenFinalLetter(null);
    }
  }, [state?.phase]);

  const myTeam = teams.find((t) => t.id === session?.teamId);
  const myMembers = useMemo(
    () => members.filter((m) => m.team_id === session?.teamId),
    [members, session]
  );
  const buzzerMode = state?.buzzer_mode ?? "rotation";
  const activeMember = useMemo(
    () => getRotationActiveMember(myMembers, state?.question_counter ?? 0),
    [myMembers, state?.question_counter]
  );
  const selfMember = myMembers.find((m) => m.id === session?.memberId);
  const isMyTurn = buzzerMode === "free" || activeMember?.id === session?.memberId;
  const isActiveInRound = !!myTeam && !!state && isTeamActiveInRound(myTeam, state.round);
  const isLocked = !!session && !!state?.locked_out.includes(session.teamId);

  const buzzerEnabled =
    !!state && state.phase === "buzzer_open" && isActiveInRound && isMyTurn && !isLocked;

  const buzzerPressable =
    !!state &&
    (state.phase === "buzzer_open" || state.phase === "question") &&
    isActiveInRound &&
    isMyTurn &&
    !isLocked;

  const canRelay =
    !!state &&
    buzzerMode === "rotation" &&
    (state.phase === "buzzer_open" || state.phase === "question") &&
    isActiveInRound &&
    !isLocked &&
    !isMyTurn &&
    !!activeMember;

  const activeIsOffline = !!activeMember && !onlineMemberIds.has(activeMember.id);

  useEffect(() => {
    if (buzzerEnabled) sounds.beep();
    if (state?.phase !== "buzzer_open" && state?.phase !== "question") {
      setFeedback("");
    } else if (state?.phase === "buzzer_open") {
      setFeedback("");
    }
  }, [buzzerEnabled, state?.phase]);

  async function join() {
    setError("");
    setJoining(true);
    unlockAudio();
    try {
      const res = await fetch("/api/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teamName, memberName }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Error al unirse");
        return;
      }
      const s: Session = {
        teamId: data.team.id,
        teamName: data.team.name,
        memberId: data.member.id,
        memberName: data.member.name,
      };
      localStorage.setItem("jeo-session", JSON.stringify(s));
      setSession(s);
    } catch {
      setError("Error de conexión");
    } finally {
      setJoining(false);
    }
  }

  const buzzInFlight = useRef(false);

  async function buzz(relay = false) {
    if (!session || !state) return;
    if (state.phase === "question") {
      navigator.vibrate?.(15);
      setFeedback(
        relay
          ? "Espera a que el moderador habilite el buzzer para tomar el relevo."
          : "El buzzer aún no está abierto — atentos a la señal."
      );
      return;
    }
    if (state.phase !== "buzzer_open") return;
    if (buzzInFlight.current) return;

    buzzInFlight.current = true;
    setSendingBuzz(true);
    setFeedback("Enviando señal…");
    navigator.vibrate?.(35);

    try {
      const res = await fetch("/api/buzz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teamId: session.teamId, memberId: session.memberId, relay }),
      });
      const data = await res.json();
      if (data.ok) {
        setFeedback(relay ? "Relevo exitoso — ganaron la palabra." : "Ganaron la palabra.");
        sounds.play("buzzerPress");
      } else if (data.reason === "too_late") {
        setFeedback("Otro equipo picó primero.");
      } else if (data.reason === "closed") {
        setFeedback("El buzzer aún no está abierto — atentos a la señal.");
      } else if (data.reason === "not_your_turn") {
        setFeedback(`Le toca picar a ${data.activeName}.`);
      } else if (data.reason === "locked") {
        setFeedback("Su equipo ya falló esta pregunta.");
      } else if (data.reason === "not_in_round") {
        setFeedback("Tu equipo no juega en esta ronda.");
      } else if (data.error) {
        setFeedback(data.error);
      }
    } catch {
      setFeedback("Error de conexión — intenten de nuevo.");
    } finally {
      buzzInFlight.current = false;
      setSendingBuzz(false);
    }
  }

  async function sendFinalWager() {
    if (!session) return;
    setFinalBusy(true);
    setFinalMsg("");
    try {
      const res = await fetch("/api/final", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "wager", teamId: session.teamId, amount: Number(finalWagerInput) || 0 }),
      });
      const data = await res.json();
      if (!res.ok) setFinalMsg(data.error ?? "Error al guardar apuesta");
      else {
        setFinalMsg(`Apuesta secreta registrada: ${data.wager} pts`);
        refetch();
      }
    } catch {
      setFinalMsg("Error de conexión");
    } finally {
      setFinalBusy(false);
    }
  }

  async function sendFinalAnswer(letter: Letter) {
    if (!session) return;
    setFinalBusy(true);
    setFinalMsg("");
    try {
      const res = await fetch("/api/final", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "answer", teamId: session.teamId, letter }),
      });
      const data = await res.json();
      if (!res.ok) setFinalMsg(data.error ?? "Error al enviar respuesta");
      else {
        setChosenFinalLetter(letter);
        setFinalMsg(`Respuesta "${letter.toUpperCase()}" enviada en secreto`);
        refetch();
      }
    } catch {
      setFinalMsg("Error de conexión");
    } finally {
      setFinalBusy(false);
    }
  }

  function leave() {
    localStorage.removeItem("jeo-session");
    setSession(null);
  }

  // ── Registro ────────────────────────────────────────────────────────
  if (!session) {
    return (
      <main className="container center-col" style={{ minHeight: "100dvh", justifyContent: "center", maxWidth: 420 }}>
        <BrandLogo size="md" />
        <div className="panel center-col" style={{ width: "100%", gap: 12, padding: 20 }}>
          <div style={{ textAlign: "center" }}>
            <h1 className="title-gold" style={{ fontSize: "1.65rem" }}>Únete al juego</h1>
            <p className="muted" style={{ fontSize: "0.88rem", marginTop: 4 }}>
              Si tu equipo ya existe, escribe el mismo nombre para unirte a él.
            </p>
          </div>
          <input
            className="text-input"
            placeholder="Nombre del equipo"
            value={teamName}
            maxLength={30}
            onChange={(e) => setTeamName(e.target.value)}
          />
          <input
            className="text-input"
            placeholder="Tu nombre"
            value={memberName}
            maxLength={30}
            onChange={(e) => setMemberName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && join()}
          />
          {error && <p style={{ color: "#fca5a5", fontWeight: 700, textAlign: "center", fontSize: "0.9rem" }}>{error}</p>}
          <button
            className="btn gold"
            style={{ width: "100%", padding: 13, fontSize: "1.05rem" }}
            disabled={joining || !teamName.trim() || !memberName.trim()}
            onClick={join}
          >
            <IconGamepad size={19} />
            <span>{joining ? "Uniéndose…" : "Entrar al equipo"}</span>
          </button>
        </div>
      </main>
    );
  }

  // ── Juego ───────────────────────────────────────────────────────────
  const q = state?.current_question_id ? getQuestion(state.current_question_id) : null;
  const buzzedTeam = teams.find((t) => t.id === state?.buzzed_team_id);
  const ddTeam = teams.find((t) => t.id === state?.dd_team_id);
  const weBuzzed = state?.buzzed_team_id === session.teamId;
  const isSteal = (state?.locked_out.length ?? 0) >= 1 && q?.kind === "board";
  const reboundPts = q ? Math.round(q.value / 2) : 0;
  const activeTeams = state ? getActiveTeams(teams, state.round) : teams;

  let statusText = "Esperando al moderador…";
  let statusClass = "closed";
  let statusIcon: ReactNode = <IconClock size={18} />;

  if (state) {
    if (state.phase === "lobby") {
      statusText = "SEOpardy está por comenzar — escuchen las reglas";
      statusIcon = <IconClock size={18} />;
    } else if (state.phase === "game_over") {
      statusText = "Fin del juego — miren el ranking en pantalla";
      statusIcon = <IconTrophy size={18} />;
    } else if (myTeam && !isActiveInRound && state.phase !== "final_revealed") {
      statusIcon = <IconClock size={18} />;
      if (state.round === 1) {
        statusText = "Ronda 1 en curso (Grupo 1) — tu equipo juega en la Ronda 2";
      } else if (state.round === 2 && myTeam.is_finalist) {
        statusText = "Clasificaron a la Gran Final (Ronda 3) — esperen la Ronda 2";
        statusIcon = <IconTrophy size={18} />;
      } else if (state.round === 2) {
        statusText = "Ronda 2 en curso (Grupo 2) — gracias por participar";
      } else {
        statusText = "Gran Final (Ronda 3) en curso — disfruten el cierre";
      }
    } else {
      switch (state.phase) {
        case "board":
          statusText = `Ronda ${state.round} — elijan casilla al moderador`;
          statusIcon = <IconGamepad size={18} />;
          break;
        case "question":
          statusIcon = <IconLock size={18} />;
          statusText = q
            ? q.kind === "tiebreaker"
              ? "Pregunta de desempate — buzzer aún cerrado"
              : `Pregunta de ${q.value} pts — buzzer aún cerrado`
            : "Pregunta en curso";
          break;
        case "buzzer_open":
          if (isLocked) {
            statusText = "Su equipo ya falló esta pregunta";
            statusIcon = <IconX size={18} />;
          } else if (buzzerMode === "free") {
            statusText = isSteal
              ? `REBOTE LIBRE (${reboundPts} pts) — ¡pica cualquiera del equipo!`
              : "BUZZER LIBRE — ¡pica cualquiera del equipo!";
            statusClass = "open";
            statusIcon = <IconBolt size={18} />;
          } else if (isMyTurn) {
            statusText = isSteal ? `¡REBOTE (${reboundPts} pts)! ¡PICA YA!` : "¡TU TURNO! ¡PICA YA!";
            statusClass = "open";
            statusIcon = <IconBell size={18} />;
          } else {
            statusIcon = activeIsOffline ? <IconHand size={18} /> : <IconClock size={18} />;
            statusText = activeIsOffline
              ? `${isSteal ? `Rebote (${reboundPts} pts) · ` : ""}Turno de ${activeMember?.name ?? "…"} (desconectado) — tomen el relevo`
              : `${isSteal ? `Rebote (${reboundPts} pts) · ` : ""}Le toca picar a ${activeMember?.name ?? "…"}`;
          }
          break;
        case "answering":
          statusIcon = <IconMic size={18} />;
          statusText = weBuzzed
            ? `${state.buzzed_member_name} tiene la palabra — responde en voz alta`
            : `Responde el equipo ${buzzedTeam?.name ?? "…"}`;
          statusClass = weBuzzed ? "answering" : "closed";
          break;
        case "dd_wager":
        case "dd_answering":
          statusIcon = <IconStar size={18} fill="currentColor" />;
          statusText =
            state.dd_team_id === session.teamId
              ? "DOBLE O NADA para su equipo — anuncien apuesta y respondan"
              : `Doble o nada del equipo ${ddTeam?.name ?? "…"}`;
          statusClass = state.dd_team_id === session.teamId ? "dd" : "closed";
          break;
        case "revealed":
          statusIcon = state.last_result === "correct" ? <IconCheck size={18} /> : <IconX size={18} />;
          statusText =
            state.last_result === "correct"
              ? "Respuesta correcta"
              : state.last_result === "incorrect"
              ? "Incorrecta — miren la explicación en pantalla"
              : "Respuesta revelada en pantalla";
          break;
        case "final_wager":
          statusIcon = <IconTrophy size={18} />;
          statusText = "Apuesta Final — ingresen cuánto apuestan en secreto";
          statusClass = "answering";
          break;
        case "final_answering":
          statusIcon = <IconTrophy size={18} />;
          statusText = "Apuesta Final — elijan su respuesta (60s)";
          statusClass = "open";
          break;
        case "final_revealed":
          statusIcon = <IconTrophy size={18} />;
          statusText = "Resultados de la Apuesta Final en pantalla";
          break;
      }
    }
  }

  const maxFinalWager = Math.max(0, myTeam?.score ?? 0);
  const myFinalResult = state?.final_results?.find((r) => r.teamId === session.teamId);
  const buzzerBtnClass = [
    "buzzer",
    state?.phase === "question" && buzzerPressable ? "waiting" : "",
    sendingBuzz ? "sending" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const ringClass = [
    "buzzer-ring",
    buzzerEnabled ? "live" : state?.phase === "question" && buzzerPressable ? "waiting" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <main className="team-shell">
      <TeamLogoBar />
      <header className="team-header">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <strong style={{ textTransform: "uppercase", fontSize: "0.98rem" }}>
              {myTeam?.name ?? session.teamName}
            </strong>
            <span className="muted" style={{ fontSize: "0.88rem" }}>· {session.memberName}</span>
          </div>
          {myTeam && (
            <div className="row" style={{ marginTop: 4, gap: 6 }}>
              <span className="badge">Grupo {myTeam.group_num}</span>
              {myTeam.is_finalist && (
                <span className="badge gold">
                  <IconTrophy size={11} />
                  <span>Finalista</span>
                </span>
              )}
              {selfMember?.is_active === false && (
                <span className="badge" style={{ borderColor: "rgba(245,158,11,0.45)", color: "#fcd34d" }}>
                  <IconPause size={11} />
                  <span>En pausa</span>
                </span>
              )}
            </div>
          )}
        </div>
        <button className="btn ghost" style={{ padding: "5px 11px", fontSize: "0.8rem" }} onClick={leave}>
          Salir
        </button>
      </header>

      <div className={`status-banner ${statusClass}`}>
        {statusIcon}
        <span>{statusText}</span>
      </div>

      {/* Apuesta final: fase de apuesta */}
      {state?.phase === "final_wager" && myTeam?.is_finalist ? (
        <div className="panel center-col" style={{ width: "100%", borderColor: "var(--jeo-gold)" }}>
          <p style={{ fontWeight: 700, textAlign: "center" }}>
            Tu puntaje actual: <span className="title-gold tabular">{myTeam.score} pts</span>
          </p>
          <p className="muted" style={{ fontSize: "0.85rem", textAlign: "center" }}>
            {maxFinalWager === 0
              ? "Con 0 o menos puntos, tu apuesta es 0 y aun así puedes responder."
              : `Puedes apostar entre 0 y ${maxFinalWager} puntos en secreto.`}
          </p>
          <input
            className="text-input"
            type="number"
            min={0}
            max={maxFinalWager}
            placeholder="0"
            value={finalWagerInput}
            onChange={(e) => setFinalWagerInput(e.target.value)}
          />
          <button className="btn gold" style={{ width: "100%" }} disabled={finalBusy} onClick={sendFinalWager}>
            {finalBusy ? "Guardando…" : "Enviar apuesta secreta"}
          </button>
          {finalMsg && (
            <p style={{ fontWeight: 700, color: "#86efac", textAlign: "center", display: "inline-flex", alignItems: "center", gap: 6 }}>
              <IconCheck size={16} />
              <span>{finalMsg}</span>
            </p>
          )}
        </div>
      ) : state?.phase === "final_answering" && myTeam?.is_finalist ? (
        <div className="panel" style={{ width: "100%", borderColor: "var(--jeo-gold)" }}>
          <p style={{ fontWeight: 700, marginBottom: 10, fontSize: "0.95rem" }}>
            Selecciona la opción de tu equipo:
          </p>
          {LETTERS.map((l) => (
            <button
              key={l}
              className={`option-btn${chosenFinalLetter === l ? " selected" : ""}`}
              disabled={finalBusy}
              onClick={() => sendFinalAnswer(l)}
            >
              <span className="letter">{l}</span>
              <span>{FINAL_QUESTION.options[l]}</span>
            </button>
          ))}
          {finalMsg && (
            <p style={{ fontWeight: 700, color: "#86efac", textAlign: "center", display: "inline-flex", alignItems: "center", gap: 6 }}>
              <IconCheck size={16} />
              <span>{finalMsg}</span>
            </p>
          )}
        </div>
      ) : state?.phase === "final_revealed" && myFinalResult ? (
        <div className="panel center-col" style={{ width: "100%", borderColor: "var(--jeo-gold)" }}>
          <p style={{ fontWeight: 800, fontSize: "1.15rem", display: "inline-flex", alignItems: "center", gap: 8 }}>
            {myFinalResult.correct ? <IconCheck size={20} style={{ color: "#86efac" }} /> : <IconX size={20} style={{ color: "#fca5a5" }} />}
            <span>{myFinalResult.correct ? "Acertaron la Apuesta Final" : "No acertaron la Apuesta Final"}</span>
          </p>
          <p className="tabular">
            Apostaron <strong>{myFinalResult.wager}</strong> · Puntaje final:{" "}
            <strong className="title-gold">{myFinalResult.newScore} pts</strong>
          </p>
        </div>
      ) : (
        <div className="buzzer-stage">
          <div className={ringClass}>
            <button
              className={buzzerBtnClass}
              disabled={!buzzerPressable}
              onPointerDown={() => buzz(false)}
            >
              {sendingBuzz ? "Enviando…" : state?.phase === "question" && buzzerPressable ? "Espera" : "¡Picar!"}
            </button>
          </div>

          {canRelay && activeMember && (
            <div className="center-col" style={{ gap: 5, width: "100%" }}>
              <button
                className={`btn relay-btn ${activeIsOffline ? "gold" : "ghost"}`}
                onPointerDown={() => buzz(true)}
              >
                <IconHand size={18} />
                <span>
                  {activeIsOffline
                    ? `${activeMember.name} desconectado · Tomar relevo`
                    : `Tomar relevo (picar por ${activeMember.name})`}
                </span>
              </button>
              <span className="muted" style={{ fontSize: "0.75rem", textAlign: "center" }}>
                Úsalo si tu compañero en turno tuvo fallas técnicas o no puede responder
              </span>
            </div>
          )}

          {feedback && (
            <p style={{ fontWeight: 700, fontSize: "1.02rem", textAlign: "center", color: "var(--jeo-gold-bright)" }}>
              {feedback}
            </p>
          )}
        </div>
      )}

      <div className="panel" style={{ width: "100%", padding: 12 }}>
        <p className="muted" style={{ marginBottom: 8, fontSize: "0.8rem" }}>
          {buzzerMode === "free"
            ? "Modo buzzer libre: cualquier integrante conectado puede picar"
            : "Rotación del equipo (LED verde = conectado · gris = desconectado)"}
        </p>
        <div className="row" style={{ gap: 6 }}>
          {myMembers.map((m) => {
            const isTurn = buzzerMode === "rotation" && m.id === activeMember?.id;
            const online = onlineMemberIds.has(m.id);
            const paused = m.is_active === false;
            return (
              <span
                key={m.id}
                className={`member-pill${isTurn ? " turn" : ""}${paused ? " paused" : ""}`}
              >
                <span className={`led-dot ${online ? "online" : "offline"}`} />
                <span>
                  {m.name}
                  {m.id === session.memberId ? " (tú)" : ""}
                  {paused ? " (pausa)" : ""}
                </span>
              </span>
            );
          })}
        </div>
      </div>

      <div style={{ width: "100%" }}>
        <p className="muted" style={{ marginBottom: 6, fontSize: "0.78rem", textAlign: "center", textTransform: "uppercase", letterSpacing: "0.05em" }}>
          Marcador de la ronda
        </p>
        <Scoreboard teams={activeTeams} highlightId={session.teamId} />
      </div>
    </main>
  );
}
