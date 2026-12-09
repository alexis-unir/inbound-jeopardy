"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  BrandLogo,
  IconArrowLeft,
  IconCheck,
  IconEye,
  IconRefresh,
  IconTrophy,
  IconUser,
  IconVolume,
  IconVolumeMute,
  IconX,
} from "@/lib/icons";
import {
  BOARD_CATS,
  BOARD_ROWS,
  CATEGORIES,
  CATEGORIES_SHORT,
  getQuestion,
  QUESTIONS,
  rowValue,
  type Letter,
  type RoundNum,
} from "@/lib/questions";
import { sounds, unlockAudio } from "@/lib/useGame";

const LETTERS: Letter[] = ["a", "b", "c", "d"];
const STORAGE_KEY = "seopardy-singular-v1";
const TOTAL_BOARD_QUESTIONS = QUESTIONS.length; // 90

type QuestionStatus = "correct" | "wrong" | "revealed";

type QuestionRecord = {
  selected: Letter | null;
  answer: Letter;
  explanation: string | null;
  status: QuestionStatus;
  points: number;
};

type SavedProgress = {
  round: RoundNum;
  records: Record<string, QuestionRecord>;
  soundOn: boolean;
};

const DEFAULT_PROGRESS: SavedProgress = {
  round: 1,
  records: {},
  soundOn: true,
};

export default function JuegoSingularPage() {
  const [hydrated, setHydrated] = useState(false);
  const [round, setRound] = useState<RoundNum>(1);
  const [records, setRecords] = useState<Record<string, QuestionRecord>>({});
  const [soundOn, setSoundOn] = useState(true);

  const [activeQid, setActiveQid] = useState<string | null>(null);
  const [selectedOption, setSelectedOption] = useState<Letter | null>(null);
  const [loadingReveal, setLoadingReveal] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);

  // Cargar progreso guardado en el navegador
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SavedProgress>;
        if (parsed.round === 1 || parsed.round === 2 || parsed.round === 3) {
          setRound(parsed.round);
        }
        if (parsed.records && typeof parsed.records === "object") {
          setRecords(parsed.records);
        }
        if (typeof parsed.soundOn === "boolean") {
          setSoundOn(parsed.soundOn);
        }
      }
    } catch {
      // Ignorar errores de almacenamiento
    }
    setHydrated(true);
  }, []);

  // Persistir cambios en localStorage
  useEffect(() => {
    if (!hydrated) return;
    try {
      const payload: SavedProgress = { round, records, soundOn };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignorar errores de cuota
    }
  }, [hydrated, round, records, soundOn]);

  // Desbloquear audio al primer toque si el sonido está activo
  useEffect(() => {
    if (!soundOn) return;
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, [soundOn]);

  const stats = useMemo(() => {
    let totalScore = 0;
    let totalCorrect = 0;
    let totalPlayed = 0;
    let roundPlayed = 0;
    let roundCorrect = 0;

    for (const q of QUESTIONS) {
      const rec = records[q.id];
      if (!rec) continue;
      totalPlayed += 1;
      totalScore += rec.points;
      if (rec.status === "correct") totalCorrect += 1;
      if (q.round === round) {
        roundPlayed += 1;
        if (rec.status === "correct") roundCorrect += 1;
      }
    }

    return {
      totalScore,
      totalCorrect,
      totalPlayed,
      roundPlayed,
      roundCorrect,
      roundTotal: BOARD_CATS * BOARD_ROWS,
    };
  }, [records, round]);

  const activeQuestion = activeQid ? getQuestion(activeQid) : null;
  const activeRecord = activeQid ? records[activeQid] : undefined;

  function openQuestion(questionId: string) {
    setActiveQid(questionId);
    setSelectedOption(null);
    setErrorMsg("");
    if (soundOn && !records[questionId]) {
      sounds.play("showingQuestion");
    }
  }

  function closeQuestion() {
    setActiveQid(null);
    setSelectedOption(null);
    setErrorMsg("");
  }

  async function revealAnswer() {
    if (!activeQuestion || activeRecord || loadingReveal) return;
    setLoadingReveal(true);
    setErrorMsg("");

    try {
      const res = await fetch("/api/singular", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: activeQuestion.id }),
      });
      const data = await res.json();
      if (!res.ok || !data.answer) {
        setErrorMsg(data.error ?? "No se pudo obtener la respuesta.");
        setLoadingReveal(false);
        return;
      }

      const answer = data.answer as Letter;
      const explanation = (data.explanation as string | null) ?? null;

      let status: QuestionStatus = "revealed";
      let points = 0;

      if (selectedOption) {
        if (selectedOption === answer) {
          status = "correct";
          points = activeQuestion.value;
          if (soundOn) sounds.play("correct");
        } else {
          status = "wrong";
          points = 0;
          if (soundOn) sounds.play("wrong");
        }
      } else if (soundOn) {
        sounds.play("winningPoints");
      }

      setRecords((prev) => ({
        ...prev,
        [activeQuestion.id]: {
          selected: selectedOption,
          answer,
          explanation,
          status,
          points,
        },
      }));
    } catch {
      setErrorMsg("Error de conexión al revelar la respuesta.");
    } finally {
      setLoadingReveal(false);
    }
  }

  function markSelfEvaluation(didGetItRight: boolean) {
    if (!activeQuestion || !activeRecord || activeRecord.status !== "revealed") return;
    if (didGetItRight && soundOn) sounds.play("correct");
    if (!didGetItRight && soundOn) sounds.play("wrong");

    setRecords((prev) => ({
      ...prev,
      [activeQuestion.id]: {
        ...activeRecord,
        status: didGetItRight ? "correct" : "wrong",
        points: didGetItRight ? activeQuestion.value : 0,
      },
    }));
  }

  function handleReset() {
    setRecords(DEFAULT_PROGRESS.records);
    setRound(1);
    setActiveQid(null);
    setSelectedOption(null);
    setErrorMsg("");
    setConfirmReset(false);
  }

  const rows = Array.from({ length: BOARD_ROWS }, (_, i) => i + 1);
  const cats = Array.from({ length: BOARD_CATS }, (_, i) => i + 1);

  return (
    <main className="singular-shell">
      <header className="singular-topbar">
        <div className="row" style={{ gap: 12 }}>
          <Link href="/" className="btn ghost" style={{ padding: "7px 11px", fontSize: "0.84rem", textDecoration: "none" }}>
            <IconArrowLeft size={16} />
            <span>Inicio</span>
          </Link>
          <BrandLogo size="sm" />
          <span className="badge gold">
            <IconUser size={13} />
            <span>Modo individual</span>
          </span>
        </div>

        <div className="segmented" role="tablist" aria-label="Seleccionar ronda">
          {([1, 2, 3] as RoundNum[]).map((r) => (
            <button
              key={r}
              type="button"
              role="tab"
              aria-selected={round === r}
              className={round === r ? "active" : ""}
              onClick={() => {
                setRound(r);
                closeQuestion();
              }}
            >
              <span>Ronda {r}</span>
              <span className="singular-tab-sub">{r === 3 ? "200–1000" : "100–500"}</span>
            </button>
          ))}
        </div>

        <div className="row" style={{ gap: 8 }}>
          <button
            type="button"
            className="btn ghost"
            style={{ padding: "7px 11px", fontSize: "0.84rem" }}
            onClick={() => setSoundOn((s) => !s)}
            aria-label={soundOn ? "Silenciar sonidos" : "Activar sonidos"}
            title={soundOn ? "Sonidos activados" : "Sonidos silenciados"}
          >
            {soundOn ? <IconVolume size={16} /> : <IconVolumeMute size={16} />}
            <span className="hide-sm">{soundOn ? "Sonido" : "Silencio"}</span>
          </button>

          {!confirmReset ? (
            <button
              type="button"
              className="btn ghost"
              style={{ padding: "7px 11px", fontSize: "0.84rem" }}
              onClick={() => setConfirmReset(true)}
              disabled={stats.totalPlayed === 0}
            >
              <IconRefresh size={15} />
              <span>Reiniciar</span>
            </button>
          ) : (
            <div className="row" style={{ gap: 6 }}>
              <button
                type="button"
                className="btn red"
                style={{ padding: "7px 11px", fontSize: "0.82rem" }}
                onClick={handleReset}
              >
                Confirmar reinicio
              </button>
              <button
                type="button"
                className="btn ghost"
                style={{ padding: "7px 10px", fontSize: "0.82rem" }}
                onClick={() => setConfirmReset(false)}
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      </header>

      <section className="singular-stats" aria-label="Resumen del estudiante">
        <div className="singular-stat-pill">
          <span className="singular-stat-label">Puntaje</span>
          <span className="singular-stat-val gold tabular">{stats.totalScore} pts</span>
        </div>
        <div className="singular-stat-pill">
          <span className="singular-stat-label">Ronda {round}</span>
          <span className="singular-stat-val tabular">
            {stats.roundPlayed} / {stats.roundTotal}
          </span>
        </div>
        <div className="singular-stat-pill">
          <span className="singular-stat-label">Aciertos</span>
          <span className="singular-stat-val green tabular">{stats.totalCorrect}</span>
        </div>
        <div className="singular-stat-pill">
          <span className="singular-stat-label">Progreso total</span>
          <span className="singular-stat-val tabular">
            {stats.totalPlayed} / {TOTAL_BOARD_QUESTIONS}
          </span>
        </div>
      </section>

      {activeQuestion ? (
        <section className="question-stage" aria-live="polite">
          <div className="lower-third">
            <div className="row" style={{ gap: 10 }}>
              <span className="lower-third-cat">{CATEGORIES[activeQuestion.cat - 1]}</span>
              <span className="badge">{activeQuestion.tema}</span>
            </div>
            <div className="row" style={{ gap: 10 }}>
              <span className="lower-third-val tabular">{activeQuestion.value} pts</span>
              <button
                type="button"
                className="btn ghost"
                style={{ padding: "6px 12px", fontSize: "0.84rem" }}
                onClick={closeQuestion}
              >
                <IconArrowLeft size={15} />
                <span>Tablero</span>
              </button>
            </div>
          </div>

          <div key={activeQuestion.id} className="question-card">
            <p className="question-text">{activeQuestion.text}</p>

            <div>
              {LETTERS.map((l) => {
                const isRevealed = !!activeRecord;
                const isSelected = isRevealed ? activeRecord.selected === l : selectedOption === l;
                const isCorrect = isRevealed && activeRecord.answer === l;
                const isWrongSelected = isRevealed && activeRecord.selected === l && activeRecord.answer !== l;
                const isDimmed = isRevealed && !isCorrect && !isWrongSelected;

                const classes = [
                  "option-btn",
                  !isRevealed && isSelected ? "selected" : "",
                  isCorrect ? "correct-reveal" : "",
                  isWrongSelected ? "wrong-reveal" : "",
                  isDimmed ? "dimmed" : "",
                ]
                  .filter(Boolean)
                  .join(" ");

                return (
                  <button
                    key={l}
                    type="button"
                    disabled={isRevealed || loadingReveal}
                    className={classes}
                    onClick={() => setSelectedOption((prev) => (prev === l ? null : l))}
                  >
                    <span className="letter">{l}</span>
                    <span>{activeQuestion.options[l]}</span>
                  </button>
                );
              })}
            </div>

            {errorMsg && (
              <p style={{ color: "#fca5a5", marginTop: 10, fontSize: "0.92rem", fontWeight: 600 }}>
                {errorMsg}
              </p>
            )}

            {!activeRecord ? (
              <div className="singular-actions">
                <p className="muted" style={{ fontSize: "0.9rem" }}>
                  {selectedOption
                    ? `Opción ${selectedOption.toUpperCase()} seleccionada. Haz clic para comprobar.`
                    : "Elige una opción (opcional) y revela la respuesta correcta cuando estés listo."}
                </p>
                <div className="row" style={{ gap: 10 }}>
                  <button
                    type="button"
                    className="btn gold"
                    style={{ padding: "12px 22px", fontSize: "1rem" }}
                    disabled={loadingReveal}
                    onClick={revealAnswer}
                  >
                    <IconEye size={18} />
                    <span>{loadingReveal ? "Cargando…" : "Revelar respuesta correcta"}</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                {activeRecord.explanation && (
                  <div className="explanation-box">
                    <strong>Explicación:</strong> {activeRecord.explanation}
                  </div>
                )}

                <div style={{ marginTop: 14 }}>
                  {activeRecord.status === "correct" && (
                    <div className="status-banner open cue-in">
                      <IconCheck size={20} />
                      <span>¡Correcto! +{activeRecord.points} pts</span>
                    </div>
                  )}
                  {activeRecord.status === "wrong" && (
                    <div className="status-banner closed cue-in">
                      <IconX size={20} />
                      <span>
                        Incorrecto — la respuesta correcta era la{" "}
                        <strong style={{ textTransform: "uppercase" }}>{activeRecord.answer}</strong>
                      </span>
                    </div>
                  )}
                  {activeRecord.status === "revealed" && (
                    <div className="status-banner closed cue-in" style={{ flexWrap: "wrap" }}>
                      <IconEye size={20} />
                      <span>
                        Respuesta correcta:{" "}
                        <strong style={{ textTransform: "uppercase", color: "var(--jeo-gold)" }}>
                          {activeRecord.answer}
                        </strong>{" "}
                        — ¿La acertaste?
                      </span>
                      <div className="row" style={{ gap: 8, marginLeft: 6 }}>
                        <button
                          type="button"
                          className="btn green"
                          style={{ padding: "6px 12px", fontSize: "0.85rem" }}
                          onClick={() => markSelfEvaluation(true)}
                        >
                          <IconCheck size={15} />
                          <span>Sí (+{activeQuestion.value} pts)</span>
                        </button>
                        <button
                          type="button"
                          className="btn ghost"
                          style={{ padding: "6px 12px", fontSize: "0.85rem" }}
                          onClick={() => markSelfEvaluation(false)}
                        >
                          <IconX size={15} />
                          <span>No</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="row" style={{ justifyContent: "flex-end", marginTop: 14 }}>
                  <button
                    type="button"
                    className="btn gold"
                    style={{ padding: "11px 22px" }}
                    onClick={closeQuestion}
                  >
                    <IconArrowLeft size={17} />
                    <span>Volver al tablero</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </section>
      ) : (
        <section style={{ width: "100%", display: "flex", flexDirection: "column", gap: 14 }}>
          {stats.roundPlayed === stats.roundTotal && (
            <div className="panel singular-complete-banner">
              <div className="row" style={{ gap: 12 }}>
                <IconTrophy size={26} style={{ color: "var(--jeo-gold)", flexShrink: 0 }} />
                <div>
                  <div style={{ fontWeight: 800, fontSize: "1.05rem", color: "var(--jeo-gold)" }}>
                    ¡Completaste la Ronda {round}!
                  </div>
                  <p className="muted" style={{ fontSize: "0.9rem" }}>
                    Acertaste {stats.roundCorrect} de {stats.roundTotal} casillas en esta ronda. Puedes revisar cualquier casilla o pasar a la siguiente ronda.
                  </p>
                </div>
              </div>
              {round < 3 && (
                <button
                  type="button"
                  className="btn gold"
                  onClick={() => setRound((round + 1) as RoundNum)}
                >
                  <span>Ir a Ronda {round + 1}</span>
                </button>
              )}
            </div>
          )}

          <p className="muted" style={{ textAlign: "center", fontSize: "0.92rem" }}>
            Selecciona cualquier casilla para jugar a tu ritmo. Las casillas completadas se pueden volver a abrir para repasar.
          </p>

          <div className="board-scroll">
            <div className="board singular-board">
              {CATEGORIES_SHORT.map((c, i) => (
                <div key={i} className="board-cat" title={CATEGORIES[i]}>
                  {c}
                </div>
              ))}
              {rows.map((row) =>
                cats.map((cat) => {
                  const q = QUESTIONS.find(
                    (x) => x.cat === cat && x.round === round && x.row === row
                  )!;
                  const rec = records[q.id];
                  const doneClass = rec ? ` singular-done status-${rec.status}` : "";

                  return (
                    <button
                      key={q.id}
                      type="button"
                      className={`board-cell clickable${doneClass}`}
                      onClick={() => openQuestion(q.id)}
                      title={
                        rec
                          ? `${CATEGORIES[cat - 1]} · ${q.value} pts (completada — clic para repasar)`
                          : `${CATEGORIES[cat - 1]} · ${q.value} pts`
                      }
                    >
                      {!rec ? (
                        <span>{rowValue(row, round)}</span>
                      ) : (
                        <span className="singular-cell-done-inner">
                          {rec.status === "correct" ? (
                            <IconCheck size={20} />
                          ) : rec.status === "wrong" ? (
                            <IconX size={20} />
                          ) : (
                            <IconEye size={19} />
                          )}
                          <span className="singular-cell-pts">{rowValue(row, round)}</span>
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
