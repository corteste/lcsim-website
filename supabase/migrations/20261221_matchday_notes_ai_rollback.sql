-- ==============================================================================
-- ROLLBACK: 20261221_matchday_notes_ai.sql
-- ==============================================================================

DROP FUNCTION IF EXISTS public.rpc_upsert_matchday_notes_ai(
  integer, integer, text, text, text, jsonb, text, text, text
);

DROP FUNCTION IF EXISTS public.rpc_get_matchday_notes_ai(
  integer, integer, text, text, text
);

DROP TABLE IF EXISTS public.matchday_notes_ai;

NOTIFY pgrst, 'reload schema';
