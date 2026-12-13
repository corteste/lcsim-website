-- ==============================================================================
-- Migrazione: 20261213_player_jersey_history.sql
-- Descrizione: Crea la tabella public.an_player_jersey_history per tracciare lo
--              storico dei numeri di maglia per stagione e squadra di ogni
--              calciatore, con indice composito e policy RLS.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.an_player_jersey_history (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id BIGINT NOT NULL,
  stagione INTEGER NOT NULL,
  team_id TEXT NOT NULL,
  jersey_number INTEGER NOT NULL CHECK (jersey_number >= 0 AND jersey_number <= 99),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (player_id, stagione, team_id, jersey_number)
);

CREATE INDEX IF NOT EXISTS idx_an_player_jersey_history_player_season
  ON public.an_player_jersey_history (player_id, stagione, sort_order);

ALTER TABLE public.an_player_jersey_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read on an_player_jersey_history" ON public.an_player_jersey_history;
CREATE POLICY "Allow public read on an_player_jersey_history"
  ON public.an_player_jersey_history
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Allow write on an_player_jersey_history" ON public.an_player_jersey_history;
CREATE POLICY "Allow write on an_player_jersey_history"
  ON public.an_player_jersey_history
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.an_player_jersey_history TO anon, authenticated;
GRANT ALL ON TABLE public.an_player_jersey_history TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
