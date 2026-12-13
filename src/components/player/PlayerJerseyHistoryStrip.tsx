import React from "react";
import { Shirt } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { getHistoricalTeamMeta } from "@/services/archiveService";
import { GroupedJerseyStint } from "@/services/playerJerseyHistoryService";

interface ClubJerseyColors {
  primary: string;
  secondary: string;
  text: string;
}

const CLUB_JERSEY_COLORS: Record<string, ClubJerseyColors> = {
  APD: { primary: "#c93b7b", secondary: "#d9a316", text: "#ffffff" },
  ASK: { primary: "#0d8259", secondary: "#e2e8f0", text: "#ffffff" },
  SKA: { primary: "#109868", secondary: "#e2e8f0", text: "#ffffff" },
  HVI: { primary: "#0f766e", secondary: "#f59e0b", text: "#ffffff" },
  ACF: { primary: "#149e6e", secondary: "#27272a", text: "#ffffff" },
  QFM: { primary: "#047857", secondary: "#fbbf24", text: "#ffffff" },
  PFC: { primary: "#ea580c", secondary: "#27272a", text: "#ffffff" },
  PAN: { primary: "#c2410c", secondary: "#fef08a", text: "#ffffff" },
  HTV: { primary: "#f97316", secondary: "#1e293b", text: "#ffffff" },
  MAR: { primary: "#cf3434", secondary: "#2b59c3", text: "#ffffff" },
  SBM: { primary: "#9e2a3b", secondary: "#f8fafc", text: "#ffffff" },
  ACD: { primary: "#d93838", secondary: "#e2e8f0", text: "#ffffff" },
  GAP: { primary: "#b91c1c", secondary: "#18181b", text: "#ffffff" },
  ALV: { primary: "#1992d4", secondary: "#e87524", text: "#ffffff" },
  OLD: { primary: "#356de0", secondary: "#db3e6b", text: "#ffffff" },
  PRO: { primary: "#1d4ed8", secondary: "#e2e8f0", text: "#ffffff" },
  YBO: { primary: "#2563eb", secondary: "#facc15", text: "#ffffff" },
  VFC: { primary: "#d9a316", secondary: "#27272a", text: "#18181b" },
  RMB: { primary: "#cc2929", secondary: "#27272a", text: "#ffffff" },
  BLA: { primary: "#18181b", secondary: "#dc2626", text: "#ffffff" },
  COS: { primary: "#7c4dff", secondary: "#12a4bd", text: "#ffffff" },
  EUR: { primary: "#234dc9", secondary: "#e0b422", text: "#ffffff" },
  KAR: { primary: "#334155", secondary: "#cbd5e1", text: "#ffffff" },
  FCP: { primary: "#475569", secondary: "#f8fafc", text: "#ffffff" },
};

const DEFAULT_JERSEY_COLORS: ClubJerseyColors = {
  primary: "#334155",
  secondary: "#94a3b8",
  text: "#ffffff",
};

function getClubJerseyColors(teamId: string): ClubJerseyColors {
  const clean = (teamId || "").trim().toUpperCase();
  return CLUB_JERSEY_COLORS[clean] || DEFAULT_JERSEY_COLORS;
}

interface JerseySvgProps {
  colors: ClubJerseyColors;
  number: number;
}

const FootballJerseySvg: React.FC<JerseySvgProps> = ({ colors, number }) => {
  const numStr = String(number);
  const fontSize = numStr.length >= 2 ? "20" : "23";

  return (
    <svg
      viewBox="0 0 64 58"
      className="w-12 h-11 sm:w-14 sm:h-12 drop-shadow-sm transition-transform duration-150 group-hover:scale-105"
      aria-hidden="true"
    >
      {/* Corpo maglia a maniche corte */}
      <path
        d="M21 5 L12 9 L3 21 L12 28 L17 23 L17 53 L47 53 L47 23 L52 28 L61 21 L52 9 L43 5 C40 9 36 11 32 11 C28 11 24 9 21 5 Z"
        fill={colors.primary}
        stroke={colors.secondary}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Bordo colletto */}
      <path
        d="M21 5 C24 10 28 12 32 12 C36 12 40 10 43 5"
        fill="none"
        stroke={colors.secondary}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      {/* Polsini maniche */}
      <line
        x1="4.5"
        y1="20"
        x2="12.5"
        y2="26.5"
        stroke={colors.secondary}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <line
        x1="59.5"
        y1="20"
        x2="51.5"
        y2="26.5"
        stroke={colors.secondary}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {/* Numero centrale */}
      <text
        x="32"
        y="36"
        textAnchor="middle"
        dominantBaseline="middle"
        fill={colors.text}
        stroke={colors.text === "#18181b" ? "rgba(255,255,255,0.45)" : "rgba(0,0,0,0.45)"}
        strokeWidth="0.7"
        paintOrder="stroke"
        fontSize={fontSize}
        fontWeight="900"
        fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
      >
        {numStr}
      </text>
    </svg>
  );
};

interface PlayerJerseyHistoryStripProps {
  stints: GroupedJerseyStint[];
}

export const PlayerJerseyHistoryStrip: React.FC<PlayerJerseyHistoryStripProps> = ({
  stints,
}) => {
  if (!stints || stints.length === 0) return null;

  const colsClass =
    stints.length === 1
      ? "grid-cols-1"
      : stints.length === 2
        ? "grid-cols-2"
        : "grid-cols-3";

  return (
    <div className="flex flex-col items-center md:items-end gap-1.5">
      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
        <Shirt className="h-3.5 w-3.5 text-primary" />
        <span>Numeri di Maglia</span>
      </div>

      <TooltipProvider delayDuration={120}>
        <div className={`grid ${colsClass} gap-2`}>
          {stints.map((stint, idx) => {
            const colors = getClubJerseyColors(stint.teamId);
            const meta = getHistoricalTeamMeta(stint.teamId);
            const tooltipLabel = `${meta.fullName} (${stint.teamId}) • ${stint.seasonRangeLabel} • #${stint.jerseyNumber}`;

            return (
              <Tooltip key={`${stint.teamId}-${stint.jerseyNumber}-${idx}`}>
                <TooltipTrigger asChild>
                  <div
                    className="group flex items-center justify-center rounded-lg p-1.5 bg-background/45 hover:bg-background/75 border border-border/50 transition-colors cursor-default"
                    aria-label={tooltipLabel}
                  >
                    <FootballJerseySvg
                      colors={colors}
                      number={stint.jerseyNumber}
                    />
                  </div>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="text-xs font-medium">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold">{meta.fullName}</span>
                    <span className="text-muted-foreground">({stint.teamId})</span>
                    <span>•</span>
                    <span className="font-mono font-semibold">{stint.seasonRangeLabel}</span>
                    <span>•</span>
                    <span className="font-mono font-black text-primary">
                      #{stint.jerseyNumber}
                    </span>
                  </div>
                </TooltipContent>
              </Tooltip>
            );
          })}
        </div>
      </TooltipProvider>
    </div>
  );
};
