-- ==============================================================================
-- LCSIM - Fix codici guanti da portiere non validi EA FC 25
-- 1. Rimappa i 4 codici guanto non presenti in EA FC 25 su public.an_player
--    e public.ea_player_db ai corrispondenti modelli validi FC 25 (presenti su Storage)
-- 2. Limita public.rpc_get_equipment_image_codes() ai 79 codici guanto validi EA FC 25
--    mantenendo invariata la whitelist dei 215 codici scarpini
-- ==============================================================================

-- 1a. Rimappatura guanti su public.an_player
WITH mapping(old_code, new_code) AS (
  VALUES
    (63, 1),
    (64, 99),
    (70, 73),
    (111, 18)
)
UPDATE public.an_player p
SET "GKGloves" = m.new_code
FROM mapping m
WHERE p."GKGloves" = m.old_code;

-- 1b. Rimappatura guanti su public.ea_player_db
WITH mapping(old_code, new_code) AS (
  VALUES
    (63, 1),
    (64, 99),
    (70, 73),
    (111, 18)
)
UPDATE public.ea_player_db e
SET gkglovetypecode = m.new_code
FROM mapping m
WHERE e.gkglovetypecode = m.old_code;

-- 2. Restringe il catalogo scarpini (215) e guanti (79) RPC ai codici validi EA FC 25
CREATE OR REPLACE FUNCTION public.rpc_get_equipment_image_codes()
RETURNS jsonb
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'storage'
AS $function$
  SELECT jsonb_build_object(
    'shoes', COALESCE(
      (
        SELECT jsonb_agg(code ORDER BY code)
        FROM (
          SELECT (regexp_match(name, '^images/shoes/([0-9]+)\.png$'))[1]::integer AS code
          FROM storage.objects
          WHERE bucket_id = 'game-templates'
            AND name ~ '^images/shoes/[0-9]+\.png$'
        ) s
        WHERE s.code = ANY(ARRAY[
          0, 2, 3, 16, 17, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 34, 35, 36, 37, 38, 39, 40, 41, 42,
          43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 63, 66, 67, 68, 69, 70, 71,
          72, 73, 74, 75, 76, 77, 78, 79, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 95, 96, 97,
          98, 99, 100, 101, 102, 103, 106, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120,
          121, 122, 123, 124, 125, 126, 127, 128, 130, 131, 132, 133, 134, 135, 136, 137, 138, 142, 159, 160,
          161, 162, 163, 164, 167, 168, 170, 172, 173, 174, 175, 180, 181, 182, 183, 194, 198, 199, 200, 201,
          202, 203, 220, 221, 222, 223, 224, 226, 243, 244, 245, 246, 247, 248, 249, 250, 252, 254, 302, 307,
          308, 309, 310, 311, 312, 313, 314, 315, 316, 319, 320, 321, 322, 323, 324, 325, 354, 355, 356, 357,
          358, 359, 360, 361, 362, 363, 364, 365, 366, 367, 368, 369, 370, 371, 378, 379, 380, 381, 382, 383,
          384, 385, 389, 407, 409, 410, 411, 413, 415, 416, 431, 432, 439, 441, 443, 449, 450, 451, 452, 453,
          464, 465, 466
        ])
      ),
      '[]'::jsonb
    ),
    'gloves', COALESCE(
      (
        SELECT jsonb_agg(code ORDER BY code)
        FROM (
          SELECT (regexp_match(name, '^images/gloves/([0-9]+)\.png$'))[1]::integer AS code
          FROM storage.objects
          WHERE bucket_id = 'game-templates'
            AND name ~ '^images/gloves/[0-9]+\.png$'
        ) g
        WHERE g.code = ANY(ARRAY[
          1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26,
          27, 28, 50, 51, 73, 74, 75, 76, 77, 78, 79, 80, 82, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94,
          95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 116, 124, 125, 126, 127, 128, 129, 131, 132, 133,
          134, 135, 136, 137, 138, 139, 140, 141, 142
        ])
      ),
      '[]'::jsonb
    )
  );
$function$;

NOTIFY pgrst, 'reload schema';
