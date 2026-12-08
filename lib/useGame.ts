"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getSupabase } from "./supabaseClient";
import type { GameState, Member, Team } from "./types";

export function useGame() {
  const [state, setState] = useState<GameState | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [connected, setConnected] = useState(false);

  const connectedRef = useRef(false);

  const refetch = useCallback(async () => {
    const sb = getSupabase();
    const [s, t, m] = await Promise.all([
      sb.from("game_state").select("*").eq("id", 1).single(),
      sb.from("teams").select("*").order("created_at").order("id"),
      sb.from("members").select("*").order("created_at").order("id"),
    ]);
    if (s.data) setState(s.data as GameState);
    if (t.data) setTeams(t.data as Team[]);
    if (m.data) setMembers(m.data as Member[]);
  }, []);

  useEffect(() => {
    const sb = getSupabase();
    refetch();

    const channel = sb
      .channel("game-sync")
      .on("postgres_changes", { event: "*", schema: "public", table: "game_state" }, (payload) => {
        // Aplica el estado del evento directamente: evita el round-trip del
        // refetch en la ruta más sensible a la latencia (abrir el buzzer).
        // El poll de respaldo corrige cualquier evento incompleto o perdido.
        const next = payload.new as GameState | undefined;
        if (next && next.id === 1) setState(next);
        else refetch();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "teams" }, refetch)
      .on("postgres_changes", { event: "*", schema: "public", table: "members" }, refetch)
      .subscribe((status) => {
        const isSub = status === "SUBSCRIBED";
        connectedRef.current = isSub;
        setConnected(isSub);
        if (isSub) refetch();
      });

    const onVisible = () => {
      if (document.visibilityState === "visible") refetch();
    };
    window.addEventListener("focus", refetch);
    window.addEventListener("online", refetch);
    document.addEventListener("visibilitychange", onVisible);

    // Respaldo más frecuente si el canal realtime se desconecta.
    let tick = 0;
    const poll = setInterval(() => {
      tick += 1;
      if (!connectedRef.current || tick % 2 === 0) refetch();
    }, 2500);

    return () => {
      sb.removeChannel(channel);
      window.removeEventListener("focus", refetch);
      window.removeEventListener("online", refetch);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(poll);
    };
  }, [refetch]);

  return { state, teams, members, connected, refetch };
}

/**
 * Rastrea en tiempo real qué integrantes están conectados en `/equipo`.
 * Devuelve un Set con los `memberId` activos en este instante.
 */
export function usePresence(member?: { memberId: string; teamId: string } | null): Set<string> {
  const [onlineIds, setOnlineIds] = useState<Set<string>>(new Set());
  const memberId = member?.memberId ?? "";
  const teamId = member?.teamId ?? "";

  useEffect(() => {
    const sb = getSupabase();
    const presenceKey = memberId || `observer-${Math.random().toString(36).slice(2, 10)}`;
    const channel = sb.channel("seopardy-presence", {
      config: { presence: { key: presenceKey } },
    });

    const syncState = () => {
      const ps = channel.presenceState<{ memberId?: string }>();
      const next = new Set<string>();
      Object.values(ps).forEach((entries) => {
        entries.forEach((entry) => {
          if (entry.memberId) next.add(entry.memberId);
        });
      });
      setOnlineIds(next);
    };

    channel
      .on("presence", { event: "sync" }, syncState)
      .subscribe((status) => {
        if (status === "SUBSCRIBED" && memberId) {
          channel.track({ memberId, teamId }).catch(() => {});
        }
      });

    return () => {
      if (memberId) channel.untrack().catch(() => {});
      sb.removeChannel(channel);
    };
  }, [memberId, teamId]);

  return onlineIds;
}

// ── Sonidos y música con archivos mp3 (public/sounds) ─────────────────
export type SfxName =
  | "buzzerPress"
  | "correct"
  | "winningPoints"
  | "wrong"
  | "dailyDouble"
  | "showingQuestion";

export type MusicName = "lobby" | "thinking" | "victory" | "board1" | "board2";

const SFX_FILES: Record<SfxName, string> = {
  buzzerPress: "/sounds/buzzer-press.mp3",
  correct: "/sounds/correct-answer.mp3",
  winningPoints: "/sounds/winning-points.mp3",
  wrong: "/sounds/wrong-answer.mp3",
  // Sin archivo propio: reutilizamos la fanfarria de puntos para el Daily Double.
  dailyDouble: "/sounds/winning-points.mp3",
  showingQuestion: "/sounds/showing-question.mp3",
};

// Volumen propio de algunos efectos (escala junto con el volumen maestro).
const SFX_VOLUME: Partial<Record<SfxName, number>> = {
  showingQuestion: 0.65,
};

// `loop: false` + `next`: la pista no se repite a sí misma, encadena con la
// siguiente al terminar (alternancia de la cama ambiental del tablero).
const MUSIC_FILES: Record<
  MusicName,
  { src: string; volume: number; loop?: boolean; next?: MusicName }
> = {
  lobby: { src: "/sounds/loading-screen-intro.mp3", volume: 0.7 },
  thinking: { src: "/sounds/jeopardy-theme.mp3", volume: 1 },
  victory: { src: "/sounds/victory-screen-outro.mp3", volume: 0.85 },
  // Cama ambiental del tablero: discreta, por debajo del 50%.
  board1: { src: "/sounds/board-screen-v1.mp3", volume: 0.4, loop: false, next: "board2" },
  board2: { src: "/sounds/board-screen-v2.mp3", volume: 0.4, loop: false, next: "board1" },
};

const sfxEls: Partial<Record<SfxName, HTMLAudioElement>> = {};
const musicEls: Partial<Record<MusicName, HTMLAudioElement>> = {};
const musicFades: Partial<Record<MusicName, number>> = {};

// ── Volumen maestro (escala música y efectos; persiste entre sesiones) ─
const VOLUME_KEY = "seopardy-volume";
let masterVolume: number | null = null;

export function getMasterVolume(): number {
  if (masterVolume === null) {
    if (typeof window === "undefined") return 1;
    const saved = parseFloat(window.localStorage.getItem(VOLUME_KEY) ?? "");
    masterVolume = Number.isFinite(saved) ? Math.min(1, Math.max(0, saved)) : 1;
  }
  return masterVolume;
}

export function setMasterVolume(v: number) {
  masterVolume = Math.min(1, Math.max(0, v));
  try {
    window.localStorage.setItem(VOLUME_KEY, String(masterVolume));
  } catch {}
  // Aplica en vivo a la música que ya está sonando.
  (Object.keys(MUSIC_FILES) as MusicName[]).forEach((n) => {
    const el = musicEls[n];
    if (el && !el.paused && !musicFades[n]) {
      el.volume = MUSIC_FILES[n].volume * masterVolume!;
    }
  });
}

function sfxEl(name: SfxName): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  if (!sfxEls[name]) {
    const el = new Audio(SFX_FILES[name]);
    el.preload = "auto";
    sfxEls[name] = el;
  }
  return sfxEls[name]!;
}

// Alternancia de la cama del tablero (v1 → v2 → v1 …). `boardActive` evita
// que la cadena continúe si la cama se detuvo justo cuando terminaba la pista.
let boardNext: "board1" | "board2" = "board1";
let boardActive = false;

function musicEl(name: MusicName): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  if (!musicEls[name]) {
    const cfg = MUSIC_FILES[name];
    const el = new Audio(cfg.src);
    el.preload = "auto";
    el.loop = cfg.loop !== false;
    if (cfg.next) {
      el.addEventListener("ended", () => {
        boardNext = cfg.next as "board1" | "board2";
        if (boardActive) music.start(cfg.next!);
      });
    }
    musicEls[name] = el;
  }
  return musicEls[name]!;
}

// ── Beep sintetizado (aviso en el celular; no requiere archivo mp3) ────
let audioCtx: AudioContext | null = null;

function ensureAudioCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) audioCtx = new AudioContext();
  if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
  return audioCtx;
}

export const sounds = {
  /** Beep corto: avisa al participante que su buzzer quedó habilitado. */
  beep() {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.25 * getMasterVolume(), ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  },
  /** Reproduce un efecto desde el inicio. */
  play(name: SfxName) {
    const el = sfxEl(name);
    if (!el) return;
    el.volume = (SFX_VOLUME[name] ?? 1) * getMasterVolume();
    el.currentTime = 0;
    el.play().catch(() => {});
  },
  /** Reproduce un efecto y llama a `then` cuando termina (o tras 4s como respaldo). */
  playThen(name: SfxName, then: () => void) {
    const el = sfxEl(name);
    if (!el) {
      then();
      return;
    }
    let done = false;
    const fire = () => {
      if (done) return;
      done = true;
      el.removeEventListener("ended", fire);
      then();
    };
    el.addEventListener("ended", fire);
    el.volume = (SFX_VOLUME[name] ?? 1) * getMasterVolume();
    el.currentTime = 0;
    el.play().catch(fire);
    setTimeout(fire, 4000);
  },
};

function cancelFade(name: MusicName) {
  const f = musicFades[name];
  if (f) {
    clearInterval(f);
    delete musicFades[name];
  }
}

/** Lleva el volumen gradualmente hasta `target` (fades sutiles entre pistas). */
function fadeTo(
  name: MusicName,
  el: HTMLAudioElement,
  target: number,
  ms: number,
  onDone?: () => void
) {
  cancelFade(name);
  const steps = Math.max(1, Math.round(ms / 50));
  const step = (target - el.volume) / steps;
  let i = 0;
  musicFades[name] = window.setInterval(() => {
    i += 1;
    el.volume = Math.min(1, Math.max(0, el.volume + step));
    if (i >= steps) {
      el.volume = target;
      cancelFade(name);
      onDone?.();
    }
  }, 50);
}

export const music = {
  /**
   * Arranca una pista con fade-in sutil (idempotente: si ya suena, solo
   * asegura su volumen objetivo — p. ej. si iba a medio fade-out).
   * Resuelve false si el navegador bloqueó el autoplay (falta un gesto del usuario).
   */
  start(name: MusicName, fadeMs = 700): Promise<boolean> {
    const el = musicEl(name);
    if (!el) return Promise.resolve(false);
    const target = MUSIC_FILES[name].volume * getMasterVolume();
    if (!el.paused) {
      fadeTo(name, el, target, 250);
      return Promise.resolve(true);
    }
    cancelFade(name);
    // Las pistas encadenadas (cama del tablero) retoman donde iban para que
    // la alternancia avance; las demás siempre empiezan desde el inicio.
    if (MUSIC_FILES[name].loop !== false) el.currentTime = 0;
    el.volume = 0;
    return el.play().then(
      () => {
        fadeTo(name, el, target, fadeMs);
        return true;
      },
      () => false
    );
  },
  /** Detiene una pista con fade-out sutil. */
  stop(name: MusicName, fadeMs = 700) {
    const el = musicEls[name];
    if (!el || el.paused) return;
    fadeTo(name, el, 0, fadeMs, () => {
      el.pause();
      if (MUSIC_FILES[name].loop !== false) el.currentTime = 0;
    });
  },
  /** Cama ambiental del tablero: alterna board1/board2 con fades sutiles. */
  startBoard(): Promise<boolean> {
    boardActive = true;
    const sounding = (["board1", "board2"] as const).find((n) => {
      const el = musicEls[n];
      return el && !el.paused;
    });
    return music.start(sounding ?? boardNext);
  },
  stopBoard() {
    boardActive = false;
    music.stop("board1");
    music.stop("board2");
  },
  stopAll() {
    boardActive = false;
    (Object.keys(MUSIC_FILES) as MusicName[]).forEach((n) => music.stop(n));
  },
};

// Desbloquea la reproducción con el primer gesto del usuario y precarga todo (idempotente).
let audioUnlocked = false;
export function unlockAudio() {
  ensureAudioCtx();
  if (audioUnlocked) return;
  audioUnlocked = true;
  (Object.keys(SFX_FILES) as SfxName[]).forEach((n) => {
    const el = sfxEl(n);
    if (!el) return;
    el.muted = true;
    el.play()
      .then(() => {
        el.pause();
        el.currentTime = 0;
        el.muted = false;
      })
      .catch(() => {
        el.muted = false;
      });
  });
  (Object.keys(MUSIC_FILES) as MusicName[]).forEach((n) => musicEl(n));
}
