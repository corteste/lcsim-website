import { supabase } from "@/supabaseClient";
import {
  GK_GLOVE_CODES_FALLBACK,
  SHOE_CODES_FALLBACK,
} from "@/constants/equipmentCatalog";

export interface EquipmentCatalogCodes {
  shoes: number[];
  gloves: number[];
}

export interface UpdatePlayerKitParams {
  playerId: number;
  actingUsername: string;
  NumeroMaglia: number | null;
  JerseyStyle: number;
  JerseyFit: number;
  SleeveLength: number;
  SeasonalJersey: number;
  SockLength: number;
  Shoe: number;
  GKGloves: number;
  Accessory1: number;
  Colour: number;
  Accessory2: number;
  Colour_1: number;
  Accessory3: number;
  Colour_2: number;
  Accessory4: number;
  Colour_3: number;
}

function normalizeCodeList(raw: unknown, fallback: readonly number[]): number[] {
  if (!Array.isArray(raw) || raw.length === 0) return [...fallback];
  const parsed = raw
    .map((v) => Number(v))
    .filter((n) => Number.isFinite(n) && n >= 0);
  if (parsed.length === 0) return [...fallback];
  return Array.from(new Set(parsed)).sort((a, b) => a - b);
}

/**
 * Carica dinamicamente da Supabase Storage (via RPC) i codici PNG disponibili per scarpini e guanti.
 * Usa le liste statiche come fallback garantito in caso di errore di rete o risposta vuota.
 */
export async function fetchEquipmentImageCodes(): Promise<EquipmentCatalogCodes> {
  try {
    const { data, error } = await supabase.rpc("rpc_get_equipment_image_codes");
    if (error || !data || typeof data !== "object") {
      if (error) {
        console.warn("Fallback catalogo scarpini/guanti (errore RPC):", error);
      }
      return {
        shoes: [...SHOE_CODES_FALLBACK],
        gloves: [...GK_GLOVE_CODES_FALLBACK],
      };
    }

    const payload = data as { shoes?: unknown; gloves?: unknown };
    return {
      shoes: normalizeCodeList(payload.shoes, SHOE_CODES_FALLBACK),
      gloves: normalizeCodeList(payload.gloves, GK_GLOVE_CODES_FALLBACK).filter(
        (code) => code > 0
      ),
    };
  } catch (err) {
    console.warn("Fallback catalogo scarpini/guanti (eccezione):", err);
    return {
      shoes: [...SHOE_CODES_FALLBACK],
      gloves: [...GK_GLOVE_CODES_FALLBACK],
    };
  }
}

/**
 * Aggiorna numero di maglia, divisa, scarpini, guanti e accessori tramite RPC backend sicura,
 * con verifica permessi, controllo univocità maglia, blocco guanti per non-POR e sync su `ea_player_db`.
 */
export async function updatePlayerKit(
  params: UpdatePlayerKitParams
): Promise<{ success: boolean; error?: string }> {
  try {
    const { data, error } = await supabase.rpc("rpc_update_player_kit", {
      p_player_id: Number(params.playerId),
      p_acting_username: params.actingUsername,
      p_numero_maglia: params.NumeroMaglia,
      p_jersey_style: Number(params.JerseyStyle) || 0,
      p_jersey_fit: Number(params.JerseyFit) || 0,
      p_sleeve_length: Number(params.SleeveLength) || 0,
      p_seasonal_jersey: Number(params.SeasonalJersey) || 0,
      p_sock_length: Number(params.SockLength) || 0,
      p_shoe: Number(params.Shoe) || 0,
      p_gk_gloves: Number(params.GKGloves) || 0,
      p_accessory1: Number(params.Accessory1) || 0,
      p_colour: Number(params.Colour) || 0,
      p_accessory2: Number(params.Accessory2) || 0,
      p_colour_1: Number(params.Colour_1) || 0,
      p_accessory3: Number(params.Accessory3) || 0,
      p_colour_2: Number(params.Colour_2) || 0,
      p_accessory4: Number(params.Accessory4) || 0,
      p_colour_3: Number(params.Colour_3) || 0,
    });

    if (error) {
      return { success: false, error: error.message };
    }

    const res = data as { success?: boolean; error?: string } | null;
    if (!res?.success) {
      return {
        success: false,
        error: res?.error || "Salvataggio kit non riuscito.",
      };
    }

    return { success: true };
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : "Errore imprevisto durante il salvataggio.";
    return { success: false, error: msg };
  }
}
