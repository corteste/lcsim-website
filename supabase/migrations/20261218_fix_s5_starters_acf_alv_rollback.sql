-- ==============================================================================
-- LCSIM - Rollback correzioni titolari S5 (ACF W4, ALV W13)
-- ==============================================================================

UPDATE public.as_player_stat
SET "ID" = 50150,
    "SUB" = true,
    "POS_GIOCATA" = 'SOS'
WHERE "STAG" = 5
  AND "WEEK" = 4
  AND "TEAM_ID" = 'ACF'
  AND "ID" = 50391;

UPDATE public.as_player_stat
SET "SUB" = true,
    "POS_GIOCATA" = 'SOS'
WHERE "STAG" = 5
  AND "WEEK" = 13
  AND "TEAM_ID" = 'ALV'
  AND "ID" = 50371;
