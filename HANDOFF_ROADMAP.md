# LCSIM - Funzioni e correzioni del sito: handoff per Antigravity

Versione del 14 dicembre 2026, riordinata per fasi di sviluppo.

## 0. Come leggere questo documento

- Sviluppare le fasi 1-7 nell'ordine indicato, verificando ogni fase prima di passare alla successiva.
- Le voci in fondo ("Da non sviluppare per ora") non fanno parte delle fasi. Predisporre il codice solo dove indicato.
- In caso di dubbi, chiedere prima di decidere.

## Regole generali

1. **Costo zero**, comprese le funzioni AI (wiki, notizie).
2. **Permessi nel database e nel backend**, non solo nell'interfaccia: ogni manager modifica solo ciò che è suo.
3. **Nessuna informazione privata esposta:** attributi nascosti dei rookie, scouting altrui, tattiche private, formazioni prima di mercoledì alle 23:59.
4. **Continuità storica:** Sporting Karalis = AS Karalis = Hellas Vinello. FC Karalis (già Poppo FC) è una squadra diversa, defunta dopo la S4.

## Fase 1 - Correzioni
### 1.1 Lega/statistiche (Completato)
- Oggi mostra le statistiche della S9.
- Deve leggere la stagione corrente (oggi S11), senza numero di stagione scritto fisso. Proposta: menu per consultare le stagioni passate.
- Finché la S11 non ha partite, mostrare la tabella vuota.
- **Stato:** implementato tramite `fetchCurrentSeasonInfo()` in `src/services/seasonService.ts` (stagione corrente dinamica dal DB senza numeri fissi), aggiornati `src/pages/Statistiche.tsx` (tabella vuota con link all'Archivio se la stagione corrente non ha partite) e `src/components/stats/TotwPitch.tsx` (stagioni dinamiche senza fallback fisso).

### 1.2 Archivio stagioni (Completato)
- Titolari, sostituti e posizioni in campo sono sbagliati: la pagina è stata creata prima del caricamento dei titolari.
- Ogni partita deve mostrare la propria formazione, con le posizioni indicate nei dati caricati.
- Se per i sostituti mancano dati diretti, proposta: ricavare i subentrati dalle statistiche della partita.
- **Stato:** importati su `public.as_player_stat` titolari (`SUB = false`) e ruoli giocati (`POS_GIOCATA`) per S1–S10 dal foglio Excel storico (11.803 / 11.814 match-giocatore abbinati dopo correzioni S5 W4 ACF e S5 W13 ALV; S6–S10 al 100%, 11 disallineamenti minori residui nelle S1–S5 con 10 titolari abbinati; restanti giocatori marcati `SUB = true, POS_GIOCATA = 'SOS'`, 0 valori nulli). Salvati migrazione e rollback in `supabase/migrations/20261218_import_historical_starters_s1_s10*.sql` e `supabase/migrations/20261218_fix_s5_starters_acf_alv*.sql`. Aggiornato `src/components/schedule/SeasonCalendarBoard.tsx` con badge modulo ricavato (`Modulo ...`), posizionamento simmetrico per ruoli di fascia duplicati, tooltip basato su `POS_GIOCATA` effettivo (con gestione sicura di valori nulli) e badge eventi (`gol`, `assist`, `cartellini`) per i subentrati in panchina.
- **Punto aperto:** riconciliare gli 11 ID titolari mancanti/disallineati residui nelle S1–S5 tra `Titolari_LCSIM.xlsx` e `public.as_player_stat` (`S5 W12/W13 BLA 50242`, `S4 W9 APD 50315`, `S3 W5 ACD 50140`, `S3 W10 VFC 50229`, `S2 W2 PAN 50249`, `S2 W5 PAN 50018`, `S2 W9 ACD 50079`, `S2 W10 PRO 50007`, `S2 W13 PRO 50120`, `S1 W3 GAP 50090`).

### 1.4 Gestione squadra
- Con modifiche non salvate, popup "Attenzione! Modifiche non salvate" con i pulsanti "Salva ed esci" ed "Esci senza salvare". Proposta: aggiungere "Annulla".
- Alla chiusura di scheda o browser è possibile solo l'avviso standard del browser.
- Segnalare tutti i campi incompleti, con lo stesso tipo di indicazione già prevista nel sito.

## Fase 2

### 2.1 Elo
- Classifica attuale e grafico storico di ogni squadra, ricalcolo dopo ogni partita.
- K 30; vantaggio casa 80 punti (non in campo neutro); peso 1,5 per i playoff in corsa per il titolo; tabellone sconfitti come la regular season; debuttanti a 1500.
- Moltiplicatore per scarto: 0-1 gol = 1; 2 = 1,5; 3 = 1,75; 4 o più = (11 + scarto)/8.
- I punteggi passano da una stagione all'altra. Riferimento: `Elo_LCSIM_v2.xlsx`.

### 2.2 Calendario col meteo (Completato)
- Lunedì alle 23:59 il sito legge il meteo reale della città dello stadio e lo converte in una delle opzioni del gioco.
- Campo neutro: Venezia (Castrocaro per la Supercoppa al Mazo Memorial).
- Il meteo compare nel calendario; l'amministratore lo imposta quando registra la partita.
- Proposta: inserimento manuale se il servizio non risponde.
- **Stato:** implementato tramite Open-Meteo + Supabase Edge Function `fetch-match-weather` + `pg_cron` (`lcsim-fetch-match-weather-monday`), con opzioni personalizzate per stadio e previsione per data/ora effettiva della partita (commit `70f8c63`, esteso per Castrocaro/Mazo Memorial nel commit `7823ce5`).

### 2.3 Organigrammi
- Caricare quelli attuali; poi ogni manager modifica solo il proprio.
- La lista dei ruoli (27) deve restare modificabile dall'amministratore: va ancora discussa.
- Correggere la confusione tra proprietario ed altri ruoli, specie nelle dichiarazioni di conferenza stampa: l'utente deve pubblicare solo con il suo nome e cognome
- Associare nomi di giocatori passati a ruoli negli organigrammi

## Fase 3 - Storia e archivio

### 3.1 Serie B (LCSIM 2)
- Sezione completa: sei squadre e rose, calendario di 10 giornate e finale, classifica, tabellini.
- Statistiche come nella lega maggiore, senza XP, visibili anche nella scheda del rookie. Attributi sempre nascosti.

### 3.2 Rigori
- Importare il foglio con tutti i gol su rigore della storia (solo i segnati).
- Indicare "(rig.)" nel tabellino; in schede e classifiche, gol totali di cui su rigore.
- Registrare il dato per ogni nuova partita.

### 3.3 Sezione allenatori
- Ogni allenatore ha un ID e una scheda cliccabile, come i giocatori.
- Ogni partita è assegnata a chi era in carica in quella data.
- Gli ex giocatori hanno le due schede collegate.
- La scheda mostra squadre e date, panchine, vittorie-pareggi-sconfitte, punti a partita, gol fatti e subiti, trofei.
- Prima dell'importazione, aggiungere il cambio Alvarez-Puddu (novembre 2024), che manca nella tabella.

### 3.4 Record di squadra (menu di squadra)
Ispirazione: Wikipedia e Football Manager.

- **Squadra:** palmarès; vittoria e sconfitta più larghe; partita con più gol; serie di vittorie, imbattibilità e sconfitte; miglior stagione, più gol fatti e meno subiti (in media a partita, perché i formati cambiano).
- **Giocatori, partita:** gol, assist, voto, parate.
- **Giocatori, stagione:** gol, assist, presenze, media voto, porte inviolate.
- **Giocatori, carriera:** top 10 per presenze, gol, assist, porte inviolate.
- **Età:** più giovane e più vecchio a giocare e a segnare.

Ogni record mostra detentore, stagione ed eventualmente la partita; nomi e partite sono cliccabili. Per i giocatori conta solo quanto fatto con quella squadra. Mostrare solo record calcolabili dai dati registrati.

### 3.5 Record di lega
Stesse categorie estese a tutta la lega, per giocatori e squadre, in una pagina "Record" dentro Lega.

## Fase 4 - Allenatore AI (blocco unico)

Tutto quello che riguarda l'assistente si sviluppa insieme. La specifica completa è in `allenatore-ai-specifica.md`; l'ordine indicato qui prevale.

### 4.1 Funzioni
- **Base:** chat, carattere, morale, taccuino, licenziamento e scelta del sostituto, giocatori citati sempre cliccabili.
- **In stagione:** analisi pre-partita, report post-partita, avvisi per titolare squalificato e formazione non consegnata, scenari su richiesta.
- **Offseason:** rapporto iniziale, spesa XP con pulsante "applica", tagli, analisi pre-draft, mercato.
- **Escluso per ora:** scouting dell'allenatore (predisporre il modulo) e suggerimenti in diretta durante il draft.

### 4.2 Rinvio del ritiro (usato anche dalla spesa XP)
- Sulla scheda del giocatore di 34 anni, pulsante "Convincilo a rimandare il ritiro", solo per il suo manager.
- Costa 250 XP, con conferma. Vale un anno, poi il ritiro è irrevocabile.
- Disattivato senza XP sufficienti.

## Fase 5 - Scommesse e wiki

### 5.1 Quote
- Primo passo: 1X2 basato sull'Elo. Serve un modello per la probabilità del pareggio, che l'Elo da solo non fornisce.
- L'FPI si aggiungerà quando pronto; le quote che usano i titolari vanno calcolate solo dopo mercoledì alle 23:59.

### 5.2 Scommesse
- Le puntate chiudono mercoledì alle 23:59, con la scadenza delle formazioni; le partite si registrano dopo.
- Crediti virtuali: non si comprano, non si convertono in nulla di reale, non danno vantaggi.
- 1000 crediti iniziali e una ricarica di 500 a metà stagione.
- Si può scommettere sulle partite della propria squadra, ma **mai contro**: ammessi solo esiti che escludono la sua sconfitta.
- In seguito: doppia chance (1X, X2, 12) e over/under; l'over/under richiede un modello sui gol.

### 5.3 Wiki autoscrivente
- Pagine per stagione (partendo dalle S1-S10 già scritte), per squadra e una pagina generale sui rookie.
- Testi narrativi aggiornati da un'AI, pubblicati in automatico.
- Storico delle modifiche con ripristino di una versione precedente. Le correzioni manuali non vanno sovrascritte.
- Tono enciclopedico, passato prossimo, come un campionato reale: nessun riferimento a simulazione, EAFC o XP.
- Solo fatti presenti nei dati.

## Fase 6

### 6.1 Form di fine stagione
- Un unico form per premi individuali e Hall of Fame; tutti i presidenti devono votare, e si invia solo se completo.
- Proposta: l'amministratore vede chi non ha ancora votato.
- Premi: scelta tra 5 opzioni selezionate dall'amministratore.

### 6.2 Regolamento candidature Hall of Fame
- Ogni presidente/squadra può candidare un giocatore per stagione, di qualunque squadra.
- I commissari, se concordano, possono candidarne uno per stagione.
- Solo giocatori ritirati o che hanno annunciato il ritiro alla fine della stagione attuale.
- Un giocatore può essere candidato solo in due stagioni; le candidature successive vengono rifiutate.
- Il candidato entra nel Form di Fine Stagione. Serve almeno il 70% di voti positivi dei presidenti.

## Fase 7

### 7.1 Notizie mock draft
- Articoli pubblicati in automatico nelle notizie: dopo i tagli, dopo la fine di LCSIM 2, alla vigilia del draft.
- Fonti: stelle, combine, statistiche LCSIM 2, rose e bisogni. Mai attributi nascosti o scouting dei manager.

## Da non sviluppare per ora

| Voce | Stato |
| --- | --- |
| Statistiche avanzate dalla S11 | Sospesa: da discutere con l'admin del sito |
| Pagina "gare" dei premi individuali | Aspetta un FPI pronto e funzionante |
| FPI 2.0 | Da progettare |
| Nuovo scouting / osservazione | In discussione con i partecipanti |
| Dev Trait (XP x1,0 / x1,1 / x1,2; fisso in carriera; tutti i giocatori attuali "normale") | Da ridiscutere |
| Potenziale dinamico, cap sui singoli attributi, gems | Da progettare insieme al Dev Trait |
| Rookie ATH (senza ruolo fisso) | Bassa priorità, prima va discusso |
| Rookie con ruolo doppio (primario e secondario) | Bassa priorità, prima va discusso |
| Psicologo dello sport (-1 emotion) | Sospeso |
| Infortuni (attivati nel gioco, dettagli generati dal sito) | Per ultimi |
| Giocatori non presenti nel gioco e miniface | Bassa priorità |
| Dichiarazioni del restante organigramma in conferenza stampa generate dall'AI | Bassa priorità |

Da verificare quando si riprende la voce "Giocatori non presenti nel gioco": se i ritirati sono nel database che automatizza l'invecchiamento.

## Materiali da allegare

- `allenatore-ai-specifica.md`
- Organigrammi attuali
- Foglio dei rigori
- `Elo_LCSIM_v2.xlsx`
- Tabella allenatori
- Elenco delle opzioni meteo di EAFC e città di ogni stadio *(già ricevuto e configurato nel punto 2.2)*
- Pagine wiki S1-S10
