-- ==============================================================================
-- ROLLBACK: 20261221_player_equipment_picker_rpc.sql
-- ==============================================================================

DROP FUNCTION IF EXISTS public.rpc_update_player_kit(
  bigint, text, integer, integer, integer, integer, integer, integer, integer, integer,
  integer, integer, integer, integer, integer, integer, integer, integer
);

DROP FUNCTION IF EXISTS public.rpc_get_equipment_image_codes();

NOTIFY pgrst, 'reload schema';
