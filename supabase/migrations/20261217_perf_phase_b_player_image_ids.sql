-- =============================================================================
-- Migration: Phase B (Option 3A) - Player Image Manifest RPC
-- Returns array of player IDs that actually have a portrait PNG in Storage
-- (`game-templates/images/players/p<ID>.png`), eliminating Storage 400 floods.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.rpc_get_player_image_ids()
 RETURNS integer[]
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public', 'storage'
AS $function$
  SELECT COALESCE(
    array_agg((regexp_match(name, '^images/players/p([0-9]+)\.png$'))[1]::integer ORDER BY name),
    ARRAY[]::integer[]
  )
  FROM storage.objects
  WHERE bucket_id = 'game-templates'
    AND name ~ '^images/players/p[0-9]+\.png$';
$function$;

REVOKE ALL ON FUNCTION public.rpc_get_player_image_ids() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_get_player_image_ids() TO anon, authenticated, service_role;
