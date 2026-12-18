-- ==============================================================================
-- LCSIM - Rollback aggiunta colonna coach_notes su an_team_tactic
-- ==============================================================================

ALTER TABLE public.an_team_tactic
    DROP COLUMN IF EXISTS coach_notes;

NOTIFY pgrst, 'reload schema';
