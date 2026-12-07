"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Scoreboard } from "@/lib/components";
import { FINAL_QUESTION, getQuestion, type Letter } from "@/lib/questions";
import { getActiveTeams, isTeamActiveInRound } from "@/lib/types";
import { sounds, unlockAudio, useGame } from "@/lib/useGame";

type Session = { teamId: string; teamName: string; memberId: string; memberName: string };
const LETTERS: Letter[] = ["a", "b", "c", "d"];

function TeamLogoBar() {
  return (
    <div className="team-logo-bar">
      <span className="seopardy-logo-text impact">SEOpardy</span>
    </div>
  );
}

export default function EquipoPage() {
  const { state, teams, members, refetch } = useGame();
  const [session, setSession] = useState<Session | null>(null);
  const [teamName, setTeamName] = useState("");
  const [memberName, setMemberName] = useState("");
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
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

  useEffect(() => {
    if (session && teams.length > 0 && !teams.some((t) => t.id === session.teamId)) {
      localStorage.removeItem("jeo-session");
      setSession(null);
    }
  }, [session, teams]);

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
  const activeIdx = state && myMembers.length > 0 ? state.question_counter % myMembers.length : 0;
  const activeMember = myMembers[activeIdx];
  const isMyTurn = activeMember?.id === session?.memberId;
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

  useEffect(() => {
    if (buzzerEnabled) sounds.beep();
    if (state?.phase !== "buzzer_open") setFeedback("");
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

  async function buzz() {
    if (!session) return;
    if (buzzInFlight.current) return;
    buzzInFlight.current = true;
    unlockAudio();
    setFeedback("");
    try {
      const res = await fetch("/api/buzz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teamId: session.teamId, memberId: session.memberId }),
      });
      const data = await res.json();
      if (data.ok) {
        setFeedback("🎉 ¡Ganaron la palabra!");
        sounds.play("buzzerPress");
      } else if (data.reason === "too_late") {
        setFeedback("⚡ Otro equipo picó primero");
      } else if (data.reason === "closed") {
        setFeedback("⏳ El buzzer aún no está abierto — ¡atentos a la señal!");
      } else if (data.reason === "not_your_turn") {
        setFeedback(`⏳ Le toca picar a ${data.activeName}`);
      } else if (data.reason === "locked") {
        setFeedback("🚫 Su equipo ya falló esta pregunta");
      } else if (data.reason === "not_in_round") {
        setFeedback("⏳ Tu equipo no juega en esta ronda");
      }
    } catch {
      setFeedback("Error de conexión — intenten de nuevo");
    } finally {
      buzzInFlight.current = false;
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
        setFinalMsg(`✅ Apuesta secreta registrada: ${data.wager} pts`);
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
        setFinalMsg(`✅ Respuesta "${letter.toUpperCase()}" enviada en secreto`);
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
      <main className="container center-col" style={{ minHeight: "100vh", justifyContent: "center", maxWidth: 420 }}>
        <TeamLogoBar />
        <h1 className="title-gold" style={{ fontSize: "2rem" }}>Únete al juego</h1>
        <p className="muted" style={{ textAlign: "center" }}>
          Si tu equipo ya existe, escribe exactamente el mismo nombre para unirte a él.
        </p>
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
        {error && <p style={{ color: "#ff8080", fontWeight: 700 }}>{error}</p>}
        <button
          className="btn gold"
          style={{ width: "100%", padding: 14, fontSize: "1.2rem" }}
          disabled={joining || !teamName.trim() || !memberName.trim()}
          onClick={join}
        >
          {joining ? "Uniéndose…" : "Entrar"}
        </button>
      </main>
    );
  }

  // ── Juego ───────────────────────────────────────────────────────────
  const q = state?.current_question_id ? getQuestion(state.current_question_id) : null;
  const buzzedTeam = teams.find((t) => t.id === state?.buzzed_team_id);
  const ddTeam = teams.find((t) => t.id === state?.dd_team_id);
  const weBuzzed = state?.buzzed_team_id === session.teamId;
  const activeTeams = state ? getActiveTeams(teams, state.round) : teams;

  let statusText = "Esperando al moderador…";
  let statusClass = "closed";
  if (state) {
    if (state.phase === "lobby") {
      statusText = "🔍 SEOpardy está por comenzar — escuchen las reglas del moderador";
    } else if (state.phase === "game_over") {
      statusText = "🏁 ¡Fin del juego! Miren el ranking en pantalla";
    } else if (myTeam && !isActiveInRound && state.phase !== "final_revealed") {
      if (state.round === 1) {
        statusText = "⏳ Ronda 1 en curso (Grupo 1) — tu equipo juega en la Ronda 2";
      } else if (state.round === 2 && myTeam.is_finalist) {
        statusText = "🏆 ¡Clasificaron a la Gran Final (Ronda 3)! Esperen a que termine la Ronda 2";
      } else if (state.round === 2) {
        statusText = "⏳ Ronda 2 en curso (Grupo 2) — gracias por participar en la Ronda 1";
      } else {
        statusText = "🏆 Gran Final (Ronda 3) en curso — disfruten el cierre";
      }
    } else {
      switch (state.phase) {
        case "board":
          statusText = `Ronda ${state.round} — elijan casilla (díganla al moderador)`;
          break;
        case "question":
          statusText = q
            ? q.kind === "tiebreaker"
              ? "⚖️ Pregunta de desempate — buzzer aún cerrado"
              : `Pregunta de ${q.value} pts — buzzer aún cerrado`
            : "Pregunta en curso";
          break;
        case "buzzer_open":
          if (isLocked) {
            statusText = "🚫 Su equipo ya falló esta pregunta";
          } else if (isMyTurn) {
            statusText = "🔴 ¡TU TURNO! ¡PICA YA!";
            statusClass = "open";
          } else {
            statusText = `⏳ Le toca picar a: ${activeMember?.name ?? "…"}`;
          }
          break;
        case "answering":
          statusText = weBuzzed
            ? `🎤 ¡${state.buzzed_member_name} tiene la palabra! Responde en voz alta`
            : `🎤 Responde el equipo ${buzzedTeam?.name ?? "…"}`;
          statusClass = weBuzzed ? "answering" : "closed";
          break;
        case "dd_wager":
        case "dd_answering":
          statusText =
            state.dd_team_id === session.teamId
              ? "⭐ ¡DOBLE O NADA para su equipo! Anuncien apuesta y respondan"
              : `⭐ Doble o nada del equipo ${ddTeam?.name ?? "…"}`;
          statusClass = state.dd_team_id === session.teamId ? "dd" : "closed";
          break;
        case "revealed":
          statusText =
            state.last_result === "correct"
              ? "✅ ¡Respuesta correcta!"
              : state.last_result === "incorrect"
              ? "❌ Incorrecta — miren la explicación en pantalla"
              : "Respuesta revelada en pantalla";
          break;
        case "final_wager":
          statusText = "🏆 ¡Apuesta Final! Ingresen cuánto apuestan en secreto";
          statusClass = "answering";
          break;
        case "final_answering":
          statusText = "🏆 ¡Apuesta Final! Elijan su respuesta (60 segundos)";
          statusClass = "open";
          break;
        case "final_revealed":
          statusText = "🏆 Resultados de la Apuesta Final en pantalla";
          break;
      }
    }
  }

  const maxFinalWager = Math.max(0, myTeam?.score ?? 0);
  const myFinalResult = state?.final_results?.find((r) => r.teamId === session.teamId);

  return (
    <main className="container center-col" style={{ minHeight: "100vh", maxWidth: 500 }}>
      <TeamLogoBar />
      <div className="row" style={{ width: "100%", justifyContent: "space-between" }}>
        <div>
          <strong style={{ textTransform: "uppercase" }}>{myTeam?.name ?? session.teamName}</strong>
          <span className="muted"> · {session.memberName}</span>
          {myTeam && (
            <div className="row" style={{ marginTop: 4, gap: 6 }}>
              <span className="badge">Grupo {myTeam.group_num}</span>
              {myTeam.is_finalist && <span className="badge gold">🏆 Finalista</span>}
            </div>
          )}
        </div>
        <button className="btn ghost" style={{ padding: "4px 10px", fontSize: "0.8rem" }} onClick={leave}>
          Salir
        </button>
      </div>

      <div className={`status-banner ${statusClass}`} style={{ width: "100%" }}>
        {statusText}
      </div>

      {/* Apuesta final: fase de apuesta */}
      {state?.phase === "final_wager" && myTeam?.is_finalist ? (
        <div className="panel center-col" style={{ width: "100%", border: "2px solid var(--jeo-gold)" }}>
          <p style={{ fontWeight: 700, textAlign: "center" }}>
            Tu puntaje actual: <span className="title-gold">{myTeam.score} pts</span>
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
          {finalMsg && <p style={{ fontWeight: 700, color: "#7cf29b", textAlign: "center" }}>{finalMsg}</p>}
        </div>
      ) : state?.phase === "final_answering" && myTeam?.is_finalist ? (
        <div className="panel" style={{ width: "100%", border: "2px solid var(--jeo-gold)" }}>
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
              <span className="letter">{l})</span>
              <span>{FINAL_QUESTION.options[l]}</span>
            </button>
          ))}
          {finalMsg && <p style={{ fontWeight: 700, color: "#7cf29b", textAlign: "center" }}>{finalMsg}</p>}
        </div>
      ) : state?.phase === "final_revealed" && myFinalResult ? (
        <div className="panel center-col" style={{ width: "100%", border: "2px solid var(--jeo-gold)" }}>
          <p style={{ fontWeight: 800, fontSize: "1.2rem" }}>
            {myFinalResult.correct ? "✅ ¡Acertaron la Apuesta Final!" : "❌ No acertaron la Apuesta Final"}
          </p>
          <p>
            Apostaron <strong>{myFinalResult.wager}</strong> · Puntaje final:{" "}
            <strong className="title-gold">{myFinalResult.newScore} pts</strong>
          </p>
        </div>
      ) : (
        <div className="center-col" style={{ flex: 1, justifyContent: "center", padding: "20px 0" }}>
          <button className="buzzer" disabled={!buzzerPressable} onPointerDown={buzz}>
            ¡Picar!
          </button>
          {feedback && (
            <p style={{ fontWeight: 700, fontSize: "1.1rem", textAlign: "center" }}>{feedback}</p>
          )}
        </div>
      )}

      <div className="panel" style={{ width: "100%" }}>
        <p className="muted" style={{ marginBottom: 6, fontSize: "0.85rem" }}>
          Rotación del buzzer en tu equipo:
        </p>
        <div className="row">
          {myMembers.map((m, i) => (
            <span
              key={m.id}
              style={{
                padding: "4px 10px",
                borderRadius: 999,
                background: i === activeIdx ? "var(--jeo-gold)" : "rgba(255,255,255,0.12)",
                color: i === activeIdx ? "var(--jeo-navy)" : "#fff",
                fontWeight: i === activeIdx ? 800 : 400,
                fontSize: "0.9rem",
              }}
            >
              {m.name}
              {m.id === session.memberId ? " (tú)" : ""}
            </span>
          ))}
        </div>
      </div>

      <div style={{ width: "100%", paddingBottom: 16 }}>
        <p className="muted" style={{ marginBottom: 6, fontSize: "0.85rem", textAlign: "center" }}>
          Marcador de la ronda
        </p>
        <Scoreboard teams={activeTeams} highlightId={session.teamId} />
      </div>
    </main>
  );
}
