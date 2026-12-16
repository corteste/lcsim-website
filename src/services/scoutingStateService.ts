import { supabase } from "@/supabaseClient";

export interface ScoutingState {
  isOpen: boolean;        // true = Aperto (spesa gettoni attiva), false = Chiuso (spesa nuovi gettoni bloccata)
  isClosed: boolean;      // true = Chiuso, false = Aperto
  status: "open" | "closed";
  lastRunAt: string | null;
  lastRunBy: string | null;
  updatedAt: string | null;
}

const STORAGE_KEY = "lcsim_scouting_state";

// Default iniziale: CHIUSO
let memoryScoutingState: ScoutingState = {
  isOpen: false,
  isClosed: true,
  status: "closed",
  lastRunAt: null,
  lastRunBy: null,
  updatedAt: null,
};

/**
 * Recupera lo stato attuale del periodo di Scouting da Supabase (con fallback sincrono locale).
 * Se non configurato o al primo avvio, lo stato è CHIUSO (isOpen: false, isClosed: true).
 */
export async function getScoutingState(): Promise<ScoutingState> {
  try {
    const { data, error } = await supabase
      .from("league_automation_state")
      .select("*")
      .eq("id", "scouting_state")
      .maybeSingle();

    if (error || !data) {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const item = JSON.parse(raw);
          if (item) {
            memoryScoutingState = item;
            return item;
          }
        }
      } catch (_) {}

      return memoryScoutingState;
    }

    let isOpen = false;
    if (typeof data.details?.is_open === "boolean") {
      isOpen = data.details.is_open;
    } else if (data.details?.status) {
      isOpen = data.details.status === "open";
    }

    const result: ScoutingState = {
      isOpen,
      isClosed: !isOpen,
      status: isOpen ? "open" : "closed",
      lastRunAt: data.last_run_at || null,
      lastRunBy: data.last_run_by || null,
      updatedAt: data.updated_at || null,
    };

    memoryScoutingState = result;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(result));
    } catch (_) {}

    return result;
  } catch (err) {
    console.warn("getScoutingState error, uso fallback in memoria:", err);
    return memoryScoutingState;
  }
}

/**
 * Aggiorna lo stato del periodo di Scouting (Aperto / Chiuso) - Solo Admin.
 */
export async function setScoutingState(
  isOpen: boolean,
  authorName = "Super Admin"
): Promise<{ success: boolean; state?: ScoutingState; error?: string }> {
  try {
    const nowIso = new Date().toISOString();
    const payload = {
      id: "scouting_state",
      action_name: "Apertura / Chiusura Scouting",
      last_run_at: nowIso,
      last_run_by: authorName,
      details: {
        is_open: isOpen,
        status: isOpen ? "open" : "closed",
        updated_at: nowIso,
        updated_by: authorName,
      },
      updated_at: nowIso,
    };

    const { error } = await supabase
      .from("league_automation_state")
      .upsert(payload, { onConflict: "id" });

    if (error) throw error;

    const nextState: ScoutingState = {
      isOpen,
      isClosed: !isOpen,
      status: isOpen ? "open" : "closed",
      lastRunAt: nowIso,
      lastRunBy: authorName,
      updatedAt: nowIso,
    };

    memoryScoutingState = nextState;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
    } catch (_) {}

    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("lcsim-scouting-state-updated", { detail: nextState })
      );
    }

    return { success: true, state: nextState };
  } catch (err: any) {
    console.error("setScoutingState error:", err);
    return {
      success: false,
      error: err?.message || "Impossibile aggiornare lo stato dello scouting.",
    };
  }
}
