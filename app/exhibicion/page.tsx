"use client";

import { useEffect, useRef, useState } from "react";
import { Board, FinalRanking, Scoreboard } from "@/lib/components";
import { CATEGORIES, FINAL_QUESTION, getQuestion, type Letter } from "@/lib/questions";
import { getActiveTeams } from "@/lib/types";
import { getMasterVolume, music, setMasterVolume, sounds, unlockAudio, useGame } from "@/lib/useGame";

const LETTERS: Letter[] = ["a", "b", "c", "d"];

const RULES = [
  { icon: "👥", text: "8 equipos en 3 rondas: Ronda 1 (equipos 1–4) y Ronda 2 (equipos 5–8); avanzan los 2 mejores de cada grupo." },
  { icon: "🏆", text: "Ronda 3 (Gran Final): los 4 finalistas inician en 0 puntos, con valores dobles y Apuesta Final." },
  { icon: "🔔", text: "Cuando se habilite el buzzer, el primer equipo en picar gana la palabra (por turnos con relevo o en modo libre)." },
  { icon: "✅", text: "Acierto: suman puntos. Fallo: los pierden y otro equipo puede intentar el robo." },
  { icon: "⭐", text: "Hay 2 casillas Doble o nada ocultas por tablero: solo ese equipo responde y apuesta antes de ver la pregunta." },
];

const PARTICLES = [
  { e: "🔍", l: 6, s: 2.1, d: 13, delay: 0 },
  { e: "⚡", l: 15, s: 1.4, d: 9, delay: 2.5 },
  { e: "📈", l: 24, s: 1.7, d: 11, delay: 5 },
  { e: "🎯", l: 33, s: 1.4, d: 8, delay: 1.2 },
  { e: "🧲", l: 44, s: 1.6, d: 12, delay: 6.4 },
  { e: "⭐", l: 52, s: 1.3, d: 9.5, delay: 3.1 },
  { e: "💡", l: 61, s: 1.9, d: 14, delay: 0.8 },
  { e: "✉️", l: 70, s: 1.4, d: 8.5, delay: 4.6 },
  { e: "🔍", l: 79, s: 1.6, d: 10.5, delay: 2 },
  { e: "📈", l: 87, s: 1.5, d: 12.5, delay: 7.2 },
  { e: "🎯", l: 94, s: 1.3, d: 9, delay: 5.6 },
];

function VolumeControl() {
  const [vol, setVol] = useState(100);

  useEffect(() => {
    setVol(Math.round(getMasterVolume() * 100));
  }, []);

  return (
    <div className="volume-control">
      <span className="volume-icon">{vol === 0 ? "🔇" : vol < 50 ? "🔉" : "🔊"}</span>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={vol}
        aria-label="Volumen"
        onChange={(e) => {
          const v = Number(e.target.value);
          setVol(v);
          setMasterVolume(v / 100);
        }}
      />
      <span className="volume-pct">{vol}%</span>
    </div>
  );
}

function LobbySplash() {
  return (
    <div className="lobby">
      <div className="lobby-bg" aria-hidden />
      <div className="lobby-particles" aria-hidden>
        {PARTICLES.map((p, i) => (
          <span
            key={i}
            style={{
              left: `${p.l}%`,
              fontSize: `${p.s}rem`,
              animationDuration: `${p.d}s`,
              animationDelay: `${p.delay}s`,
            }}
          >
            {p.e}
          </span>
        ))}
      </div>

      <div className="lobby-content">
        <h1 className="seopardy-logo-text impact">SEOpardy</h1>
        <p className="lobby-tagline">
          <strong>Posiciona tu respuesta</strong> antes que los demás. 🔍
        </p>
        <p className="muted" style={{ fontSize: "clamp(0.9rem,1.8vw,1.15rem)" }}>
          Inbound Marketing y SEO · Maestría en Marketing Digital
        </p>

        <svg className="lobby-wave" viewBox="0 0 600 60" aria-hidden>
          <path
            d="M0,30 L60,30 L75,10 L90,50 L105,20 L115,40 L125,30 L220,30 L235,8 L250,52 L262,18 L272,42 L282,30 L380,30 L395,12 L410,48 L424,22 L434,38 L444,30 L540,30 L555,15 L570,45 L582,25 L592,35 L600,30"
            fill="none"
            stroke="var(--jeo-gold)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        <div className="lobby-rules">
          {RULES.map((r, i) => (
            <div className="lobby-rule" key={i} style={{ animationDelay: `${0.4 + i * 0.25}s` }}>
              <span className="lobby-rule-icon">{r.icon}</span>
              <span className="lobby-rule-num impact">{i + 1}</span>
              <p>{r.text}</p>
            </div>
          ))}
        </div>

        <p className="lobby-hint">📱 Únanse con su equipo desde el celular (/equipo) · escuchen las reglas del moderador</p>
      </div>
    </div>
  );
}

export default function ExhibicionPage() {
  const { state, teams } = useGame();
  const [needsGesture, setNeedsGesture] = useState(false);
  const [gestureTick, setGestureTick] = useState(0);
  const prevPhase = useRef<string | null>(null);

  useEffect(() => {
    unlockAudio();
  }, []);

  useEffect(() => {
    const unlock = () => {
      unlockAudio();
      setNeedsGesture(false);
      setGestureTick((t) => t + 1);
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  useEffect(() => {
    if (!state) return;
    const p = prevPhase.current;
    prevPhase.current = state.phase;

    const report = (ok: boolean) => setNeedsGesture(!ok);

    if (state.phase === "lobby") music.start("lobby").then(report);
    else music.stop("lobby");

    if (state.phase === "board") music.startBoard().then(report);
    else music.stopBoard();

    if (state.phase === "game_over") music.start("victory").then(report);
    else music.stop("victory");

    const robo = state.phase === "buzzer_open" && p === "answering" && state.last_result === "incorrect";
    if (state.phase === "buzzer_open") {
      if (robo) {
        sounds.playThen("wrong", () => music.start("thinking").then(report));
      } else if (p !== "buzzer_open") {
        music.start("thinking").then(report);
      }
    } else if (state.phase === "final_answering") {
      if (p !== "final_answering") music.start("thinking").then(report);
    } else {
      music.stop("thinking");
    }

    if (state.phase === p) return;
    if (state.phase === "question") sounds.play("showingQuestion");
    if (state.phase === "answering") sounds.play("buzzerPress");
    if (state.phase === "dd_wager" || state.phase === "final_wager") sounds.play("dailyDouble");
    if (state.phase === "revealed") {
      if (state.last_result === "correct") sounds.playThen("correct", () => sounds.play("winningPoints"));
      else if (state.last_result === "incorrect") sounds.play("wrong");
    }
    if (state.phase === "final_revealed") sounds.play("winningPoints");
  }, [state, gestureTick]);

  if (!state) {
    return (
      <main className="container center-col" style={{ minHeight: "100vh", justifyContent: "center" }}>
        <p>Conectando…</p>
      </main>
    );
  }

  const audioNotice = needsGesture && (
    <div className="audio-unlock">🔊 Haz un clic en cualquier parte para activar el sonido</div>
  );

  if (state.phase === "lobby") {
    return (
      <main style={{ minHeight: "100vh" }}>
        {audioNotice}
        <LobbySplash />
        <VolumeControl />
      </main>
    );
  }

  const activeTeams = getActiveTeams(teams, state.round);
  const roundLabel =
    state.round === 1
      ? "Ronda 1 · Equipos 1–4"
      : state.round === 2
      ? "Ronda 2 · Equipos 5–8"
      : "Ronda 3 · Gran Final";

  const q = state.current_question_id ? getQuestion(state.current_question_id) : null;
  const buzzedTeam = teams.find((t) => t.id === state.buzzed_team_id);
  const ddTeam = teams.find((t) => t.id === state.dd_team_id);
  const showQuestion =
    q && ["question", "buzzer_open", "answering", "dd_answering", "revealed"].includes(state.phase);

  const finalists = teams.filter((t) => t.is_finalist);
  const readyWagers = state.final_ready?.wagers ?? [];
  const readyAnswers = state.final_ready?.answers ?? [];

  return (
    <main className="container center-col" style={{ minHeight: "100vh", paddingTop: 12 }}>
      {audioNotice}

      {state.phase === "game_over" ? (
        <div style={{ marginTop: "4vh", width: "100%" }}>
          <FinalRanking teams={teams} />
        </div>
      ) : state.phase === "final_wager" ? (
        <div className="center-col" style={{ width: "100%", maxWidth: 900, marginTop: "6vh" }}>
          <div className="dd-splash">🏆 Apuesta Final 🏆</div>
          <p style={{ fontSize: "1.25rem", fontWeight: 700, textAlign: "center" }}>
            Cada equipo finalista ingresa en secreto su apuesta desde su celular (máximo su puntaje actual).
          </p>
          <div className="final-grid">
            {finalists.map((t) => {
              const ready = readyWagers.includes(t.id);
              return (
                <div key={t.id} className={`final-card${ready ? " ready" : ""}`}>
                  <div style={{ fontWeight: 800, fontSize: "1.15rem", textTransform: "uppercase" }}>{t.name}</div>
                  <div className="title-gold" style={{ fontSize: "1.5rem", margin: "4px 0" }}>{t.score} pts</div>
                  <div style={{ fontWeight: 700, color: ready ? "#7cf29b" : "rgba(255,255,255,0.7)" }}>
                    {ready ? "✓ Apuesta lista" : "⏳ Decidiendo apuesta…"}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : state.phase === "final_answering" ? (
        <div style={{ width: "100%", maxWidth: 1100 }}>
          <p className="title-gold" style={{ fontSize: "1.1rem", marginBottom: 8 }}>
            🏆 Apuesta Final · {FINAL_QUESTION.tema}
          </p>
          <div className="question-card">
            <p className="question-text">{FINAL_QUESTION.text}</p>
            {LETTERS.map((l) => (
              <div key={l} className="option">
                <span className="letter">{l})</span>
                <span>{FINAL_QUESTION.options[l]}</span>
              </div>
            ))}
          </div>
          <div className="final-grid">
            {finalists.map((t) => {
              const ready = readyAnswers.includes(t.id);
              return (
                <div key={t.id} className={`final-card${ready ? " ready" : ""}`}>
                  <div style={{ fontWeight: 800, textTransform: "uppercase" }}>{t.name}</div>
                  <div style={{ fontWeight: 700, marginTop: 4, color: ready ? "#7cf29b" : "rgba(255,255,255,0.7)" }}>
                    {ready ? "✓ Respuesta enviada" : "⏳ Respondiendo (60s)…"}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : state.phase === "final_revealed" ? (
        <div style={{ width: "100%", maxWidth: 1100 }}>
          <p className="title-gold" style={{ fontSize: "1.1rem", marginBottom: 8 }}>
            🏆 Resultados de Apuesta Final
          </p>
          <div className="question-card">
            <p className="question-text">{FINAL_QUESTION.text}</p>
            {LETTERS.map((l) => (
              <div
                key={l}
                className={`option${state.revealed_answer === l ? " correct-reveal" : ""}`}
              >
                <span className="letter">{l})</span>
                <span>{FINAL_QUESTION.options[l]}</span>
              </div>
            ))}
            {state.revealed_explanation && (
              <div className="explanation-box">
                <strong>Explicación:</strong> {state.revealed_explanation}
              </div>
            )}
          </div>
          <div className="final-grid">
            {(state.final_results ?? []).map((r) => (
              <div key={r.teamId} className={`final-card ${r.correct ? "correct" : "wrong"}`}>
                <div style={{ fontWeight: 800, fontSize: "1.1rem", textTransform: "uppercase" }}>{r.teamName}</div>
                <div style={{ margin: "6px 0", fontSize: "0.95rem" }}>
                  Apuesta: <strong>{r.wager}</strong> · Eligió:{" "}
                  <strong style={{ textTransform: "uppercase" }}>{r.answer ?? "—"}</strong>
                </div>
                <div style={{ fontWeight: 800, fontSize: "1.2rem", color: r.correct ? "#7cf29b" : "#ff9b9b" }}>
                  {r.correct ? `✅ +${r.delta}` : `❌ ${r.delta}`} → {r.newScore} pts
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : state.phase === "dd_wager" ? (
        <div className="center-col" style={{ marginTop: "18vh" }}>
          <div className="dd-splash">⭐ ¡Doble o nada! ⭐</div>
          <p style={{ fontSize: "1.4rem", fontWeight: 700, textAlign: "center" }}>
            Equipo {ddTeam?.name ?? "…"} — anuncien su apuesta al moderador
          </p>
          <p className="muted" style={{ fontSize: "1rem" }}>
            Mínimo {state.round === 3 ? 200 : 100} · Máximo {Math.max(ddTeam?.score ?? 0, state.round === 3 ? 1000 : 500)}
          </p>
        </div>
      ) : showQuestion && q ? (
        <div style={{ width: "100%", maxWidth: 1100 }}>
          <p className="title-gold" style={{ fontSize: "1.1rem", marginBottom: 8 }}>
            {q.kind === "tiebreaker" ? "⚖️ Pregunta de Desempate" : CATEGORIES[q.cat - 1]} ·{" "}
            {q.kind === "tiebreaker"
              ? `Ronda ${q.round}`
              : state.phase === "dd_answering"
              ? `⭐ Doble o nada · Apuesta: ${state.dd_wager}`
              : `${q.value} pts`}
          </p>
          <div className="question-card">
            <p className="question-text">{q.text}</p>
            {LETTERS.map((l) => (
              <div
                key={l}
                className={`option${
                  state.phase === "revealed" && state.revealed_answer === l
                    ? " correct-reveal"
                    : ""
                }`}
              >
                <span className="letter">{l})</span>
                <span>{q.options[l]}</span>
              </div>
            ))}
            {state.phase === "revealed" && state.revealed_explanation && (
              <div className="explanation-box">
                <strong>Explicación:</strong> {state.revealed_explanation}
              </div>
            )}
          </div>
          <div style={{ marginTop: 12 }}>
            {state.phase === "question" && (
              <div className="status-banner closed">🔒 Buzzer cerrado — escuchen la pregunta</div>
            )}
            {state.phase === "buzzer_open" && (
              <div className="status-banner open">🟢 ¡BUZZER ABIERTO! ¡Piquen ahora!</div>
            )}
            {state.phase === "answering" && (
              <div className="status-banner answering">
                🎤 {buzzedTeam?.name ?? "Equipo"} tiene la palabra
                {state.buzzed_member_name ? ` — responde ${state.buzzed_member_name}` : ""}
              </div>
            )}
            {state.phase === "dd_answering" && (
              <div className="status-banner dd">
                ⭐ Doble o nada — responde el equipo {ddTeam?.name ?? ""} (apuesta: {state.dd_wager})
              </div>
            )}
            {state.phase === "revealed" && (
              <div
                className={`status-banner ${
                  state.last_result === "correct" ? "open" : "closed"
                }`}
              >
                {state.last_result === "correct"
                  ? "✅ ¡Correcto!"
                  : state.last_result === "incorrect"
                  ? "❌ Incorrecto — esta era la respuesta"
                  : "La respuesta correcta era…"}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div style={{ width: "100%" }}>
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
            <h1 className="title-gold" style={{ fontSize: "clamp(1.2rem,3vw,2rem)" }}>
              SEOpardy · Inbound Marketing y SEO
            </h1>
            <span className="title-gold" style={{ fontSize: "1.15rem" }}>
              {roundLabel}
            </span>
          </div>
          <Board state={state} />
        </div>
      )}

      {state.phase !== "game_over" && (
        <div style={{ marginTop: "auto", paddingTop: 16, width: "100%" }}>
          <p className="muted" style={{ fontSize: "0.8rem", textAlign: "center", marginBottom: 6 }}>
            {roundLabel}
          </p>
          <Scoreboard teams={activeTeams} highlightId={state.buzzed_team_id ?? state.dd_team_id} />
        </div>
      )}
    </main>
  );
}
