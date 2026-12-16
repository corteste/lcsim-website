-- Rollback: Inizializzazione stato Apertura / Chiusura Scouting
-- Rimuove la riga di stato per lo Scouting da league_automation_state

DELETE FROM public.league_automation_state
WHERE id = 'scouting_state';
