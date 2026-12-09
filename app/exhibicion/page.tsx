"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Board, FinalRanking, Scoreboard } from "@/lib/components";
import {
  BrandLogo,
  IconBell,
  IconCheck,
  IconClock,
  IconLock,
  IconMic,
  IconScale,
  IconStar,
  IconTrophy,
  IconUsers,
  IconVolume,
  IconVolumeMute,
  IconX,
} from "@/lib/icons";
import { CATEGORIES, FINAL_QUESTION, getQuestion, type Letter } from "@/lib/questions";
import { getActiveTeams } from "@/lib/types";
import { getMasterVolume, music, setMasterVolume, sounds, unlockAudio, useGame } from "@/lib/useGame";

const LETTERS: Letter[] = ["a", "b", "c", "d"];

const RULES = [
  {
    Icon: IconUsers,
    text: "8 equipos en 3 rondas: Ronda 1 (equipos 1–4) y Ronda 2 (equipos 5–8); avanzan los 2 mejores de cada grupo.",
  },
  {
    Icon: IconTrophy,
    text: "Ronda 3 (Gran Final): los 4 finalistas inician en 0 puntos, con valores dobles y Apuesta Final.",
  },
  {
    Icon: IconBell,
    text: "Cuando se habilite el buzzer, el primer equipo en picar gana la palabra (por turnos con relevo o en modo libre).",
  },
  {
    Icon: IconCheck,
    text: "Acierto: suman puntos. Fallo: los pierden y otro equipo puede intentar el rebote por la mitad de los puntos.",
  },
  {
    Icon: IconStar,
    text: "Hay 2 casillas Doble o nada ocultas por tablero: solo ese equipo responde y apuesta antes de ver la pregunta.",
  },
];

function VolumeControl() {
  const [vol, setVol] = useState(100);

  useEffect(() => {
    setVol(Math.round(getMasterVolume() * 100));
  }, []);

  return (
    <div className="volume-control" title="Control de volumen">
      {vol === 0 ? <IconVolumeMute size={18} /> : <IconVolume size={18} />}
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
      <div className="lobby-grid" aria-hidden />

      <div className="lobby-content">
        <BrandLogo size="lg" />
        <p className="lobby-tagline">
          <strong>Posiciona tu respuesta</strong> antes que los demás.
        </p>
        <p className="muted" style={{ fontSize: "clamp(0.9rem,1.6vw,1.1rem)" }}>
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
          {RULES.map(({ Icon, text }, i) => (
            <div className="lobby-rule" key={i} style={{ animationDelay: `${0.35 + i * 0.2}s` }}>
              <span className="lobby-rule-icon">
                <Icon size={18} />
              </span>
              <span className="lobby-rule-num">{String(i + 1).padStart(2, "0")}</span>
              <p>{text}</p>
            </div>
          ))}
        </div>

        <p className="lobby-hint">
          Únanse con su equipo desde el celular en <strong>/equipo</strong> · escuchen las reglas del moderador
        </p>
      </div>
    </div>
  );
}

type FlipCover = {
  rect: { left: number; top: number; width: number; height: number };
  cat: string;
  val: string;
  dx: number;
  dy: number;
  sx: number;
  sy: number;
  mode: "open" | "close";
};

export default function ExhibicionPage() {
  const { state, teams } = useGame();
  const [needsGesture, setNeedsGesture] = useState(false);
  const [gestureTick, setGestureTick] = useState(0);
  const [finalSeconds, setFinalSeconds] = useState(60);
  const [roundStinger, setRoundStinger] = useState<2 | 3 | null>(null);
  const [flipCover, setFlipCover] = useState<FlipCover | null>(null);
  const [closingQid, setClosingQid] = useState<string | null>(null);

  const prevPhase = useRef<string | null>(null);
  const prevAnimPhase = useRef<string | null>(null);
  const prevAnimQid = useRef<string | null>(null);
  const prevRoundRef = useRef<number | null>(null);

  const cellRectsRef = useRef<Record<string, DOMRect>>({});
  const questionStageRef = useRef<HTMLDivElement | null>(null);
  const ddStageRef = useRef<HTMLDivElement | null>(null);
  const lastStageRectRef = useRef<DOMRect | null>(null);
  const flipCoverRef = useRef<HTMLDivElement | null>(null);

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

  // Temporizador visual en vivo de 60s para Apuesta Final.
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

  // Limpieza garantizada del stinger y del flipCover independiente de actualizaciones de state.
  useEffect(() => {
    if (!roundStinger) return;
    const t = setTimeout(() => setRoundStinger(null), 2600);
    return () => clearTimeout(t);
  }, [roundStinger]);

  useEffect(() => {
    if (!flipCover) return;
    const ms = flipCover.mode === "open" ? 560 : 520;
    const t = setTimeout(() => {
      setFlipCover(null);
      setClosingQid(null);
    }, ms);
    return () => clearTimeout(t);
  }, [flipCover]);

  // Cortinilla breve cuando cambia la ronda (1 -> 2 o 2 -> 3).
  useEffect(() => {
    if (!state) return;
    if (prevRoundRef.current === null) {
      prevRoundRef.current = state.round;
      return;
    }
    if (prevRoundRef.current !== state.round) {
      prevRoundRef.current = state.round;
      if (state.round === 2 || state.round === 3) {
        setRoundStinger(state.round);
      }
    }
  }, [state]);

  // Audio y música sincronizados con cada fase.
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

  // Guarda posiciones de las casillas del tablero y la tarjeta activa, y dispara Flip-Box 3D al abrir/cerrar.
  useLayoutEffect(() => {
    if (!state) return;

    const snapshotBoard = () => {
      const map: Record<string, DOMRect> = {};
      document.querySelectorAll<HTMLElement>("[data-qid]").forEach((el) => {
        const id = el.dataset.qid;
        if (id) map[id] = el.getBoundingClientRect();
      });
      if (Object.keys(map).length > 0) cellRectsRef.current = map;
    };

    if (state.phase === "board") {
      snapshotBoard();
    }

    const activeEl =
      state.phase === "dd_wager" ? ddStageRef.current : questionStageRef.current;
    if (activeEl) {
      lastStageRectRef.current = activeEl.getBoundingClientRect();
    }

    const fromPhase = prevAnimPhase.current;
    const fromQid = prevAnimQid.current;
    const toPhase = state.phase;
    const toQid = state.current_question_id;

    prevAnimPhase.current = toPhase;
    prevAnimQid.current = toQid;

    if (!fromPhase || fromPhase === toPhase) return;

    // 1) Abrir casilla: board -> question / dd_wager
    if (fromPhase === "board" && (toPhase === "question" || toPhase === "dd_wager") && toQid) {
      const origin = cellRectsRef.current[toQid];
      const targetEl = toPhase === "dd_wager" ? ddStageRef.current : questionStageRef.current;
      const qObj = getQuestion(toQid);
      if (targetEl && origin && qObj) {
        const target = targetEl.getBoundingClientRect();
        const dx = origin.left + origin.width / 2 - (target.left + target.width / 2);
        const dy = origin.top + origin.height / 2 - (target.top + target.height / 2);
        const sx = Math.max(0.08, origin.width / Math.max(1, target.width));
        const sy = Math.max(0.08, origin.height / Math.max(1, target.height));

        targetEl.animate(
          [
            {
              transform: `perspective(1200px) translate(${dx}px, ${dy}px) scale(${sx}, ${sy}) rotateY(-180deg)`,
              opacity: 0,
            },
            {
              transform: `perspective(1200px) translate(${dx * 0.45}px, ${dy * 0.45}px) scale(${(sx + 1) / 2}, ${(sy + 1) / 2}) rotateY(-90deg)`,
              opacity: 0.2,
              offset: 0.48,
            },
            {
              transform: "perspective(1200px) translate(0, 0) scale(1, 1) rotateY(0deg)",
              opacity: 1,
            },
          ],
          { duration: 540, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "both" }
        );

        setFlipCover({
          rect: { left: target.left, top: target.top, width: target.width, height: target.height },
          cat: qObj.kind === "tiebreaker" ? "Desempate" : CATEGORIES[qObj.cat - 1],
          val: toPhase === "dd_wager" ? "DOBLE O NADA" : `${qObj.value} PTS`,
          dx,
          dy,
          sx,
          sy,
          mode: "open",
        });
      } else if (targetEl) {
        targetEl.animate(
          [
            { transform: "scale(0.94)", opacity: 0 },
            { transform: "scale(1)", opacity: 1 },
          ],
          { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "both" }
        );
      }
    }

    // 2) Volver al tablero: revealed / question / dd -> board
    const questionPhases = ["question", "buzzer_open", "answering", "dd_wager", "dd_answering", "revealed"];
    if (questionPhases.includes(fromPhase) && toPhase === "board" && fromQid) {
      const destEl = document.querySelector<HTMLElement>(`[data-qid="${fromQid}"]`);
      const fromRect = lastStageRectRef.current;
      const qObj = getQuestion(fromQid);
      if (destEl && fromRect && qObj) {
        const dest = destEl.getBoundingClientRect();
        const dx = dest.left + dest.width / 2 - (fromRect.left + fromRect.width / 2);
        const dy = dest.top + dest.height / 2 - (fromRect.top + fromRect.height / 2);
        const sx = Math.max(0.08, dest.width / Math.max(1, fromRect.width));
        const sy = Math.max(0.08, dest.height / Math.max(1, fromRect.height));

        setClosingQid(fromQid);
        setFlipCover({
          rect: { left: fromRect.left, top: fromRect.top, width: fromRect.width, height: fromRect.height },
          cat: CATEGORIES[qObj.cat - 1],
          val: `${qObj.value} PTS`,
          dx,
          dy,
          sx,
          sy,
          mode: "close",
        });
      }
    }
  }, [state]);

  // Dispara el Keyframe Web Animation en la portada del Flip Cover cuando aparece.
  useLayoutEffect(() => {
    const el = flipCoverRef.current;
    if (!el || !flipCover) return;
    const { dx, dy, sx, sy, mode } = flipCover;
    if (mode === "open") {
      el.animate(
        [
          {
            transform: `perspective(1200px) translate(${dx}px, ${dy}px) scale(${sx}, ${sy}) rotateY(0deg)`,
            opacity: 1,
          },
          {
            transform: `perspective(1200px) translate(${dx * 0.45}px, ${dy * 0.45}px) scale(${(sx + 1) / 2}, ${(sy + 1) / 2}) rotateY(90deg)`,
            opacity: 0.9,
            offset: 0.48,
          },
          {
            transform: "perspective(1200px) translate(0, 0) scale(1, 1) rotateY(180deg)",
            opacity: 0,
            offset: 0.52,
          },
          {
            transform: "perspective(1200px) translate(0, 0) scale(1, 1) rotateY(180deg)",
            opacity: 0,
          },
        ],
        { duration: 540, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "both" }
      );
    } else {
      el.animate(
        [
          {
            transform: "perspective(1200px) translate(0, 0) scale(1, 1) rotateY(0deg)",
            opacity: 0.96,
          },
          {
            transform: `perspective(1200px) translate(${dx * 0.5}px, ${dy * 0.5}px) scale(${(sx + 1) / 2}, ${(sy + 1) / 2}) rotateY(90deg)`,
            opacity: 0.9,
            offset: 0.5,
          },
          {
            transform: `perspective(1200px) translate(${dx}px, ${dy}px) scale(${sx}, ${sy}) rotateY(180deg)`,
            opacity: 0,
          },
        ],
        { duration: 430, easing: "cubic-bezier(0.4, 0, 0.2, 1)", fill: "both" }
      );
    }
  }, [flipCover]);

  if (!state) {
    return (
      <main className="container center-col" style={{ minHeight: "100vh", justifyContent: "center" }}>
        <BrandLogo size="md" />
        <p className="muted">Conectando transmisión…</p>
      </main>
    );
  }

  const audioNotice = needsGesture && (
    <div className="audio-unlock" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
      <IconVolume size={16} />
      <span>Haz clic en cualquier parte para activar el audio</span>
    </div>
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
  const isSteal = state.locked_out.length >= 1 && q?.kind === "board";
  const showQuestion =
    q && ["question", "buzzer_open", "answering", "dd_answering", "revealed"].includes(state.phase);

  const finalists = teams.filter((t) => t.is_finalist);
  const readyWagers = state.final_ready?.wagers ?? [];
  const readyAnswers = state.final_ready?.answers ?? [];

  const questionCardClasses = [
    "question-card",
    "stagger-options",
    state.phase === "buzzer_open" ? "buzzer-live" : "",
    state.phase === "buzzer_open" && isSteal ? "rebound-shake" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <main className="exhibicion-shell">
      {audioNotice}
      <VolumeControl />

      {flipCover && (
        <div
          ref={flipCoverRef}
          className="flip-tile-cover"
          style={{
            left: flipCover.rect.left,
            top: flipCover.rect.top,
            width: flipCover.rect.width,
            height: flipCover.rect.height,
          }}
        >
          <span className="flip-cover-cat">{flipCover.cat}</span>
          <span className="flip-cover-val">{flipCover.val}</span>
        </div>
      )}

      {roundStinger && (
        <div className="round-stinger" aria-live="polite">
          <BrandLogo size="md" />
          <div className="round-stinger-title">
            {roundStinger === 2 ? "Ronda 2" : "Gran Final"}
          </div>
          <div className="round-stinger-bar" />
          <div className="round-stinger-sub">
            {roundStinger === 2
              ? "Turno del Grupo 2 · Equipos 5–8"
              : "Ronda 3 · Los 4 finalistas inician en 0 puntos"}
          </div>
        </div>
      )}

      {state.phase !== "game_over" && (
        <header className="broadcast-topbar">
          <div className="row" style={{ gap: 14 }}>
            <BrandLogo size="sm" />
            <span className="muted" style={{ fontSize: "0.9rem", fontWeight: 600 }}>
              Inbound Marketing y SEO
            </span>
          </div>
          <span className="broadcast-round-pill">
            {state.round === 3 && <IconTrophy size={15} />}
            <span>{roundLabel}</span>
          </span>
        </header>
      )}

      {state.phase === "game_over" ? (
        <div style={{ marginTop: "5vh", width: "100%" }}>
          <FinalRanking teams={teams} />
        </div>
      ) : state.phase === "final_wager" ? (
        <div className="center-col" style={{ width: "100%", maxWidth: 920, margin: "4vh auto 0" }}>
          <div className="dd-splash" style={{ display: "inline-flex", alignItems: "center", gap: 14 }}>
            <IconTrophy size={46} />
            <span>Apuesta Final</span>
          </div>
          <p style={{ fontSize: "1.2rem", fontWeight: 600, textAlign: "center", color: "#e2e8f0" }}>
            Cada equipo finalista ingresa en secreto su apuesta desde su celular (máximo su puntaje actual).
          </p>
          <div className="final-grid">
            {finalists.map((t) => {
              const ready = readyWagers.includes(t.id);
              return (
                <div key={t.id} className={`final-card${ready ? " ready" : ""}`}>
                  <div style={{ fontWeight: 800, fontSize: "1.1rem", textTransform: "uppercase" }}>{t.name}</div>
                  <div className="title-gold tabular" style={{ fontSize: "1.65rem", margin: "4px 0" }}>
                    {t.score} pts
                  </div>
                  <div
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      fontWeight: 700,
                      fontSize: "0.92rem",
                      color: ready ? "#86efac" : "var(--jeo-muted)",
                    }}
                  >
                    {ready ? <IconCheck size={16} /> : <IconClock size={16} />}
                    <span>{ready ? "Apuesta registrada" : "Decidiendo apuesta…"}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : state.phase === "final_answering" ? (
        <div style={{ width: "100%", maxWidth: 1120, margin: "0 auto" }}>
          <div className="lower-third">
            <span className="lower-third-cat">
              <IconTrophy size={18} />
              <span>Apuesta Final · {FINAL_QUESTION.tema}</span>
            </span>
            <span className="lower-third-val tabular">{finalSeconds}s</span>
          </div>
          <div className="countdown-track">
            <div
              className={`countdown-fill${finalSeconds <= 15 ? " urgent" : ""}`}
              style={{ width: `${(finalSeconds / 60) * 100}%` }}
            />
          </div>
          <div className="question-card stagger-options">
            <p className="question-text">{FINAL_QUESTION.text}</p>
            {LETTERS.map((l, idx) => (
              <div key={l} className="option" style={{ animationDelay: `${120 + idx * 50}ms` }}>
                <span className="letter">{l}</span>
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
                  <div
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      fontWeight: 700,
                      marginTop: 6,
                      color: ready ? "#86efac" : "var(--jeo-muted)",
                    }}
                  >
                    {ready ? <IconCheck size={16} /> : <IconClock size={16} />}
                    <span>{ready ? "Respuesta enviada" : "Respondiendo…"}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : state.phase === "final_revealed" ? (
        <div style={{ width: "100%", maxWidth: 1120, margin: "0 auto" }}>
          <div className="lower-third">
            <span className="lower-third-cat">
              <IconTrophy size={18} />
              <span>Resultados de Apuesta Final</span>
            </span>
            <span className="lower-third-val">Resolución</span>
          </div>
          <div className="question-card">
            <p className="question-text">{FINAL_QUESTION.text}</p>
            {LETTERS.map((l) => {
              const isCorrect = state.revealed_answer === l;
              return (
                <div
                  key={l}
                  className={`option${isCorrect ? " correct-reveal" : " dimmed"}`}
                >
                  <span className="letter">{l}</span>
                  <span>{FINAL_QUESTION.options[l]}</span>
                </div>
              );
            })}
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
                  Apuesta: <strong className="tabular">{r.wager}</strong> · Eligió:{" "}
                  <strong style={{ textTransform: "uppercase" }}>{r.answer ?? "—"}</strong>
                </div>
                <div
                  className="tabular"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    fontWeight: 800,
                    fontSize: "1.2rem",
                    color: r.correct ? "#86efac" : "#fca5a5",
                  }}
                >
                  {r.correct ? <IconCheck size={18} /> : <IconX size={18} />}
                  <span>
                    {r.correct ? `+${r.delta}` : r.delta} → {r.newScore} pts
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : state.phase === "dd_wager" ? (
        <div ref={ddStageRef} className="center-col" style={{ margin: "auto 0" }}>
          <div className="dd-splash" style={{ display: "inline-flex", alignItems: "center", gap: 14 }}>
            <IconStar size={44} fill="currentColor" />
            <span>Doble o nada</span>
          </div>
          <p style={{ fontSize: "1.45rem", fontWeight: 700, textAlign: "center" }}>
            Equipo <span style={{ color: "var(--jeo-gold)", textTransform: "uppercase" }}>{ddTeam?.name ?? "…"}</span> — anuncien su apuesta al moderador
          </p>
          <p className="muted tabular" style={{ fontSize: "1.05rem" }}>
            Mínimo {state.round === 3 ? 200 : 100} · Máximo {Math.max(ddTeam?.score ?? 0, state.round === 3 ? 1000 : 500)} pts
          </p>
        </div>
      ) : showQuestion && q ? (
        <div ref={questionStageRef} className="question-stage">
          <div className="lower-third">
            <span className="lower-third-cat">
              {q.kind === "tiebreaker" ? <IconScale size={18} /> : null}
              <span>{q.kind === "tiebreaker" ? "Pregunta de Desempate" : CATEGORIES[q.cat - 1]}</span>
            </span>
            <span className="lower-third-val">
              {q.kind === "tiebreaker"
                ? `Ronda ${q.round}`
                : state.phase === "dd_answering"
                ? `Doble o nada · ${state.dd_wager} pts`
                : isSteal && (state.phase === "buzzer_open" || state.phase === "answering")
                ? `Rebote · ${Math.round(q.value / 2)} pts`
                : `${q.value} pts`}
            </span>
          </div>
          <div key={q.id} className={questionCardClasses}>
            <p className="question-text">{q.text}</p>
            {LETTERS.map((l, idx) => {
              const isRevealed = state.phase === "revealed";
              const isCorrect = isRevealed && state.revealed_answer === l;
              const isDimmed = isRevealed && state.revealed_answer !== l;
              return (
                <div
                  key={l}
                  style={{ animationDelay: `${220 + idx * 55}ms` }}
                  className={`option${isCorrect ? " correct-reveal" : ""}${isDimmed ? " dimmed" : ""}`}
                >
                  <span className="letter">{l}</span>
                  <span>{q.options[l]}</span>
                </div>
              );
            })}
            {state.phase === "revealed" && state.revealed_explanation && (
              <div className="explanation-box">
                <strong>Explicación:</strong> {state.revealed_explanation}
              </div>
            )}
          </div>
          <div style={{ marginTop: 12 }}>
            {state.phase === "question" && (
              <div className="status-banner closed">
                <IconLock size={20} />
                <span>Buzzer cerrado — escuchen la pregunta</span>
              </div>
            )}
            {state.phase === "buzzer_open" && (
              <div className="status-banner open cue-in">
                <IconBell size={20} />
                <span>
                  {isSteal
                    ? `¡REBOTE ABIERTO por ${Math.round(q.value / 2)} pts! ¡Piquen ahora!`
                    : "¡BUZZER ABIERTO! ¡Piquen ahora!"}
                </span>
              </div>
            )}
            {state.phase === "answering" && (
              <div className="status-banner answering cue-in">
                <IconMic size={20} />
                <span>
                  {buzzedTeam?.name ?? "Equipo"}{" "}
                  {isSteal ? `va por el rebote (${Math.round(q.value / 2)} pts)` : "tiene la palabra"}
                  {state.buzzed_member_name ? ` — responde ${state.buzzed_member_name}` : ""}
                </span>
              </div>
            )}
            {state.phase === "dd_answering" && (
              <div className="status-banner dd cue-in">
                <IconStar size={20} fill="currentColor" />
                <span>Doble o nada — responde {ddTeam?.name ?? ""} (apuesta: {state.dd_wager} pts)</span>
              </div>
            )}
            {state.phase === "revealed" && (
              <div
                className={`status-banner cue-in ${
                  state.last_result === "correct" ? "open" : "closed"
                }`}
              >
                {state.last_result === "correct" ? <IconCheck size={20} /> : <IconX size={20} />}
                <span>
                  {state.last_result === "correct"
                    ? "Respuesta correcta"
                    : state.last_result === "incorrect"
                    ? "Incorrecto — esta era la respuesta"
                    : "La respuesta correcta era…"}
                </span>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div style={{ width: "100%", flex: 1, display: "flex", alignItems: "center" }}>
          <Board state={state} closingQid={closingQid} />
        </div>
      )}

      {state.phase !== "game_over" && (
        <footer style={{ marginTop: "auto", paddingTop: 6, width: "100%" }}>
          <Scoreboard teams={activeTeams} highlightId={state.buzzed_team_id ?? state.dd_team_id} />
        </footer>
      )}
    </main>
  );
}
