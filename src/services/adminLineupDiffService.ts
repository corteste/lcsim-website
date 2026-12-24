import { supabase } from "@/supabaseClient";
import { EA_FC25_FORMATIONS } from "@/pages/Tattica";
import {
  BUILD_UP_STYLES,
  DEFENSIVE_APPROACHES,
  SET_PIECES_DEFINITIONS,
  getDefensiveLineOption,
  getRolesForPosition,
  sanitizeTacticalSettings,
} from "@/types/tactics";

export type AdminLineupDiffStatus =
  | "changed"
  | "unchanged"
  | "no_previous_snapshot"
  | "no_current_snapshot";

export interface FormationChangeDiff {
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
}

export interface StarterSlotDiff {
  slotIndex: number;
  fromRole: string;
  toRole: string;
  fromPlayerId: number | null;
  toPlayerId: number | null;
  fromPlayerLabel: string;
  toPlayerLabel: string;
}

export interface BenchSlotDiff {
  benchIndex: number;
  slotLabel: string;
  fromPlayerId: number | null;
  toPlayerId: number | null;
  fromPlayerLabel: string;
  toPlayerLabel: string;
}

export interface TeamTacticFieldDiff {
  field: "buildUpStyle" | "defensiveApproach" | "defensiveLine";
  label: string;
  fromValue: string;
  toValue: string;
}

export interface PlayerInstructionDiff {
  slotIndex: number;
  slotRole: string;
  playerLabel: string;
  fromRoleName: string;
  fromFocusName: string;
  toRoleName: string;
  toFocusName: string;
}

export interface SetPieceDiff {
  key: string;
  label: string;
  fromPlayerLabel: string;
  toPlayerLabel: string;
}

export interface SnapshotInput {
  team_id: string;
  stag: number;
  week: number;
  formation: string;
  starters: unknown;
  bench_order: unknown;
  tactical_settings?: unknown;
  submitted_at?: string | null;
  submitted_by?: string | null;
}

export interface TeamLineupDiffReport {
  teamId: string;
  teamName: string;
  teamAbbr: string;
  stag: number;
  currentWeek: number;
  prevWeek: number | null;
  status: AdminLineupDiffStatus;
  lastModifiedAt: string | null;
  submittedBy: string | null;
  prevModifiedAt: string | null;
  totalChanges: number;
  formationDiff: FormationChangeDiff | null;
  starterDiffs: StarterSlotDiff[];
  benchDiffs: BenchSlotDiff[];
  teamTacticsDiffs: TeamTacticFieldDiff[];
  instructionDiffs: PlayerInstructionDiff[];
  setPiecesDiffs: SetPieceDiff[];
}

export interface AdminMatchdayDiffSummary {
  stag: number;
  week: number;
  teams: TeamLineupDiffReport[];
  counts: {
    total: number;
    changed: number;
    unchanged: number;
    noPrevious: number;
    noCurrent: number;
  };
}

export interface SnapshotSeasonsAndWeeks {
  seasons: number[];
  weeksBySeason: Record<number, number[]>;
  defaultStag: number;
  defaultWeek: number;
}

function getFormationDef(formationId: string | null | undefined) {
  const cleanId = (formationId || "").trim();
  return (
    EA_FC25_FORMATIONS.find((f) => f.id === cleanId) || EA_FC25_FORMATIONS[0]
  );
}

function normalizeIdArray(raw: unknown): (number | null)[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => {
    if (item === null || item === undefined || item === "") return null;
    if (typeof item === "number") return Number.isFinite(item) && item > 0 ? item : null;
    if (typeof item === "object" && item !== null && "ID" in item) {
      const n = Number((item as { ID?: unknown }).ID);
      return Number.isFinite(n) && n > 0 ? n : null;
    }
    const n = Number(item);
    return Number.isFinite(n) && n > 0 ? n : null;
  });
}

function normalizeBenchIds(raw: unknown): number[] {
  return normalizeIdArray(raw).filter((id): id is number => id !== null);
}

function formatPlayerLabel(
  playerId: number | null | undefined,
  playerMap: Map<number, string>
): string {
  if (!playerId) return "Nessuno";
  return playerMap.get(playerId) || `ID #${playerId}`;
}

function resolveInstructionLabels(
  slotRole: string,
  roleId: string,
  focusId: string
): { roleName: string; focusName: string } {
  const roles = getRolesForPosition(slotRole);
  const roleObj = roles.find((r) => r.id === roleId);
  const focusObj = roleObj?.focuses.find((f) => f.id === focusId);
  return {
    roleName: roleObj?.name || roleId,
    focusName: focusObj?.name || focusId,
  };
}

function resolveBuildUpLabel(id: string): string {
  return BUILD_UP_STYLES.find((s) => s.id === id)?.name || id;
}

function resolveDefensiveApproachLabel(id: string): string {
  return DEFENSIVE_APPROACHES.find((a) => a.id === id)?.name || id;
}

/**
 * Calcola in modo puro le sole differenze tra lo snapshot corrente e quello della giornata precedente.
 * I campi identici non vengono mai inclusi negli array di output.
 */
export function computeDetailedLineupDiff(
  curr: SnapshotInput,
  prev: SnapshotInput,
  playerMap: Map<number, string>,
  teamMeta: { teamId: string; teamName: string; teamAbbr: string }
): TeamLineupDiffReport {
  const currFormDef = getFormationDef(curr.formation);
  const prevFormDef = getFormationDef(prev.formation);

  // 1. Modulo
  const formationDiff: FormationChangeDiff | null =
    (curr.formation || "").trim() !== (prev.formation || "").trim()
      ? {
          fromId: prev.formation,
          fromName: prevFormDef.name || prev.formation,
          toId: curr.formation,
          toName: currFormDef.name || curr.formation,
        }
      : null;

  // 2. Titolari / Slot (0..10)
  const rawCurrStarters = normalizeIdArray(curr.starters);
  const rawPrevStarters = normalizeIdArray(prev.starters);
  const starterDiffs: StarterSlotDiff[] = [];

  for (let idx = 0; idx < 11; idx++) {
    const prevPlayerId = rawPrevStarters[idx] ?? null;
    const currPlayerId = rawCurrStarters[idx] ?? null;
    const prevRole = (prevFormDef.positions[idx]?.label || `Slot ${idx + 1}`).toUpperCase().trim();
    const currRole = (currFormDef.positions[idx]?.label || `Slot ${idx + 1}`).toUpperCase().trim();

    if (prevPlayerId !== currPlayerId || prevRole !== currRole) {
      starterDiffs.push({
        slotIndex: idx,
        fromRole: prevRole,
        toRole: currRole,
        fromPlayerId: prevPlayerId,
        toPlayerId: currPlayerId,
        fromPlayerLabel: formatPlayerLabel(prevPlayerId, playerMap),
        toPlayerLabel: formatPlayerLabel(currPlayerId, playerMap),
      });
    }
  }

  // 3. Panchina
  const prevBench = normalizeBenchIds(prev.bench_order);
  const currBench = normalizeBenchIds(curr.bench_order);
  const maxBenchLen = Math.max(prevBench.length, currBench.length);
  const benchDiffs: BenchSlotDiff[] = [];

  for (let i = 0; i < maxBenchLen; i++) {
    const prevId = prevBench[i] ?? null;
    const currId = currBench[i] ?? null;
    if (prevId !== currId) {
      benchDiffs.push({
        benchIndex: i,
        slotLabel: `P${i + 1}`,
        fromPlayerId: prevId,
        toPlayerId: currId,
        fromPlayerLabel: formatPlayerLabel(prevId, playerMap),
        toPlayerLabel: formatPlayerLabel(currId, playerMap),
      });
    }
  }

  // 4. Tattiche di squadra
  const prevTactics = sanitizeTacticalSettings(prev.tactical_settings, prevFormDef.positions);
  const currTactics = sanitizeTacticalSettings(curr.tactical_settings, currFormDef.positions);
  const teamTacticsDiffs: TeamTacticFieldDiff[] = [];

  if (prevTactics.teamTactics.buildUpStyle !== currTactics.teamTactics.buildUpStyle) {
    teamTacticsDiffs.push({
      field: "buildUpStyle",
      label: "Stile di Costruzione",
      fromValue: resolveBuildUpLabel(prevTactics.teamTactics.buildUpStyle),
      toValue: resolveBuildUpLabel(currTactics.teamTactics.buildUpStyle),
    });
  }

  if (
    prevTactics.teamTactics.defensiveApproach !== currTactics.teamTactics.defensiveApproach
  ) {
    teamTacticsDiffs.push({
      field: "defensiveApproach",
      label: "Approccio Difensivo",
      fromValue: resolveDefensiveApproachLabel(prevTactics.teamTactics.defensiveApproach),
      toValue: resolveDefensiveApproachLabel(currTactics.teamTactics.defensiveApproach),
    });
  }

  const prevLineOpt = getDefensiveLineOption(prevTactics.teamTactics.defensiveLine);
  const currLineOpt = getDefensiveLineOption(currTactics.teamTactics.defensiveLine);
  if (
    prevLineOpt.id !== currLineOpt.id ||
    prevTactics.teamTactics.defensiveLine !== currTactics.teamTactics.defensiveLine
  ) {
    teamTacticsDiffs.push({
      field: "defensiveLine",
      label: "Linea Difensiva",
      fromValue: `${prevLineOpt.name} (${prevTactics.teamTactics.defensiveLine})`,
      toValue: `${currLineOpt.name} (${currTactics.teamTactics.defensiveLine})`,
    });
  }

  // 5. Istruzioni / Ruoli Giocatore (slot 0..10)
  const instructionDiffs: PlayerInstructionDiff[] = [];
  for (let idx = 0; idx < 11; idx++) {
    const prevInst = prevTactics.playerInstructions[idx];
    const currInst = currTactics.playerInstructions[idx];
    if (!prevInst || !currInst) continue;

    if (
      prevInst.slotRole !== currInst.slotRole ||
      prevInst.roleId !== currInst.roleId ||
      prevInst.focusId !== currInst.focusId
    ) {
      const fromLabels = resolveInstructionLabels(
        prevInst.slotRole,
        prevInst.roleId,
        prevInst.focusId
      );
      const toLabels = resolveInstructionLabels(
        currInst.slotRole,
        currInst.roleId,
        currInst.focusId
      );

      const currPlayerId = rawCurrStarters[idx] ?? null;
      const slotRoleDisplay =
        prevInst.slotRole === currInst.slotRole
          ? currInst.slotRole
          : `${prevInst.slotRole} → ${currInst.slotRole}`;

      instructionDiffs.push({
        slotIndex: idx,
        slotRole: slotRoleDisplay,
        playerLabel: formatPlayerLabel(currPlayerId, playerMap),
        fromRoleName: fromLabels.roleName,
        fromFocusName: fromLabels.focusName,
        toRoleName: toLabels.roleName,
        toFocusName: toLabels.focusName,
      });
    }
  }

  // 6. Calci Piazzati & Capitano
  const prevSP = prevTactics.setPieces || {};
  const currSP = currTactics.setPieces || {};
  const setPiecesDiffs: SetPieceDiff[] = [];

  for (const def of SET_PIECES_DEFINITIONS) {
    const prevId = prevSP[def.key] ? Number(prevSP[def.key]) : null;
    const currId = currSP[def.key] ? Number(currSP[def.key]) : null;
    if (prevId !== currId) {
      setPiecesDiffs.push({
        key: def.key,
        label: def.label,
        fromPlayerLabel: formatPlayerLabel(prevId, playerMap),
        toPlayerLabel: formatPlayerLabel(currId, playerMap),
      });
    }
  }

  const totalChanges =
    (formationDiff ? 1 : 0) +
    starterDiffs.length +
    benchDiffs.length +
    teamTacticsDiffs.length +
    instructionDiffs.length +
    setPiecesDiffs.length;

  return {
    teamId: teamMeta.teamId,
    teamName: teamMeta.teamName,
    teamAbbr: teamMeta.teamAbbr,
    stag: curr.stag,
    currentWeek: curr.week,
    prevWeek: prev.week,
    status: totalChanges > 0 ? "changed" : "unchanged",
    lastModifiedAt: curr.submitted_at || null,
    submittedBy: curr.submitted_by || null,
    prevModifiedAt: prev.submitted_at || null,
    totalChanges,
    formationDiff,
    starterDiffs,
    benchDiffs,
    teamTacticsDiffs,
    instructionDiffs,
    setPiecesDiffs,
  };
}

/**
 * Recupera le stagioni e giornate disponibili in team_lineup_snapshots
 * (più la scadenza attiva se presente).
 */
export async function fetchSnapshotSeasonsAndWeeks(): Promise<SnapshotSeasonsAndWeeks> {
  const [snapsRes, deadlineRes, schedRes] = await Promise.all([
    supabase
      .from("team_lineup_snapshots")
      .select("stag, week")
      .order("stag", { ascending: false })
      .order("week", { ascending: true }),
    supabase
      .from("league_deadlines")
      .select("stag, week, is_active")
      .eq("is_active", true)
      .order("stag", { ascending: false })
      .order("week", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("an_schedule")
      .select("stag")
      .order("stag", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const seasonSet = new Set<number>();
  const weeksMap: Record<number, Set<number>> = {};

  (snapsRes.data || []).forEach((r: { stag: number; week: number }) => {
    const s = Number(r.stag);
    const w = Number(r.week);
    if (!Number.isFinite(s) || !Number.isFinite(w)) return;
    seasonSet.add(s);
    if (!weeksMap[s]) weeksMap[s] = new Set();
    weeksMap[s].add(w);
  });

  if (deadlineRes.data) {
    const s = Number(deadlineRes.data.stag);
    const w = Number(deadlineRes.data.week);
    if (Number.isFinite(s) && Number.isFinite(w)) {
      seasonSet.add(s);
      if (!weeksMap[s]) weeksMap[s] = new Set();
      weeksMap[s].add(w);
    }
  }

  if (seasonSet.size === 0) {
    const fallbackStag = Number(schedRes.data?.stag) || 11;
    seasonSet.add(fallbackStag);
    weeksMap[fallbackStag] = new Set([1]);
  }

  const seasons = Array.from(seasonSet).sort((a, b) => b - a);
  const weeksBySeason: Record<number, number[]> = {};
  seasons.forEach((s) => {
    weeksBySeason[s] = Array.from(weeksMap[s] || [1]).sort((a, b) => a - b);
  });

  const defaultStag = deadlineRes.data ? Number(deadlineRes.data.stag) : seasons[0];
  const defaultWeeks = weeksBySeason[defaultStag] || [1];
  const defaultWeek = deadlineRes.data
    ? Number(deadlineRes.data.week)
    : defaultWeeks[defaultWeeks.length - 1];

  return {
    seasons,
    weeksBySeason,
    defaultStag,
    defaultWeek,
  };
}

/**
 * Carica e calcola il report delle differenze formazioni/tattiche per tutte le squadre attive
 * nella giornata selezionata rispetto allo snapshot immediatamente precedente della stessa stagione.
 */
export async function fetchAdminMatchdayLineupDiffs(
  stag: number,
  week: number
): Promise<AdminMatchdayDiffSummary> {
  const [teamsRes, snapsRes] = await Promise.all([
    supabase
      .from("an_team")
      .select("TEAM_ID, NAME, NAME_ABBR")
      .eq("ACTIVE", true)
      .order("NAME", { ascending: true }),
    supabase
      .from("team_lineup_snapshots")
      .select("team_id, stag, week, formation, starters, bench_order, tactical_settings, submitted_at, submitted_by")
      .eq("stag", stag)
      .lte("week", week)
      .order("week", { ascending: false }),
  ]);

  if (teamsRes.error) {
    throw new Error(`Errore caricamento squadre: ${teamsRes.error.message}`);
  }
  if (snapsRes.error) {
    throw new Error(`Errore caricamento snapshot formazioni: ${snapsRes.error.message}`);
  }

  const activeTeams = (teamsRes.data || []) as Array<{
    TEAM_ID: string;
    NAME: string;
    NAME_ABBR: string | null;
  }>;
  const allSnapshots = (snapsRes.data || []) as SnapshotInput[];

  // Raggruppa gli snapshot per team_id (già ordinati per week DESC)
  const snapsByTeam = new Map<string, SnapshotInput[]>();
  const referencedPlayerIds = new Set<number>();

  for (const snap of allSnapshots) {
    const tid = String(snap.team_id || "").trim().toUpperCase();
    if (!tid) continue;
    const list = snapsByTeam.get(tid) || [];
    list.push(snap);
    snapsByTeam.set(tid, list);

    normalizeIdArray(snap.starters).forEach((id) => {
      if (id) referencedPlayerIds.add(id);
    });
    normalizeBenchIds(snap.bench_order).forEach((id) => referencedPlayerIds.add(id));

    const ts = snap.tactical_settings as { setPieces?: Record<string, unknown> } | null | undefined;
    if (ts?.setPieces && typeof ts.setPieces === "object") {
      Object.values(ts.setPieces).forEach((val) => {
        const n = Number(val);
        if (Number.isFinite(n) && n > 0) referencedPlayerIds.add(n);
      });
    }
  }

  // Carica solo i giocatori effettivamente referenziati negli snapshot
  const playerMap = new Map<number, string>();
  const idList = Array.from(referencedPlayerIds);
  if (idList.length > 0) {
    const chunkSize = 200;
    for (let i = 0; i < idList.length; i += chunkSize) {
      const chunk = idList.slice(i, i + chunkSize);
      const { data: playersData } = await supabase
        .from("an_player")
        .select("ID, Nome, Cognome")
        .in("ID", chunk);

      (playersData || []).forEach((p: { ID: number; Nome?: string | null; Cognome?: string | null }) => {
        const fullName = [p.Nome, p.Cognome].filter(Boolean).join(" ").trim();
        playerMap.set(Number(p.ID), fullName || `ID #${p.ID}`);
      });
    }
  }

  const reports: TeamLineupDiffReport[] = [];
  let changed = 0;
  let unchanged = 0;
  let noPrevious = 0;
  let noCurrent = 0;

  for (const team of activeTeams) {
    const teamId = String(team.TEAM_ID || "").trim().toUpperCase();
    const teamName = team.NAME || teamId;
    const teamAbbr = team.NAME_ABBR || teamName;
    const teamSnaps = snapsByTeam.get(teamId) || [];

    const currSnap = teamSnaps.find((s) => Number(s.week) === week) || null;
    const prevSnap = teamSnaps.find((s) => Number(s.week) < week) || null;

    if (!currSnap) {
      noCurrent++;
      reports.push({
        teamId,
        teamName,
        teamAbbr,
        stag,
        currentWeek: week,
        prevWeek: prevSnap ? Number(prevSnap.week) : null,
        status: "no_current_snapshot",
        lastModifiedAt: null,
        submittedBy: null,
        prevModifiedAt: prevSnap?.submitted_at || null,
        totalChanges: 0,
        formationDiff: null,
        starterDiffs: [],
        benchDiffs: [],
        teamTacticsDiffs: [],
        instructionDiffs: [],
        setPiecesDiffs: [],
      });
      continue;
    }

    if (!prevSnap) {
      noPrevious++;
      reports.push({
        teamId,
        teamName,
        teamAbbr,
        stag,
        currentWeek: week,
        prevWeek: null,
        status: "no_previous_snapshot",
        lastModifiedAt: currSnap.submitted_at || null,
        submittedBy: currSnap.submitted_by || null,
        prevModifiedAt: null,
        totalChanges: 0,
        formationDiff: null,
        starterDiffs: [],
        benchDiffs: [],
        teamTacticsDiffs: [],
        instructionDiffs: [],
        setPiecesDiffs: [],
      });
      continue;
    }

    const report = computeDetailedLineupDiff(currSnap, prevSnap, playerMap, {
      teamId,
      teamName,
      teamAbbr,
    });
    if (report.status === "changed") changed++;
    else unchanged++;
    reports.push(report);
  }

  return {
    stag,
    week,
    teams: reports,
    counts: {
      total: activeTeams.length,
      changed,
      unchanged,
      noPrevious,
      noCurrent,
    },
  };
}
