import { supabase } from "@/supabaseClient";

/**
 * Costruisce una chiave univoca per identificare una squadra in una specifica partita (stag, week).
 */
export function buildEmbargoMatchKey(
  stag: number,
  week: number,
  teamId: string
): string {
  return `${Number(stag)}::${Number(week)}::${teamId.trim().toUpperCase()}`;
}

/**
 * Recupera da `an_schedule` tutte le partite attualmente sotto embargo (`unlock_at > NOW()`),
 * includendo ogni competizione (Supercoppa `week = 0`, Regular Season e Playoff).
 *
 * Fail-closed: in caso di errore nella query lancia un'eccezione per evitare di esporre
 * statistiche di partite il cui risultato non è ancora stato sbloccato.
 */
export async function fetchEmbargoedTeamMatchKeys(options?: {
  season?: number;
  maxSeason?: number;
}): Promise<Set<string>> {
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();

  let query = supabase
    .from("an_schedule")
    .select("stag, week, home, away, unlock_at")
    .not("unlock_at", "is", null)
    .gt("unlock_at", nowIso);

  if (options?.season !== undefined) {
    query = query.eq("stag", options.season);
  }
  if (options?.maxSeason !== undefined) {
    query = query.lte("stag", options.maxSeason);
  }

  const { data, error } = await query;
  if (error) {
    console.error("Errore caricamento embargo partite da an_schedule:", error);
    throw error;
  }

  const embargoedKeys = new Set<string>();
  (data || []).forEach((m: any) => {
    if (!m.unlock_at) return;
    const unlockMs = new Date(m.unlock_at).getTime();
    if (Number.isNaN(unlockMs) || unlockMs <= nowMs) return;

    const stagNum = Number(m.stag);
    const weekNum = Number(m.week);
    const homeId = String(m.home || "").trim().toUpperCase();
    const awayId = String(m.away || "").trim().toUpperCase();

    if (homeId) embargoedKeys.add(buildEmbargoMatchKey(stagNum, weekNum, homeId));
    if (awayId) embargoedKeys.add(buildEmbargoMatchKey(stagNum, weekNum, awayId));
  });

  return embargoedKeys;
}

/**
 * Verifica se la statistica di squadra per `(stag, week, teamId)` è ancora sotto embargo.
 */
export function isTeamStatEmbargoed(
  embargoedKeys: Set<string>,
  stag: number,
  week: number,
  teamId: string | null | undefined
): boolean {
  if (!teamId || embargoedKeys.size === 0) return false;
  return embargoedKeys.has(buildEmbargoMatchKey(stag, week, teamId));
}
