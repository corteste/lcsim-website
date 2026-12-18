-- ==============================================================================
-- LCSIM - Aggiunta colonna coach_notes su an_team_tactic
-- Salva gli appunti tattici multipli dell'allenatore come array JSONB
-- ==============================================================================

ALTER TABLE public.an_team_tactic
    ADD COLUMN IF NOT EXISTS coach_notes JSONB NOT NULL DEFAULT '[]'::jsonb;

NOTIFY pgrst, 'reload schema';
