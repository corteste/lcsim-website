-- ==============================================================================
-- LCSIM - Correzioni titolari S5 (ACF W4, ALV W13)
-- Conferma utente:
--   - S5 W4 ACF: Zlatko Pavlovic (50391) in campo come DC al posto di 50150
--   - S5 W13 ALV: Anders Lindstrom (50371) titolare come CDC
-- ==============================================================================

UPDATE public.as_player_stat
SET "ID" = 50391,
    "SUB" = false,
    "POS_GIOCATA" = 'DC'
WHERE "STAG" = 5
  AND "WEEK" = 4
  AND "TEAM_ID" = 'ACF'
  AND "ID" = 50150;

UPDATE public.as_player_stat
SET "SUB" = false,
    "POS_GIOCATA" = 'CDC'
WHERE "STAG" = 5
  AND "WEEK" = 13
  AND "TEAM_ID" = 'ALV'
  AND "ID" = 50371;
