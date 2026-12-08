export type Phase =
  | "lobby"           // pantalla de portada/carga mientras se explican las reglas
  | "board"           // mostrando tablero, sin pregunta activa
  | "question"        // pregunta revelada (tablero o desempate), buzzer cerrado
  | "buzzer_open"     // buzzer habilitado
  | "answering"       // un equipo tiene la palabra
  | "dd_wager"        // Doble o nada: esperando apuesta
  | "dd_answering"    // Doble o nada: equipo respondiendo
  | "revealed"        // respuesta correcta y explicación reveladas
  | "final_wager"     // Apuesta final: finalistas ingresan apuesta secreta
  | "final_answering" // Apuesta final: pregunta visible, finalistas eligen letra
  | "final_revealed"  // Apuesta final: resultados revelados por equipo
  | "game_over";      // fin del juego (ranking final)

export type FinalReady = {
  wagers: string[];
  answers: string[];
};

export type FinalResultItem = {
  teamId: string;
  teamName: string;
  wager: number;
  answer: string | null;
  correct: boolean;
  delta: number;
  newScore: number;
};

export type BuzzerMode = "rotation" | "free";

export type GameState = {
  id: number;
  round: 1 | 2 | 3;
  phase: Phase;
  buzzer_mode: BuzzerMode;
  current_question_id: string | null;
  buzzed_team_id: string | null;
  buzzed_member_name: string | null;
  locked_out: string[];
  used: string[];
  daily_doubles: string[];
  dd_wager: number | null;
  dd_team_id: string | null;
  question_counter: number;
  last_result: "correct" | "incorrect" | null;
  revealed_answer: string | null;
  revealed_explanation: string | null;
  final_ready: FinalReady;
  final_results: FinalResultItem[] | null;
};

export type Team = {
  id: string;
  name: string;
  score: number;
  group_num: 1 | 2;
  is_finalist: boolean;
  created_at: string;
};

export type Member = {
  id: string;
  team_id: string;
  name: string;
  is_active: boolean;
  created_at: string;
};

export function isTeamActiveInRound(team: Team, round: 1 | 2 | 3): boolean {
  if (round === 1) return team.group_num === 1;
  if (round === 2) return team.group_num === 2;
  return team.is_finalist;
}

export function getActiveTeams(teams: Team[], round: 1 | 2 | 3): Team[] {
  return teams.filter((t) => isTeamActiveInRound(t, round));
}

/**
 * Devuelve el integrante en turno según el contador de preguntas.
 * Ignora integrantes pausados (`is_active === false`), salvo si todos lo están.
 */
export function getRotationActiveMember(
  teamMembers: Member[],
  questionCounter: number
): Member | undefined {
  if (teamMembers.length === 0) return undefined;
  const activePool = teamMembers.filter((m) => m.is_active !== false);
  const pool = activePool.length > 0 ? activePool : teamMembers;
  const idx = Math.max(0, questionCounter) % pool.length;
  return pool[idx];
}

/** Limpia espacios repetidos y recorta a 30 caracteres para mostrar/guardar nombres. */
export function cleanDisplayName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").slice(0, 30);
}

/** Clave normalizada (sin acentos ni mayúsculas) para evitar duplicados al reconectar. */
export function normalizeNameKey(raw: string): string {
  return cleanDisplayName(raw)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}
