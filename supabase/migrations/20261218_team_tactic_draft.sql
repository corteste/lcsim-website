-- ==============================================================================
-- LCSIM - Aggiunta colonna draft_tactic su an_team_tactic
-- Salva la bozza di formazione separata dalla formazione ufficiale valida
-- ==============================================================================

ALTER TABLE public.an_team_tactic
    ADD COLUMN IF NOT EXISTS draft_tactic JSONB DEFAULT NULL;

NOTIFY pgrst, 'reload schema';
