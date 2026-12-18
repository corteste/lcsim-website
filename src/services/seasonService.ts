import { supabase } from "@/supabaseClient";

export interface CurrentSeasonInfo {
  currentSeason: number;
  availableSeasons: number[];
}

/**
 * Determines the current season dynamically from the database (without hardcoded numbers).
 * Considers the highest season present across an_schedule, league_deadlines, and as_player_stat.
 */
export async function fetchCurrentSeasonInfo(): Promise<CurrentSeasonInfo> {
  const [scheduleRes, deadlineRes, statsRes] = await Promise.all([
    supabase
      .from("an_schedule")
      .select("stag")
      .order("stag", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("league_deadlines")
      .select("stag")
      .order("stag", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("as_player_stat")
      .select("STAG")
      .order("STAG", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const scheduleMax = Number(scheduleRes.data?.stag) || 0;
  const deadlineMax = Number(deadlineRes.data?.stag) || 0;
  const statsMax = Number(statsRes.data?.STAG) || 0;

  const currentSeason = Math.max(scheduleMax, deadlineMax, statsMax, 1);
  const availableSeasons = Array.from(
    { length: currentSeason },
    (_, i) => currentSeason - i
  );

  return { currentSeason, availableSeasons };
}
