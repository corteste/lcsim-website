import React from "react";
import { Link } from "react-router-dom";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card";
import { Badge } from "@/components/ui/badge";
import { Crown, ExternalLink, Award, Trophy, ShieldAlert } from "lucide-react";
import { MatchdayPlayerNoteEntry } from "@/services/matchdayNotesService";

interface PlayerStatsHoverCardProps {
  entry: MatchdayPlayerNoteEntry;
  season: number;
  teamName: string;
  children: React.ReactNode;
}

/**
 * Scheda statistica individuale al passaggio del mouse (solo dati pubblici e storici:
 * nessun attributo nascosto, OVR interno di scouting o tattica privata).
 */
export const PlayerStatsHoverCard: React.FC<PlayerStatsHoverCardProps> = ({
  entry,
  season,
  teamName,
  children,
}) => {
  const { player, seasonStats, careerStats, facts, disciplinary } = entry;
  const isGk = player.Posiz === "POR";
  const fullName = `${player.Nome || ""} ${player.Cognome || ""}`.trim();

  return (
    <HoverCard openDelay={160} closeDelay={100}>
      <HoverCardTrigger asChild>{children}</HoverCardTrigger>
      <HoverCardContent
        align="start"
        sideOffset={6}
        className="w-80 p-3.5 bg-popover border-border/90 shadow-xl space-y-3 text-xs z-50"
      >
        {/* Intestazione giocatore */}
        <div className="flex items-start justify-between gap-2 pb-2 border-b border-border/70">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-mono font-black text-[11px] px-1.5 py-0.5 rounded bg-muted border border-border">
                #{player.NumeroMaglia ?? "—"}
              </span>
              <span className="font-extrabold text-sm text-foreground truncate">
                {fullName}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground mt-0.5">
              <span className="font-bold text-foreground/80">{player.Posiz}</span>
              <span>•</span>
              <span>{player.Età ?? "—"} anni</span>
              <span>•</span>
              <span className="truncate">{teamName}</span>
            </div>
          </div>

          <Link
            to={`/giocatore/${player.ID}`}
            className="text-[10px] font-bold text-primary hover:underline flex items-center gap-1 shrink-0 pt-0.5"
          >
            Scheda
            <ExternalLink className="h-3 w-3" />
          </Link>
        </div>

        {/* Statistiche Stagione Corrente */}
        <div className="space-y-1.5">
          <div className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
            Stagione {season}
          </div>
          <div className="grid grid-cols-4 gap-1.5 text-center">
            <div className="p-1.5 rounded-lg bg-muted/50 border border-border/60">
              <div className="font-mono font-extrabold text-foreground">
                {seasonStats.presenze}
                <span className="text-[9px] text-muted-foreground font-normal">
                  ({seasonStats.titolare})
                </span>
              </div>
              <div className="text-[9px] text-muted-foreground">Pres(T)</div>
            </div>
            {isGk ? (
              <>
                <div className="p-1.5 rounded-lg bg-muted/50 border border-border/60">
                  <div className="font-mono font-extrabold text-emerald-600 dark:text-emerald-400">
                    {seasonStats.cleanSheets}
                  </div>
                  <div className="text-[9px] text-muted-foreground">CS</div>
                </div>
                <div className="p-1.5 rounded-lg bg-muted/50 border border-border/60">
                  <div className="font-mono font-extrabold text-foreground">
                    {seasonStats.parate}
                  </div>
                  <div className="text-[9px] text-muted-foreground">Parate</div>
                </div>
              </>
            ) : (
              <>
                <div className="p-1.5 rounded-lg bg-muted/50 border border-border/60">
                  <div className="font-mono font-extrabold text-emerald-600 dark:text-emerald-400">
                    {seasonStats.gol}
                  </div>
                  <div className="text-[9px] text-muted-foreground">Gol</div>
                </div>
                <div className="p-1.5 rounded-lg bg-muted/50 border border-border/60">
                  <div className="font-mono font-extrabold text-sky-600 dark:text-sky-400">
                    {seasonStats.assist}
                  </div>
                  <div className="text-[9px] text-muted-foreground">Assist</div>
                </div>
              </>
            )}
            <div className="p-1.5 rounded-lg bg-muted/50 border border-border/60">
              <div className="font-mono font-extrabold text-foreground">
                {seasonStats.mediaVoto !== null
                  ? seasonStats.mediaVoto.toFixed(2)
                  : "—"}
              </div>
              <div className="text-[9px] text-muted-foreground">MV</div>
            </div>
          </div>
          <div className="flex items-center justify-between text-[10px] text-muted-foreground px-0.5">
            <span>Minuti: {seasonStats.minuti}&apos;</span>
            <span>
              Gialli: {seasonStats.gialli} • Rossi: {seasonStats.rossi}
            </span>
          </div>
        </div>

        {/* Statistiche Carriera */}
        <div className="space-y-1.5 pt-2 border-t border-border/60">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
              Carriera LCSIM ({careerStats.stagioniGiocate} stag.)
            </span>
            {careerStats.presenzeCapitano > 0 && (
              <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                Cap: {careerStats.presenzeCapitano}
              </span>
            )}
          </div>
          <div className="grid grid-cols-4 gap-1.5 text-center text-[11px]">
            <div>
              <div className="font-mono font-bold">{careerStats.presenze}</div>
              <div className="text-[9px] text-muted-foreground">Pres</div>
            </div>
            {isGk ? (
              <>
                <div>
                  <div className="font-mono font-bold">{careerStats.cleanSheets}</div>
                  <div className="text-[9px] text-muted-foreground">CS</div>
                </div>
                <div>
                  <div className="font-mono font-bold">{careerStats.parate}</div>
                  <div className="text-[9px] text-muted-foreground">Par</div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <div className="font-mono font-bold">{careerStats.gol}</div>
                  <div className="text-[9px] text-muted-foreground">Gol</div>
                </div>
                <div>
                  <div className="font-mono font-bold">{careerStats.assist}</div>
                  <div className="text-[9px] text-muted-foreground">Ass</div>
                </div>
              </>
            )}
            <div>
              <div className="font-mono font-bold">
                {careerStats.mediaVoto !== null
                  ? careerStats.mediaVoto.toFixed(2)
                  : "—"}
              </div>
              <div className="text-[9px] text-muted-foreground">MV</div>
            </div>
          </div>
        </div>

        {/* Forma, Palmarès, Disciplina */}
        {(facts.recentForm ||
          facts.isHof ||
          facts.awards.length > 0 ||
          facts.trophies.scudetti > 0 ||
          facts.trophies.supercoppe > 0 ||
          disciplinary?.isSuspended ||
          disciplinary?.isWarned) && (
          <div className="space-y-1.5 pt-2 border-t border-border/60 text-[11px]">
            {facts.recentForm && (
              <div className="text-muted-foreground">
                <strong className="text-foreground">Forma:</strong>{" "}
                {facts.recentForm.summaryText}
              </div>
            )}
            <div className="flex flex-wrap gap-1">
              {facts.isHof && (
                <Badge
                  variant="outline"
                  className="text-[10px] py-0 px-1.5 border-yellow-500/40 text-yellow-700 dark:text-yellow-300 gap-1"
                >
                  <Crown className="h-2.5 w-2.5" />
                  Hall of Fame
                </Badge>
              )}
              {(facts.trophies.scudetti > 0 || facts.trophies.supercoppe > 0) && (
                <Badge
                  variant="outline"
                  className="text-[10px] py-0 px-1.5 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 gap-1"
                >
                  <Trophy className="h-2.5 w-2.5" />
                  {facts.trophies.scudetti > 0
                    ? `${facts.trophies.scudetti} Scud.`
                    : ""}
                  {facts.trophies.scudetti > 0 && facts.trophies.supercoppe > 0
                    ? " · "
                    : ""}
                  {facts.trophies.supercoppe > 0
                    ? `${facts.trophies.supercoppe} Sup.`
                    : ""}
                </Badge>
              )}
              {facts.awards.slice(0, 2).map((aw, i) => (
                <Badge
                  key={i}
                  variant="outline"
                  className="text-[10px] py-0 px-1.5 gap-1"
                >
                  <Award className="h-2.5 w-2.5" />
                  {aw}
                </Badge>
              ))}
              {disciplinary?.isSuspended && (
                <Badge
                  variant="destructive"
                  className="text-[10px] py-0 px-1.5 gap-1"
                >
                  <ShieldAlert className="h-2.5 w-2.5" />
                  Squalificato
                </Badge>
              )}
              {!disciplinary?.isSuspended && disciplinary?.isWarned && (
                <Badge
                  variant="outline"
                  className="text-[10px] py-0 px-1.5 border-amber-500/50 text-amber-700 dark:text-amber-300"
                >
                  Diffidato
                </Badge>
              )}
            </div>
          </div>
        )}
      </HoverCardContent>
    </HoverCard>
  );
};
