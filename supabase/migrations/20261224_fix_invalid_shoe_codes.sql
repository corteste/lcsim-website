-- ==============================================================================
-- LCSIM - Fix codici scarpini non validi EA FC 25
-- 1. Rimappa i 47 codici scarpino non presenti in EA FC 25 su public.an_player
--    e public.ea_player_db ai corrispondenti modelli validi FC 25 (presenti su Storage)
-- 2. Limita public.rpc_get_equipment_image_codes() ai 215 codici validi EA FC 25
--    (186 attualmente disponibili come PNG su Supabase Storage)
-- ==============================================================================

-- 1a. Rimappatura scarpini su public.an_player
WITH mapping(old_code, new_code) AS (
  VALUES
    (1, 3),
    (8, 49),
    (15, 55),
    (18, 174),
    (30, 28),
    (31, 95),
    (32, 77),
    (33, 27),
    (60, 194),
    (61, 134),
    (62, 135),
    (64, 108),
    (80, 21),
    (104, 112),
    (139, 81),
    (140, 119),
    (141, 248),
    (143, 52),
    (145, 199),
    (148, 88),
    (149, 243),
    (157, 43),
    (158, 0),
    (169, 82),
    (171, 201),
    (176, 26),
    (178, 162),
    (184, 42),
    (187, 138),
    (189, 181),
    (191, 198),
    (195, 247),
    (205, 73),
    (207, 72),
    (217, 106),
    (218, 109),
    (219, 247),
    (227, 39),
    (230, 324),
    (235, 42),
    (237, 200),
    (240, 89),
    (242, 102),
    (251, 54),
    (255, 249),
    (301, 361),
    (336, 118)
)
UPDATE public.an_player p
SET "Shoe" = m.new_code
FROM mapping m
WHERE p."Shoe" = m.old_code;

-- 1b. Rimappatura scarpini su public.ea_player_db (include eventuali record non collegati)
WITH mapping(old_code, new_code) AS (
  VALUES
    (1, 3),
    (8, 49),
    (15, 55),
    (18, 174),
    (30, 28),
    (31, 95),
    (32, 77),
    (33, 27),
    (60, 194),
    (61, 134),
    (62, 135),
    (64, 108),
    (80, 21),
    (104, 112),
    (139, 81),
    (140, 119),
    (141, 248),
    (143, 52),
    (145, 199),
    (148, 88),
    (149, 243),
    (157, 43),
    (158, 0),
    (169, 82),
    (171, 201),
    (176, 26),
    (178, 162),
    (184, 42),
    (187, 138),
    (189, 181),
    (191, 198),
    (195, 247),
    (205, 73),
    (207, 72),
    (217, 106),
    (218, 109),
    (219, 247),
    (227, 39),
    (230, 324),
    (235, 42),
    (237, 200),
    (240, 89),
    (242, 102),
    (251, 54),
    (255, 249),
    (301, 361),
    (336, 118)
)
UPDATE public.ea_player_db e
SET shoetypecode = m.new_code
FROM mapping m
WHERE e.shoetypecode = m.old_code;

-- 2. Restringe il catalogo scarpini RPC ai 215 codici validi EA FC 25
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
      ),
      '[]'::jsonb
    )
  );
$function$;

NOTIFY pgrst, 'reload schema';
