import { SUPABASE_STORAGE_URL } from "@/constants/App";

/**
 * Fallback statico dei 186 codici scarpini validi EA FC 25 disponibili su Supabase Storage
 * (`game-templates/images/shoes/{code}.png`), nel caso la RPC di catalogo non risponda.
 */
export const SHOE_CODES_FALLBACK: readonly number[] = [
  0, 2, 3, 16, 17, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 34, 35, 36, 37, 38,
  39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57,
  58, 59, 63, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 81, 82,
  83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 95, 96, 97, 98, 99, 100, 101, 102,
  103, 106, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120,
  130, 131, 132, 133, 134, 135, 136, 137, 138, 142, 159, 160, 161, 162, 163,
  164, 167, 168, 170, 172, 173, 174, 175, 180, 181, 182, 183, 194, 198, 199,
  200, 201, 202, 203, 220, 221, 222, 223, 224, 226, 243, 244, 245, 246, 247,
  248, 249, 302, 307, 308, 309, 310, 311, 312, 313, 314, 315, 316, 319, 320,
  321, 322, 323, 324, 325, 354, 355, 356, 357, 358, 359, 360, 361, 362, 363,
  407, 409, 410, 411, 413, 415, 416, 431, 432, 441, 443, 449, 450, 451, 452,
  453, 464, 465, 466,
];

/**
 * Fallback statico dei 99 codici guanti da portiere disponibili su Supabase Storage
 * (`game-templates/images/gloves/{code}.png`), nel caso la RPC di catalogo non risponda.
 */
export const GK_GLOVE_CODES_FALLBACK: readonly number[] = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22,
  23, 24, 25, 26, 27, 28, 50, 51, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83,
  84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102,
  103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117,
  118, 119, 120, 121, 122, 123, 124, 125, 126, 127, 128, 129, 131, 132, 133,
  134, 135, 136, 137, 138, 139, 140, 141, 142,
];

export function getShoeImageUrl(code: number | null | undefined): string | null {
  if (code === null || code === undefined) return null;
  const num = Number(code);
  if (!Number.isFinite(num) || num < 0) return null;
  return `${SUPABASE_STORAGE_URL}/images/shoes/${num}.png`;
}

export function getGloveImageUrl(code: number | null | undefined): string | null {
  if (code === null || code === undefined) return null;
  const num = Number(code);
  if (!Number.isFinite(num) || num <= 0) return null;
  return `${SUPABASE_STORAGE_URL}/images/gloves/${num}.png`;
}
