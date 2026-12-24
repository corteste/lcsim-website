-- ==============================================================================
-- ROLLBACK: LCSIM - Rimozione RPC rpc_validate_session
-- ==============================================================================

DROP FUNCTION IF EXISTS public.rpc_validate_session(text, text);

NOTIFY pgrst, 'reload schema';
