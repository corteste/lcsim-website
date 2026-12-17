import { supabase } from "@/supabaseClient";
import { SUPABASE_STORAGE_URL } from "@/constants/App";

export const PLAYER_FALLBACK_URL = `${SUPABASE_STORAGE_URL}/images/players/MConti.png`;

const STORAGE_KEY = "lcsim_player_image_ids_v1";
const CACHE_TTL_MS = 60 * 60 * 1000;

let existingIds: Set<number> | null = null;
let cacheFetchedAt = 0;
const knownMissingIds = new Set<number>();
let hasFailed = false;
let inFlightPromise: Promise<Set<number> | null> | null = null;
const listeners = new Set<() => void>();

// Hydrate synchronously from localStorage when available
try {
  if (typeof window !== "undefined" && window.localStorage) {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { ids?: unknown; fetchedAt?: unknown };
      if (
        Array.isArray(parsed?.ids) &&
        typeof parsed?.fetchedAt === "number" &&
        Number.isFinite(parsed.fetchedAt)
      ) {
        const hydrated = new Set<number>();
        for (const item of parsed.ids) {
          const num = Number(item);
          if (Number.isFinite(num) && num > 0) {
            hydrated.add(num);
          }
        }
        existingIds = hydrated;
        cacheFetchedAt = parsed.fetchedAt;
      }
    }
  }
} catch {
  // Ignore storage access or parse errors (e.g. private browsing)
}

function notifyListeners(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Isolate listener errors
    }
  }
}

function setsDiffer(a: Set<number> | null, b: Set<number>): boolean {
  if (a === null) return true;
  if (a.size !== b.size) return true;
  for (const id of b) {
    if (!a.has(id)) return true;
  }
  return false;
}

/**
 * Subscribe to manifest load/update notifications.
 */
export function subscribePlayerImageManifest(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Preload the manifest of player IDs that have a portrait PNG in Supabase Storage.
 * Deduplicates concurrent calls and caches in memory + localStorage for 60 minutes.
 */
export function preloadPlayerImageIds(force = false): Promise<Set<number> | null> {
  if (!force && existingIds !== null && Date.now() - cacheFetchedAt < CACHE_TTL_MS) {
    return Promise.resolve(existingIds);
  }

  if (inFlightPromise) {
    return inFlightPromise;
  }

  inFlightPromise = (async () => {
    try {
      const { data, error } = await supabase.rpc("rpc_get_player_image_ids");
      if (!error && Array.isArray(data)) {
        const nextSet = new Set<number>();
        for (const item of data) {
          const num = Number(item);
          if (Number.isFinite(num) && num > 0) {
            nextSet.add(num);
          }
        }

        const wasNull = existingIds === null;
        const changed = setsDiffer(existingIds, nextSet);
        existingIds = nextSet;
        cacheFetchedAt = Date.now();
        hasFailed = false;

        try {
          if (typeof window !== "undefined" && window.localStorage) {
            window.localStorage.setItem(
              STORAGE_KEY,
              JSON.stringify({ ids: Array.from(nextSet), fetchedAt: cacheFetchedAt })
            );
          }
        } catch {
          // Ignore storage quota / privacy errors
        }

        if (wasNull || changed) {
          notifyListeners();
        }
        return existingIds;
      }

      const wasNull = existingIds === null;
      hasFailed = true;
      if (wasNull) {
        notifyListeners();
      }
      return existingIds;
    } catch {
      const wasNull = existingIds === null;
      hasFailed = true;
      if (wasNull) {
        notifyListeners();
      }
      return existingIds;
    } finally {
      inFlightPromise = null;
    }
  })();

  return inFlightPromise;
}

/**
 * Record an ID as missing so subsequent lookups resolve immediately to fallback.
 */
export function markPlayerImageMissing(id: number | string | null | undefined): void {
  const numId = Number(id);
  if (Number.isFinite(numId) && numId > 0) {
    knownMissingIds.add(numId);
  }
}

/**
 * Resolve a player portrait URL without triggering Storage 400 requests for missing photos.
 */
export function resolvePlayerImageUrl(id: number | string | null | undefined): string {
  const numId = Number(id);
  if (!Number.isFinite(numId) || numId <= 0) {
    return PLAYER_FALLBACK_URL;
  }

  if (knownMissingIds.has(numId)) {
    return PLAYER_FALLBACK_URL;
  }

  if (existingIds !== null) {
    return existingIds.has(numId)
      ? `${SUPABASE_STORAGE_URL}/images/players/p${numId}.png`
      : PLAYER_FALLBACK_URL;
  }

  if (!hasFailed) {
    void preloadPlayerImageIds();
    return PLAYER_FALLBACK_URL;
  }

  return `${SUPABASE_STORAGE_URL}/images/players/p${numId}.png`;
}
