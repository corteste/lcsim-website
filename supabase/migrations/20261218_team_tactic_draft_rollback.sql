-- ==============================================================================
-- LCSIM - Rollback aggiunta colonna draft_tactic su an_team_tactic
-- ==============================================================================

ALTER TABLE public.an_team_tactic
    DROP COLUMN IF EXISTS draft_tactic;

NOTIFY pgrst, 'reload schema';
