"use client";

import { IconStar, IconTrophy } from "./icons";
import { BOARD_CATS, BOARD_ROWS, CATEGORIES_SHORT, QUESTIONS, rowValue, type RoundNum } from "./questions";
import type { GameState, Team } from "./types";

export function Scoreboard({
  teams,
  highlightId,
}: {
  teams: Team[];
  highlightId?: string | null;
}) {
  if (teams.length === 0)
    return <p className="muted">Aún no hay equipos registrados en esta ronda…</p>;
  return (
    <div className="scoreboard">
      {teams.map((t) => (
        <div
          key={t.id}
          className={`score-card${t.id === highlightId ? " highlight" : ""}`}
        >
          <div className="team-name">{t.name}</div>
          <div className={`team-score${t.score < 0 ? " negative" : ""}`}>
            {t.score}
          </div>
        </div>
      ))}
    </div>
  );
}

export function Board({
  state,
  onCellClick,
  showDD,
  dailyDoubles,
}: {
  state: GameState;
  onCellClick?: (questionId: string) => void;
  showDD?: boolean;
  dailyDoubles?: string[];
}) {
  const round = state.round as RoundNum;
  const rows = Array.from({ length: BOARD_ROWS }, (_, i) => i + 1);
  const cats = Array.from({ length: BOARD_CATS }, (_, i) => i + 1);

  return (
    <div className="board">
      {CATEGORIES_SHORT.map((c, i) => (
        <div key={i} className="board-cat">
          {c}
        </div>
      ))}
      {rows.map((row) =>
        cats.map((cat) => {
          const q = QUESTIONS.find(
            (x) => x.cat === cat && x.round === round && x.row === row
          )!;
          const used = state.used.includes(q.id);
          const isActive = state.current_question_id === q.id;
          const isDD = showDD && dailyDoubles?.includes(q.id);
          const clickable = !!onCellClick && !used;
          return (
            <div
              key={q.id}
              className={`board-cell${used ? " used" : ""}${
                clickable ? " clickable" : ""
              }${isActive ? " active-cell" : ""}`}
              onClick={clickable ? () => onCellClick!(q.id) : undefined}
              style={clickable ? { cursor: "pointer" } : undefined}
            >
              {used ? "" : (
                <span className="board-cell-inner">
                  <span>{rowValue(row, round)}</span>
                  {isDD && <IconStar size={16} className="board-dd-star" fill="currentColor" />}
                </span>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

const CONFETTI_COLORS = ["#f5c542", "#ef4444", "#3b82f6", "#22c55e", "#f472b6", "#f8fafc"];
const CONFETTI = [
  { l: 2, delay: 0, d: 3.4, c: 0, w: 10, h: 16 },
  { l: 7, delay: 1.1, d: 4.2, c: 1, w: 12, h: 12 },
  { l: 12, delay: 0.4, d: 3.1, c: 2, w: 8, h: 14 },
  { l: 17, delay: 2.0, d: 4.6, c: 3, w: 11, h: 11 },
  { l: 22, delay: 0.8, d: 3.6, c: 4, w: 9, h: 15 },
  { l: 27, delay: 1.6, d: 3.0, c: 5, w: 10, h: 10 },
  { l: 32, delay: 0.1, d: 4.4, c: 0, w: 12, h: 18 },
  { l: 37, delay: 2.4, d: 3.3, c: 1, w: 8, h: 12 },
  { l: 42, delay: 0.6, d: 4.0, c: 2, w: 10, h: 14 },
  { l: 47, delay: 1.3, d: 3.7, c: 3, w: 12, h: 12 },
  { l: 52, delay: 0.2, d: 3.2, c: 4, w: 9, h: 16 },
  { l: 57, delay: 1.9, d: 4.5, c: 5, w: 11, h: 11 },
  { l: 62, delay: 0.9, d: 3.5, c: 0, w: 10, h: 15 },
  { l: 67, delay: 2.2, d: 3.9, c: 1, w: 8, h: 13 },
  { l: 72, delay: 0.3, d: 3.1, c: 2, w: 12, h: 12 },
  { l: 77, delay: 1.5, d: 4.3, c: 3, w: 9, h: 17 },
  { l: 82, delay: 0.7, d: 3.6, c: 4, w: 11, h: 11 },
  { l: 87, delay: 2.6, d: 3.4, c: 5, w: 10, h: 14 },
  { l: 92, delay: 1.0, d: 4.1, c: 0, w: 12, h: 12 },
  { l: 97, delay: 0.5, d: 3.8, c: 1, w: 9, h: 15 },
];

export function FinalRanking({ teams }: { teams: Team[] }) {
  const finalists = teams.filter((t) => t.is_finalist);
  const pool = finalists.length > 0 ? finalists : teams;
  const sorted = [...pool].sort((a, b) => b.score - a.score);

  if (sorted.length === 0) {
    return (
      <div className="center-col">
        <h1 className="title-gold" style={{ fontSize: "clamp(2rem,5vw,4rem)" }}>
          ¡Fin del juego!
        </h1>
        <p className="muted">No hay equipos registrados.</p>
      </div>
    );
  }

  const topScore = sorted[0].score;
  const champions = sorted.filter((t) => t.score === topScore);
  const rest = sorted.filter((t) => t.score !== topScore);

  return (
    <div className="final-stage">
      <div className="confetti" aria-hidden>
        {CONFETTI.map((p, i) => (
          <span
            key={i}
            style={{
              left: `${p.l}%`,
              width: p.w,
              height: p.h,
              background: CONFETTI_COLORS[p.c],
              animationDuration: `${p.d}s`,
              animationDelay: `${p.delay}s`,
            }}
          />
        ))}
      </div>

      <div className="center-col final-content">
        <div className="champion-trophy" aria-hidden>
          <IconTrophy size={52} />
        </div>
        <h1 className="champion-heading">
          {champions.length > 1 ? "Empate de campeones" : "Equipo campeón"}
        </h1>
        {champions.map((t) => (
          <div key={t.id} className="champion-card">
            <div className="champion-name">{t.name}</div>
            <div className="champion-score">{t.score} pts</div>
          </div>
        ))}
        <p className="champion-congrats">
          Posicionaron su respuesta antes que los demás.
        </p>

        {rest.length > 0 && (
          <div className="scoreboard" style={{ marginTop: 10 }}>
            {rest.map((t) => {
              const pos = sorted.indexOf(t);
              return (
                <div key={t.id} className="score-card">
                  <div className="team-name">
                    <span className="rank-pill">#{pos + 1}</span>
                    <span>{t.name}</span>
                  </div>
                  <div className={`team-score${t.score < 0 ? " negative" : ""}`}>
                    {t.score}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
