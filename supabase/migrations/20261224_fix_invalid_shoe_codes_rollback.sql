-- ==============================================================================
-- ROLLBACK: Ripristina public.rpc_get_equipment_image_codes() senza filtro EA FC 25
-- Nota: la rimappatura dei codici scarpino in public.an_player e public.ea_player_db
-- non è distruttiva (sostituisce codici non validi con codici validi FC 25).
-- Eventuale ripristino dei valori precedenti richiede un restore da backup DB.
-- ==============================================================================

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
