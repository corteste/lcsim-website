# LCSIM - Funzioni e correzioni del sito: handoff per Antigravity

Versione del 14 dicembre 2026, riordinata per fasi di sviluppo.

## 0. Come leggere questo documento

- Sviluppare le fasi 1-7 nell'ordine indicato, verificando ogni fase prima di passare alla successiva.
- Le voci in fondo ("Da non sviluppare per ora") non fanno parte delle fasi. Predisporre il codice solo dove indicato.
- In caso di dubbi, chiedere prima di decidere.
- **Aggiornamento del 19 dicembre 2026:** in fondo al documento è presente la sezione [Addendum (19 dicembre 2026)](#addendum-19-dicembre-2026) con le priorità immediate (1. Scarpe e guanti entro il 24 dicembre 2026; 2. Matchday notes entro la prima giornata; 3. Quote e scommesse con schedina e board commentatori entro la prima giornata; 4. Correzioni; 5. Visualizzazione di dati già presenti; 6. Abbigliamento degli allenatori).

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
- **Nota (Addendum 19 dicembre 2026):** dove in conflitto, prevalgono le modifiche indicate nell'[Addendum](#6-scommesse-modifiche-al-primo-handoff) (sezioni 6 e 7: chiusura puntate ogni lunedì alle 21:15, divieto di scommessa per l'amministratore, schedina multipla e blocco per i commentatori assegnati alla partita).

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

---

## Addendum (19 dicembre 2026)

Questo documento si aggiunge a "LCSIM - Funzioni e correzioni del sito: handoff per Antigravity" e non lo sostituisce. Valgono le stesse regole generali: costo zero, permessi applicati dal database e dal backend, nessuna informazione privata esposta.

### Priorità e ordine di sviluppo

1. **Scarpe e guanti** (sezione 5): scadenza 24 dicembre 2026.
2. **Matchday notes** (sezione 3): entro la prima giornata.
3. **Quote e scommesse**, con la schedina (sezione 6) e la board dei commentatori (sezione 7): entro la prima giornata. Il sistema di quote è descritto nel primo handoff, 5.1 e 5.2.
4. **Correzioni** (sezione 1), verificandole una per una.
5. **Visualizzazione di dati già presenti** (sezione 2).
6. **Abbigliamento degli allenatori** (sezione 4).

### 1. Correzioni

#### 1.1 Conto alla rovescia: font di "CHIUSE"
- Sotto il logo LCSIM, in ogni pagina, c'è il conto alla rovescia per la consegna delle formazioni.
- Alla scadenza compare la parola "CHIUSE", che ha un font diverso da quello dell'etichetta della giornata in corso (per esempio "Supercoppa" o "G1").
- Uniformare i due font.

#### 1.2 Colore di "elemento fisso"
- Cambia colore tra scheda giocatore e scheda roster. Il colore giusto è quello della scheda roster.
- Applicarlo ovunque e definirlo in un solo punto del codice (variabile o token di stile), perché in futuro potrebbe essere modificato.
- Stessa regola per i font: stili definiti una volta sola e riusati, per evitare altre incoerenze come quella del punto 1.1.

#### 1.3 Partite di playoff vecchie non visibili
- Dove: Archivio / Archivio Stagioni, tab "Calendario & Risultati".
- Verificare se le partite mancano nei dati o solo nella visualizzazione, e correggere.

#### 1.4 Mister "n/D" nelle statistiche di squadra
- Dove: Squadre / Statistiche Squadre, sotto il nome di ogni squadra.
- Da tenere a mente durante l'overhaul dell'organigramma societario, che dovrebbe risolverlo. Verificare a fine overhaul.

### 2. Visualizzazione di dati già presenti nel sistema

#### 2.1 Data e ora dei movimenti dei giocatori
- La tabella del database contiene già data e ora di tutti i movimenti passati (draft e gli altri tipi di movimento presenti).
- Mostrarle nella cronologia della scheda giocatore, accanto a ogni movimento.

#### 2.2 Numeri di maglia: pagina di squadra
- La cronologia dei numeri nella scheda giocatore esiste già. Manca la pagina di squadra.
- Un'unica pagina scorrevole, eventualmente filtrabile.
- Compaiono solo i numeri mai indossati nella squadra, in ordine crescente (non la griglia da 1 a 99).
- Un blocco per ogni numero. Righe: i giocatori che l'hanno indossato, con miniface e nome. Colonne: le stagioni. Le celle delle stagioni in cui il giocatore lo ha portato sono evidenziate.
- Il clic sul giocatore apre la sua scheda.
- Dove manca la miniface (per esempio i ritirati non presenti nel gioco), mostrare un segnaposto neutro.

#### 2.3 Premi individuali stagionali consultabili
- Una pagina per stagione con il solo vincitore di ogni premio, senza gli altri candidati.
- Premi: MVP della stagione, miglior portiere, difensore, centrocampista, attaccante, Rookie of the Year, Most Improved Player, MVP della finale, capocannoniere, miglior assistman. Proposta: mostrare anche le induzioni nella Hall of Fame.
- Dati: storico già presente e form di fine stagione, così la pagina si aggiorna ogni anno da sola.
- Non è la pagina delle "gare" tra candidati, che resta sospesa nel primo documento.

#### 2.4 Record
- Record individuali, di squadra, di carriera, di stagione e di partita: già descritti nel primo documento (3.4 e 3.5). Nessuna aggiunta, solo conferma.

### 3. Pagine per i commentatori (Completato)

Contesto: il "foglio commento" era un Google Sheet, ormai superato, dove i commentatori trovavano formazioni ufficiali, dichiarazioni giornalistiche e statistiche stagionali. I commentatori sono quasi tutti partecipanti al campionato, con il proprio login personale. Le pagine sono visibili a tutti i partecipanti con login.

#### 3.1 Matchday (pagina esistente "Media e News / Probabili Formazioni") (Completato)
- Resta la pagina del matchday: formazioni, quote delle scommesse, cosa fanno le altre squadre.
- Lo stile attuale va mantenuto. Contenuti statistici e di commento vanno nella nuova pagina (3.2), per non affollarla.
- Aggiungere un collegamento alle matchday notes.
- **Stato:** stile mantenuto intatto in `src/pages/FoglioCommento.tsx` con pulsanti diretti **Matchday Notes** nella barra di stato e nel banner della partita selezionata (nessuna voce aggiuntiva in Navbar).

#### 3.2 Matchday notes (nuova) (Completato)
Una pagina per partita, pensata per il commento.

**Contenuti**
- Dichiarazioni giornalistiche delle due squadre.
- Statistiche stagionali di squadra (con il mister) e di giocatore.
- Precedenti tra le due squadre, compresi i playoff.
- Scheda statistica individuale al passaggio del mouse su ogni giocatore.
- Appunti per ogni giocatore in campo:
  - **riga fissa dai dati:** numero, nome, ruolo, età, presenze, gol e assist, voto medio;
  - **2-3 appunti brevi scritti dall'AI:** forma recente, curiosità storiche, ex squadre, trofei, record;
  - **spunti per il commento**, per esempio un ex compagno nella squadra avversaria.

**Regole**
- Solo dati pubblici o storici: niente attributi nascosti, scouting o tattiche private. Le formazioni diventano pubbliche solo dopo la scadenza del mercoledì alle 23:59, già gestito dal sito.
- Gli appunti AI si generano dopo quella scadenza, restano aggiornati e usano solo fatti presenti nei dati, senza invenzioni.
- Costo zero.

**Stampa**
- La pagina è consultabile a schermo. Pulsante "Stampa PDF" con versione per la stampa a basso consumo di inchiostro: sfondo bianco, testo nero, tabelle compatte, niente immagini decorative, una pagina per squadra. È pensata per i commentatori che non hanno due schermi.
- **Stato:** creata pagina `src/pages/MatchdayNotes.tsx` (`/matchday-notes` e `/matchday-notes/:stag/:week/:home/:away`), riservata agli utenti autenticati, con blocco riservatezza pre-scadenza (`league_deadlines`, anteprima solo Admin). Implementati `src/services/matchdayNotesService.ts` (H2H con continuità franchigie inclusi Playoff, dichiarazioni + repliche, statistiche squadra con embargo `unlock_at` ed esclusione `WEEK = 0`, stats giocatori stagione/carriera/forma recente/ex-squadre/ex-compagni/trofei/premi/HoF, motore Gemini Flash gratuito con fallback procedurale deterministico), cache condivisa su Supabase (`public.matchday_notes_ai`, `rpc_get_matchday_notes_ai`, `rpc_upsert_matchday_notes_ai` in `supabase/migrations/20261221_matchday_notes_ai*.sql`), `src/components/matchday/PlayerStatsHoverCard.tsx` e stampa PDF a basso consumo in 3 pagine (`src/components/matchday/MatchdayNotesPrintSheet.tsx` + `@media print` in `src/index.css`: Pag. 1 Contesto gara, Pag. 2 Casa, Pag. 3 Trasferta).

### 4. Abbigliamento degli allenatori

- Nel gioco l'allenatore ha un aspetto fisso, ma l'abbigliamento è modificabile, con versione estiva e invernale. Ci sono circa 50 opzioni (tute, giacca e cravatta, t-shirt, calzini e altro).
- **Catalogo:** ogni outfit ha il suo codice e uno screenshot, forniti da Alessandro anche in più riprese. Gli utenti vedono direttamente le immagini, senza descrizioni.
- **Scelta:** ogni manager sceglie dal catalogo, durante l'offseason, un capo estivo e uno invernale per il proprio allenatore. Dopo la scelta resta bloccata per tutta la stagione, fino all'offseason successiva.
- **Visualizzazione:** l'outfit scelto compare nella scheda dell'allenatore (sezione allenatori del primo documento, 3.3).
- **Elenco per l'amministratore:** tutte le scelte, con codice e immagine, per inserirle a mano nel gioco.

### 5. Scarpe dei giocatori e guanti dei portieri (Completato)

- I manager scelgono già scarpe e guanti, ma non possono vederli.
- Le immagini (png) di tutti i modelli sono disponibili in una cartella, catalogate per codice.
- Sostituire il sistema di scelta attuale: nelle rispettive caselle il manager vede l'elenco dei png delle scarpe (per i giocatori) e dei guanti (per i portieri) e sceglie guardando le immagini.
- Il nuovo sistema deve riscrivere anche la sovrascrittura nelle tabelle del database da scaricare, con la stessa logica di oggi. Il formato delle tabelle scaricabili resta quello attuale, perché vengono usate per aggiornare il gioco.
- Il codice di ogni png nella cartella coincide con il codice numerico già inserito nel database: il selettore salva quel numero e non servono conversioni.
- Scarpe e guanti usano lo stesso sistema di selezione visuale. I guanti sono disponibili solo per i giocatori con il ruolo Portiere.
- Il selettore per gli allenatori (sezione 4) resta separato.
- **Stato:** caricati su Supabase Storage tutti i **333 PNG scarpini** (`game-templates/images/shoes/{code}.png`) e **99 PNG guanti** (`game-templates/images/gloves/{code}.png`). Aggiunta migrazione e rollback (`supabase/migrations/20261221_player_equipment_picker_rpc*.sql`) con `rpc_get_equipment_image_codes()` e `rpc_update_player_kit(...)` (controllo permessi `app_user`, univocità numero di maglia 1–99, blocco guanti per non-`POR` e sync garantito su `ea_player_db`). Creati `src/constants/equipmentCatalog.ts`, `src/services/equipmentService.ts` e il componente condiviso `src/components/roster/EquipmentVisualPicker.tsx`, integrati in `src/pages/Roster.tsx` (anteprima cliccabile + modale griglia con ricerca per codice + miniature nel tab *"Numeri & Kit"*). Aggiornati `src/constants/accessories.ts` (etichette coerenti `#code`) e paginato `fetchEAPlayerDB()` in `src/services/eaPlayerDbService.ts` mantenendo intatto il formato TSV/TXT a 137 colonne.

### 6. Scommesse: modifiche al primo handoff

Queste regole integrano le sezioni 5.1 e 5.2 del primo handoff. Dove sono in conflitto, valgono queste.

- **Chiusura delle puntate:** ogni lunedì alle 21:15, 15 minuti prima della prima partita della giornata. Sostituisce la scadenza del mercoledì alle 23:59 indicata nel primo handoff.
- **Amministratore:** non può scommettere. Possono scommettere tutti gli altri partecipanti.
- **Schedina:** opzione a scelta dello scommettitore, accanto alle puntate singole.
  - Il manager sceglie un esito per ciascuna partita; la quota totale è il prodotto delle quote singole.
  - La schedina vince solo se tutti gli esiti sono corretti.
  - Combina solo partite della stessa giornata e chiude alle 21:15 del lunedì, come le puntate singole.
  - Il divieto di puntare contro la propria squadra vale per ogni singolo esito della schedina.
- **Commentatori:** non possono scommettere sulle partite che commentano (sezione 7).

### 7. Board dei commentatori

I commentatori vedono la partita registrata prima di tutti gli altri, quindi conoscono il risultato in anticipo. La board serve a impedire che scommettano su quella partita.

- **Organizzatore:** un manager organizza i commenti della settimana. Proposta: un permesso dedicato, assegnato dall'amministratore e controllato dal database. Solo l'organizzatore modifica la board.
- **Board:** per ogni partita della giornata ci sono due posti, play by play e color. L'organizzatore assegna i commentatori ai posti.
- **Blocco delle scommesse:** chi è assegnato a una partita non può scommettere su quella partita, né con una puntata singola né con una schedina che la include. Sulle altre partite della giornata scommette normalmente.
- **Puntata già fatta:** se un manager viene assegnato dopo aver puntato su quella partita, la puntata viene annullata e il credito restituito. Proposta: avviso all'organizzatore, così può scegliere un altro commentatore.
- **Scadenza:** dopo che i commentatori ricevono le partite registrate, le assegnazioni non si modificano più.

### 8. Materiali da allegare

- Cartella dei png di scarpe e guanti, catalogati per codice.
- Codici e screenshot degli outfit (da preparare).
- Il documento di handoff originale, a cui questo si aggiunge.
