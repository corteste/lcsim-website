import { supabase } from "@/supabaseClient";

export interface PlayerJerseyHistoryRow {
  id: number;
  player_id: number;
  stagione: number;
  team_id: string;
  jersey_number: number;
  sort_order: number;
}

export interface GroupedJerseyStint {
  teamId: string;
  jerseyNumber: number;
  seasons: number[];
  seasonRangeLabel: string;
  isFallbackCurrent?: boolean;
}

export async function fetchPlayerJerseyHistory(
  playerId: number
): Promise<PlayerJerseyHistoryRow[]> {
  if (!playerId || Number.isNaN(Number(playerId))) return [];

  try {
    const { data, error } = await supabase
      .from("an_player_jersey_history")
      .select("id, player_id, stagione, team_id, jersey_number, sort_order")
      .eq("player_id", Number(playerId))
      .order("stagione", { ascending: true })
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true });

    if (error) {
      console.warn("Errore lettura storico maglie:", error.message);
      return [];
    }

    return (data || []) as PlayerJerseyHistoryRow[];
  } catch (err) {
    console.warn("Errore fetchPlayerJerseyHistory:", err);
    return [];
  }
}

function formatSeasonRangeLabel(seasons: number[]): string {
  if (seasons.length === 0) return "";
  const sorted = Array.from(new Set(seasons)).sort((a, b) => a - b);
  if (sorted.length === 1) return `S${sorted[0]}`;

  const parts: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
    } else {
      parts.push(start === prev ? `S${start}` : `S${start}–S${prev}`);
      start = sorted[i];
      prev = sorted[i];
    }
  }
  parts.push(start === prev ? `S${start}` : `S${start}–S${prev}`);
  return parts.join(", ");
}

/**
 * Raggruppa gli stint consecutivi con la stessa coppia (team_id, jersey_number)
 * nello stile Basketball-Reference. Se il giocatore è attivo in Serie A nella Stagione 11
 * (non ancora presente nello storico CSV S1-S10), appende la maglia corrente S11.
 */
export function groupJerseyHistory(
  rows: PlayerJerseyHistoryRow[],
  fallbackTeamId?: string | null,
  fallbackJerseyNumber?: number | string | null
): GroupedJerseyStint[] {
  const cleanTeam = (fallbackTeamId || "").trim().toUpperCase();
  const parsedNumber =
    fallbackJerseyNumber !== null &&
    fallbackJerseyNumber !== undefined &&
    fallbackJerseyNumber !== ""
      ? Number(fallbackJerseyNumber)
      : NaN;

  const hasValidActiveS11 =
    Boolean(cleanTeam) &&
    cleanTeam !== "RITIRATO" &&
    cleanTeam !== "ROOKIE DRAFT" &&
    !cleanTeam.startsWith("B -") &&
    !cleanTeam.startsWith("B-") &&
    !Number.isNaN(parsedNumber) &&
    parsedNumber > 0;

  const combinedRows: PlayerJerseyHistoryRow[] = [...(rows || [])];
  if (
    hasValidActiveS11 &&
    !combinedRows.some((r) => Number(r.stagione) === 11)
  ) {
    combinedRows.push({
      id: -1,
      player_id: combinedRows[0]?.player_id ?? 0,
      stagione: 11,
      team_id: cleanTeam,
      jersey_number: parsedNumber,
      sort_order: 0,
    });
  }

  if (combinedRows.length > 0) {
    const groups: {
      teamId: string;
      jerseyNumber: number;
      seasons: number[];
    }[] = [];

    for (const row of combinedRows) {
      const teamCode = (row.team_id || "").trim().toUpperCase();
      const num = Number(row.jersey_number);
      if (!teamCode || Number.isNaN(num)) continue;

      const last = groups[groups.length - 1];
      if (last && last.teamId === teamCode && last.jerseyNumber === num) {
        if (!last.seasons.includes(row.stagione)) {
          last.seasons.push(row.stagione);
        }
      } else {
        groups.push({
          teamId: teamCode,
          jerseyNumber: num,
          seasons: [row.stagione],
        });
      }
    }

    return groups.map((g) => ({
      teamId: g.teamId,
      jerseyNumber: g.jerseyNumber,
      seasons: g.seasons,
      seasonRangeLabel: formatSeasonRangeLabel(g.seasons),
      isFallbackCurrent: false,
    }));
  }

  return [];
}
