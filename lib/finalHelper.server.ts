import "server-only";
import { getAdmin } from "./supabaseAdmin";

export async function rebuildFinalReady() {
  const admin = getAdmin();
  const { data: rows, error } = await admin
    .from("final_submissions")
    .select("team_id, wager, answer");
  if (error) throw new Error(error.message);
  const wagers = (rows ?? [])
    .filter((r) => r.wager !== null && r.wager !== undefined)
    .map((r) => r.team_id);
  const answers = (rows ?? [])
    .filter((r) => !!r.answer)
    .map((r) => r.team_id);
  const { error: e2 } = await admin
    .from("game_state")
    .update({
      final_ready: { wagers, answers },
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1);
  if (e2) throw new Error(e2.message);
}
