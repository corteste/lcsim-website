-- ==============================================================================
-- LCSIM - Rollback importazione storica titolari e POS_GIOCATA (Stagioni 1-10)
-- ==============================================================================

UPDATE public.as_player_stat
SET "POS_GIOCATA" = NULL,
    "SUB" = true
WHERE "STAG" BETWEEN 1 AND 10;

WITH ranked_players AS (
  SELECT
    s.ctid AS row_id,
    ROW_NUMBER() OVER (
      PARTITION BY s."STAG", s."WEEK", s."TEAM_ID"
      ORDER BY
        CASE WHEN pl."Posiz" = 'POR' THEN 1 ELSE 0 END DESC,
        COALESCE(s."MINUTI", 0) DESC,
        s.ctid ASC
    ) AS rn
  FROM public.as_player_stat s
  LEFT JOIN public.an_player pl ON s."ID" = pl."ID"
  WHERE s."STAG" BETWEEN 1 AND 10
    AND COALESCE(s."MINUTI", 0) > 0
)
UPDATE public.as_player_stat target
SET "SUB" = false
FROM ranked_players rp
WHERE target.ctid = rp.row_id
  AND rp.rn <= 11;
