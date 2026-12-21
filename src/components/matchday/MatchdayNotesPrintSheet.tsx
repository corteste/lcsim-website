import React from "react";
import {
  MatchdayAiCacheRecord,
  MatchdayNotesBundle,
  MatchdayPlayerNoteEntry,
  TeamSeasonSnapshot,
} from "@/services/matchdayNotesService";

interface MatchdayNotesPrintSheetProps {
  bundle: MatchdayNotesBundle;
  aiRecord: MatchdayAiCacheRecord | null;
}

function formatMv(v: number | null): string {
  return v !== null ? v.toFixed(2) : "—";
}

function formatPhaseLabel(stag: number, week: number): string {
  return week === 0 ? `Supercoppa S${stag}` : `Stagione ${stag} • Giornata ${week}`;
}

function renderTeamPage(
  sideLabel: string,
  team: TeamSeasonSnapshot,
  formationName: string,
  players: MatchdayPlayerNoteEntry[],
  aiRecord: MatchdayAiCacheRecord | null,
  season: number,
  weekLabel: string,
  opponentAbbr: string,
  addPageBreak: boolean
) {
  const starters = players.filter((p) => p.isStarter);
  const bench = players.filter((p) => !p.isStarter);

  return (
    <section
      className={addPageBreak ? "print-page-break" : ""}
      style={{ color: "#000", background: "#fff" }}
    >
      {/* Intestazione compatta squadra */}
      <div className="border-b-2 border-black pb-2 mb-3 flex items-baseline justify-between gap-4">
        <div>
          <div className="text-[9px] uppercase tracking-widest font-bold">
            LCSIM Matchday Notes • {weekLabel} • {sideLabel} (vs {opponentAbbr})
          </div>
          <h2 className="text-xl font-black leading-tight">
            {team.teamName} ({team.teamAbbr})
          </h2>
        </div>
        <div className="text-right text-[10px]">
          <div>
            <strong>Modulo:</strong> {formationName} &nbsp;|&nbsp;{" "}
            <strong>Mister:</strong> {team.manager}
          </div>
          <div>
            <strong>Classifica S{season}:</strong>{" "}
            {team.rank ? `${team.rank}°` : "—"} ({team.points} pt,{" "}
            {team.wins}-{team.draws}-{team.losses}, {team.goalsFor}:{team.goalsAgainst})
          </div>
        </div>
      </div>

      {/* Tabella 11 Titolari */}
      <h3 className="text-[10px] font-black uppercase tracking-wider mb-1">
        Titolari ({starters.length})
      </h3>
      <table className="w-full border-collapse text-[9.5px] leading-tight mb-3">
        <thead>
          <tr className="border-y border-black">
            <th className="py-1 px-1 text-left w-7">#</th>
            <th className="py-1 px-1 text-left w-32">Giocatore</th>
            <th className="py-1 px-1 text-center w-9">Ruo</th>
            <th className="py-1 px-1 text-center w-7">Età</th>
            <th className="py-1 px-1 text-center w-9">Pres</th>
            <th className="py-1 px-1 text-center w-14">G/A (CS/P)</th>
            <th className="py-1 px-1 text-center w-9">MV</th>
            <th className="py-1 px-1.5 text-left">Appunti &amp; Spunti Commento</th>
          </tr>
        </thead>
        <tbody>
          {starters.map((entry) => {
            const { player, seasonStats, disciplinary } = entry;
            const isGk = player.Posiz === "POR";
            const aiEntry = aiRecord?.payload.players?.[String(player.ID)];
            const notes = aiEntry?.notes || entry.aiNotes || [];
            const hooks = aiEntry?.commentary_hooks || entry.commentaryHooks || [];
            const discTag = disciplinary?.isSuspended
              ? " [SQUAL.]"
              : disciplinary?.isWarned
              ? " [DIFF.]"
              : "";

            return (
              <tr
                key={player.ID}
                className="border-b border-neutral-400 align-top print-avoid-break"
              >
                <td className="py-1.5 px-1 font-mono font-bold">
                  {player.NumeroMaglia ?? "—"}
                </td>
                <td className="py-1.5 px-1 font-bold">
                  {player.Nome} {player.Cognome}
                  {discTag && <span className="font-normal">{discTag}</span>}
                </td>
                <td className="py-1.5 px-1 text-center font-semibold">
                  {player.Posiz}
                </td>
                <td className="py-1.5 px-1 text-center">{player.Età ?? "—"}</td>
                <td className="py-1.5 px-1 text-center font-mono">
                  {seasonStats.presenze}
                </td>
                <td className="py-1.5 px-1 text-center font-mono">
                  {isGk
                    ? `${seasonStats.cleanSheets}CS/${seasonStats.parate}P`
                    : `${seasonStats.gol}G/${seasonStats.assist}A`}
                </td>
                <td className="py-1.5 px-1 text-center font-mono">
                  {formatMv(seasonStats.mediaVoto)}
                </td>
                <td className="py-1.5 px-1.5">
                  {notes.map((n, idx) => (
                    <div key={idx}>• {n}</div>
                  ))}
                  {hooks.map((h, idx) => (
                    <div key={`h-${idx}`} className="italic font-semibold">
                      → {h}
                    </div>
                  ))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Tabella Panchina compatta */}
      {bench.length > 0 && (
        <div className="print-avoid-break">
          <h3 className="text-[10px] font-black uppercase tracking-wider mb-1">
            Panchina &amp; Subentrati ({bench.length})
          </h3>
          <table className="w-full border-collapse text-[9px] leading-tight">
            <thead>
              <tr className="border-y border-black">
                <th className="py-0.5 px-1 text-left w-7">#</th>
                <th className="py-0.5 px-1 text-left">Giocatore</th>
                <th className="py-0.5 px-1 text-center w-10">Ruolo</th>
                <th className="py-0.5 px-1 text-center w-8">Età</th>
                <th className="py-0.5 px-1 text-center w-10">Pres</th>
                <th className="py-0.5 px-1 text-center w-16">G/A (CS/P)</th>
                <th className="py-0.5 px-1 text-center w-10">MV</th>
                <th className="py-0.5 px-1 text-left">Nota rapida</th>
              </tr>
            </thead>
            <tbody>
              {bench.map((entry) => {
                const { player, seasonStats, facts } = entry;
                const isGk = player.Posiz === "POR";
                const quickNote = facts.isExOpponent
                  ? `Ex ${opponentAbbr}`
                  : facts.formerTeammatesOnOpponent.length > 0
                  ? `Ex comp. ${facts.formerTeammatesOnOpponent[0].playerName}`
                  : facts.awards[0] || facts.recentForm?.summaryText || "—";

                return (
                  <tr key={player.ID} className="border-b border-neutral-300">
                    <td className="py-0.5 px-1 font-mono">
                      {player.NumeroMaglia ?? "—"}
                    </td>
                    <td className="py-0.5 px-1 font-semibold">
                      {player.Nome} {player.Cognome}
                    </td>
                    <td className="py-0.5 px-1 text-center">{player.Posiz}</td>
                    <td className="py-0.5 px-1 text-center">{player.Età ?? "—"}</td>
                    <td className="py-0.5 px-1 text-center font-mono">
                      {seasonStats.presenze}
                    </td>
                    <td className="py-0.5 px-1 text-center font-mono">
                      {isGk
                        ? `${seasonStats.cleanSheets}CS/${seasonStats.parate}P`
                        : `${seasonStats.gol}G/${seasonStats.assist}A`}
                    </td>
                    <td className="py-0.5 px-1 text-center font-mono">
                      {formatMv(seasonStats.mediaVoto)}
                    </td>
                    <td className="py-0.5 px-1">{quickNote}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/**
 * Versione stampabile PDF a basso consumo d'inchiostro (3 pagine:
 * Pag. 1 Contesto gara • Pag. 2 Casa • Pag. 3 Trasferta).
 * Sfondo bianco puro, testo nero, zero immagini decorative.
 */
export const MatchdayNotesPrintSheet: React.FC<MatchdayNotesPrintSheetProps> = ({
  bundle,
  aiRecord,
}) => {
  const {
    match,
    homeTeam,
    awayTeam,
    h2h,
    homeDeclarations,
    awayDeclarations,
    homeFormation,
    awayFormation,
    homePlayers,
    awayPlayers,
    isLockedForUser,
  } = bundle;

  const weekLabel = formatPhaseLabel(match.stag, match.week);
  const storylines = aiRecord?.payload.match_storylines || [];

  const comparisonRows: { label: string; home: string; away: string }[] = [
    { label: "Allenatore (Mister)", home: homeTeam.manager, away: awayTeam.manager },
    {
      label: "Posizione / Punti",
      home: `${homeTeam.rank ? `${homeTeam.rank}°` : "—"} (${homeTeam.points} pt)`,
      away: `${awayTeam.rank ? `${awayTeam.rank}°` : "—"} (${awayTeam.points} pt)`,
    },
    {
      label: "Gare (V-N-P)",
      home: `${homeTeam.gamesPlayed} (${homeTeam.wins}-${homeTeam.draws}-${homeTeam.losses})`,
      away: `${awayTeam.gamesPlayed} (${awayTeam.wins}-${awayTeam.draws}-${awayTeam.losses})`,
    },
    {
      label: "Gol Fatti / Subiti (DR)",
      home: `${homeTeam.goalsFor} / ${homeTeam.goalsAgainst} (${homeTeam.goalDiff >= 0 ? "+" : ""}${homeTeam.goalDiff})`,
      away: `${awayTeam.goalsFor} / ${awayTeam.goalsAgainst} (${awayTeam.goalDiff >= 0 ? "+" : ""}${awayTeam.goalDiff})`,
    },
    {
      label: "Media Voto Squadra",
      home: formatMv(homeTeam.avgRating),
      away: formatMv(awayTeam.avgRating),
    },
    {
      label: "Possesso Medio",
      home: homeTeam.avgPossession !== null ? `${homeTeam.avgPossession}%` : "—",
      away: awayTeam.avgPossession !== null ? `${awayTeam.avgPossession}%` : "—",
    },
    {
      label: "Tiri in Porta / Gara",
      home: homeTeam.shotsOnTargetPerGame !== null ? String(homeTeam.shotsOnTargetPerGame) : "—",
      away: awayTeam.shotsOnTargetPerGame !== null ? String(awayTeam.shotsOnTargetPerGame) : "—",
    },
    {
      label: "Precisione Passaggi",
      home: homeTeam.passAccuracyPct !== null ? `${homeTeam.passAccuracyPct}%` : "—",
      away: awayTeam.passAccuracyPct !== null ? `${awayTeam.passAccuracyPct}%` : "—",
    },
    {
      label: "Clean Sheets",
      home: String(homeTeam.cleanSheets),
      away: String(awayTeam.cleanSheets),
    },
    {
      label: "Cartellini (G / R)",
      home: `${homeTeam.yellows}G / ${homeTeam.reds}R`,
      away: `${awayTeam.yellows}G / ${awayTeam.reds}R`,
    },
  ];

  return (
    <div
      className="hidden print:block w-full bg-white text-black text-[10px] leading-snug"
      style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
    >
      {/* PAGINA 1: CONTESTO GARA */}
      <section className={isLockedForUser ? "" : "print-page-break"}>
        <div className="border-b-2 border-black pb-2 mb-3">
          <div className="text-[9px] uppercase tracking-widest font-bold">
            LCSIM • Foglio Commento Stampabile (Matchday Notes) • {weekLabel}
          </div>
          <h1 className="text-2xl font-black mt-0.5">
            {homeTeam.teamName} ({homeTeam.teamAbbr}) vs {awayTeam.teamName} ({awayTeam.teamAbbr})
          </h1>
          <div className="text-[9.5px] mt-1">
            <strong>Data/Ora:</strong> {match.date || "Da definire"}{" "}
            {match.matchTime ? `ore ${match.matchTime}` : ""} &nbsp;|&nbsp;{" "}
            <strong>Stadio:</strong> {match.stadium || "Ufficiale"} &nbsp;|&nbsp;{" "}
            <strong>Arbitro:</strong> {match.referee || "Federale"} &nbsp;|&nbsp;{" "}
            <strong>Meteo:</strong> {match.weather || "N/D"}
          </div>
        </div>

        {/* Confronto Statistiche Squadra */}
        <h2 className="text-[10px] font-black uppercase tracking-wider mb-1">
          Statistiche Stagionali di Squadra (Stagione {match.stag})
        </h2>
        <table className="w-full border-collapse text-[9.5px] mb-3">
          <thead>
            <tr className="border-y border-black">
              <th className="py-1 px-2 text-left w-1/3">{homeTeam.teamName}</th>
              <th className="py-1 px-2 text-center w-1/3">Indicatore</th>
              <th className="py-1 px-2 text-right w-1/3">{awayTeam.teamName}</th>
            </tr>
          </thead>
          <tbody>
            {comparisonRows.map((row) => (
              <tr key={row.label} className="border-b border-neutral-300">
                <td className="py-1 px-2 text-left font-mono font-semibold">
                  {row.home}
                </td>
                <td className="py-1 px-2 text-center font-bold">{row.label}</td>
                <td className="py-1 px-2 text-right font-mono font-semibold">
                  {row.away}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Precedenti Storici (H2H) */}
        <div className="mb-3 print-avoid-break">
          <h2 className="text-[10px] font-black uppercase tracking-wider mb-1">
            Precedenti Storici (H2H • inclusi Playoff)
          </h2>
          <div className="border border-black px-2 py-1.5 mb-1.5 text-[9.5px]">
            <strong>Totale:</strong> {h2h.totalMatches} gare —{" "}
            {homeTeam.teamAbbr}: <strong>{h2h.homeWins}V</strong> &nbsp;|&nbsp; Pareggi:{" "}
            <strong>{h2h.draws}N</strong> &nbsp;|&nbsp; {awayTeam.teamAbbr}:{" "}
            <strong>{h2h.awayWins}V</strong> &nbsp;|&nbsp; Gol: {h2h.homeGoalsTotal}–
            {h2h.awayGoalsTotal}
            {h2h.playoffMatches > 0 && (
              <>
                {" "}
                &nbsp;|&nbsp; <strong>Playoff ({h2h.playoffMatches}):</strong>{" "}
                {h2h.playoffHomeWins}-{h2h.playoffDraws}-{h2h.playoffAwayWins}
              </>
            )}
          </div>
          {h2h.matches.length > 0 ? (
            <table className="w-full border-collapse text-[9px]">
              <thead>
                <tr className="border-y border-neutral-500">
                  <th className="py-0.5 px-1 text-left">Edizione</th>
                  <th className="py-0.5 px-1 text-left">Fase</th>
                  <th className="py-0.5 px-1 text-center">Incontro</th>
                  <th className="py-0.5 px-1 text-center">Risultato</th>
                </tr>
              </thead>
              <tbody>
                {h2h.matches.slice(0, 10).map((m, idx) => (
                  <tr key={idx} className="border-b border-neutral-300">
                    <td className="py-0.5 px-1 font-mono">
                      S{m.stag} G{m.week}
                    </td>
                    <td className="py-0.5 px-1">{m.phase}</td>
                    <td className="py-0.5 px-1 text-center font-mono">
                      {m.homeCode} vs {m.awayCode}
                    </td>
                    <td className="py-0.5 px-1 text-center font-mono font-bold">
                      {m.homeGoals} - {m.awayGoals}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="italic text-[9px]">Nessun precedente registrato.</p>
          )}
        </div>

        {/* Spunti Chiave */}
        {storylines.length > 0 && (
          <div className="mb-3 print-avoid-break">
            <h2 className="text-[10px] font-black uppercase tracking-wider mb-1">
              Spunti Chiave per l&apos;Apertura
            </h2>
            <ul className="border border-neutral-500 px-3 py-1.5 space-y-0.5 text-[9.5px]">
              {storylines.map((s, idx) => (
                <li key={idx}>• {s}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Dichiarazioni Giornalistiche */}
        <div className="print-avoid-break">
          <h2 className="text-[10px] font-black uppercase tracking-wider mb-1">
            Dichiarazioni Giornalistiche
          </h2>
          <div className="grid grid-cols-2 gap-3 text-[9px]">
            <div className="border border-neutral-500 p-2">
              <div className="font-black border-b border-neutral-400 pb-0.5 mb-1">
                {homeTeam.teamName}
              </div>
              {homeDeclarations.length === 0 ? (
                <p className="italic">Nessuna dichiarazione pubblicata.</p>
              ) : (
                homeDeclarations.map((d) => (
                  <div key={d.id} className="mb-1.5">
                    <div className="font-bold">
                      {d.managerName} (G{d.matchday}):
                    </div>
                    <div className="italic">&quot;{d.answer}&quot;</div>
                  </div>
                ))
              )}
            </div>
            <div className="border border-neutral-500 p-2">
              <div className="font-black border-b border-neutral-400 pb-0.5 mb-1">
                {awayTeam.teamName}
              </div>
              {awayDeclarations.length === 0 ? (
                <p className="italic">Nessuna dichiarazione pubblicata.</p>
              ) : (
                awayDeclarations.map((d) => (
                  <div key={d.id} className="mb-1.5">
                    <div className="font-bold">
                      {d.managerName} (G{d.matchday}):
                    </div>
                    <div className="italic">&quot;{d.answer}&quot;</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </section>

      {/* PAGINA 2: CASA */}
      {!isLockedForUser &&
        homeFormation &&
        renderTeamPage(
          "Squadra di Casa",
          homeTeam,
          homeFormation.formationName,
          homePlayers,
          aiRecord,
          match.stag,
          weekLabel,
          awayTeam.teamAbbr,
          true
        )}

      {/* PAGINA 3: TRASFERTA */}
      {!isLockedForUser &&
        awayFormation &&
        renderTeamPage(
          "Squadra Ospite",
          awayTeam,
          awayFormation.formationName,
          awayPlayers,
          aiRecord,
          match.stag,
          weekLabel,
          homeTeam.teamAbbr,
          false
        )}
    </div>
  );
};
