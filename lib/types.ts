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

export type GameState = {
  id: number;
  round: 1 | 2 | 3;
  phase: Phase;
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
