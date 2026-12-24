import { supabase } from "@/supabaseClient";

export type LeagueStatusActionId =
  | "roster_lock"
  | "market_toggle"
  | "scouting_state"
  | "test_mode"
  | "confirm_trainings"
  | "official_cuts"
  | "aging_players"
  | "performance_decay";

export type LeagueStatusMode = "manual" | "scheduled";

export interface LeagueStatusSchedule {
  action_id: LeagueStatusActionId;
  mode: LeagueStatusMode;
  target_action: string | null;
  scheduled_at: string | null;
  is_executed: boolean;
  last_executed_at: string | null;
  last_result: Record<string, any> | null;
  updated_by: string | null;
  updated_at: string;
}

export interface PendingTrainingsSummary {
  draftCount: number;
  confirmedCount: number;
  teamsWithDrafts: number;
  totalDraftXp: number;
}

export async function fetchLeagueStatusSchedules(): Promise<
  Record<LeagueStatusActionId, LeagueStatusSchedule>
> {
  const { data, error } = await supabase
    .from("league_status_schedules")
    .select("*");

  if (error) {
    console.error("Errore fetchLeagueStatusSchedules:", error);
    return {} as Record<LeagueStatusActionId, LeagueStatusSchedule>;
  }

  const map = {} as Record<LeagueStatusActionId, LeagueStatusSchedule>;
  (data || []).forEach((row: any) => {
    map[row.action_id as LeagueStatusActionId] = row as LeagueStatusSchedule;
  });
  return map;
}

export async function fetchPendingTrainingsSummary(): Promise<PendingTrainingsSummary> {
  const { data, error } = await supabase
    .from("an_player_training")
    .select("status, xp_cost, Squadra");

  if (error) {
    console.error("Errore fetchPendingTrainingsSummary:", error);
    return {
      draftCount: 0,
      confirmedCount: 0,
      teamsWithDrafts: 0,
      totalDraftXp: 0,
    };
  }

  let draftCount = 0;
  let confirmedCount = 0;
  let totalDraftXp = 0;
  const teamsSet = new Set<string>();

  (data || []).forEach((r: any) => {
    if (r.status === "confirmed") {
      confirmedCount++;
    } else {
      draftCount++;
      totalDraftXp += Number(r.xp_cost) || 0;
      if (r.Squadra) teamsSet.add(String(r.Squadra).toUpperCase().trim());
    }
  });

  return {
    draftCount,
    confirmedCount,
    teamsWithDrafts: teamsSet.size,
    totalDraftXp,
  };
}

export async function saveLeagueStatusSchedule(params: {
  actionId: LeagueStatusActionId;
  mode: LeagueStatusMode;
  targetAction?: string | null;
  scheduledAt?: string | null;
  adminName?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const { data, error } = await supabase.rpc("rpc_save_league_status_schedule", {
      p_action_id: params.actionId,
      p_mode: params.mode,
      p_target_action: params.targetAction || null,
      p_scheduled_at: params.scheduledAt || null,
      p_admin_name: params.adminName || "Amministratore LCSIM",
    });

    if (error) return { success: false, error: error.message };
    const res = data as { success?: boolean; error?: string } | null;
    if (res && !res.success) {
      return { success: false, error: res.error || "Errore salvataggio pianificazione." };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Errore imprevisto salvataggio pianificazione." };
  }
}

export async function confirmAllTrainings(
  adminName?: string
): Promise<{
  success: boolean;
  confirmed_count?: number;
  total_xp_spent?: number;
  error?: string;
}> {
  try {
    const { data, error } = await supabase.rpc("rpc_admin_confirm_all_trainings", {
      p_admin_name: adminName || "Amministratore LCSIM",
    });

    if (error) return { success: false, error: error.message };
    const res = data as {
      success?: boolean;
      confirmed_count?: number;
      total_xp_spent?: number;
      error?: string;
    } | null;
    if (!res?.success) {
      return { success: false, error: res?.error || "Conferma allenamenti non riuscita." };
    }
    return {
      success: true,
      confirmed_count: res.confirmed_count ?? 0,
      total_xp_spent: res.total_xp_spent ?? 0,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || "Errore conferma allenamenti." };
  }
}
