import { useMemo } from "react";
import { useParams, useNavigate, useSearchParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Archive, UserX, Loader2 } from "lucide-react";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { supabase } from "@/supabaseClient";
import { ROOKIE_TABLE } from "@/constants/App";
import { useAuth } from "@/context/AuthContext";
import { Player } from "@/types/player";
import { fetchPlayerById } from "@/services/playersService";
import {
  fetchAllPlayersCareerSummary,
  fetchPlayerArchiveDetail,
  PlayerCareerSummary,
} from "@/services/archiveService";
import {
  fetchPlayerJerseyHistory,
  groupJerseyHistory,
} from "@/services/playerJerseyHistoryService";
import { PlayerUnifiedProfile } from "@/components/player/PlayerUnifiedProfile";

function buildSyntheticPlayerFromCareer(summary: PlayerCareerSummary): Player {
  return {
    ID: summary.player_id,
    Nome: summary.nome,
    Cognome: summary.cognome,
    DOB: new Date(0),
    Età: summary.eta || 0,
    Nazionalità: summary.nazionalita || "",
    Altezza: summary.altezza || null,
    Peso: summary.peso || null,
    Posiz: summary.posiz || "-",
    Piede: summary.piede || null,
    PiedeDebole: null,
    Squadra: summary.squadra_attuale || null,
    XP: null,
    WROff: null,
    WRDef: null,
    OVR: summary.ovr ?? null,
    POR: null,
    DIF: null,
    CEN: null,
    MEN: null,
    ATT: null,
    FIS: null,
    CPZ: null,
    RIFP: null,
    PREP: null,
    TUFP: null,
    POSP: null,
    RINP: null,
    MARC: null,
    CONT: null,
    AGGR: null,
    SCIV: null,
    INTR: null,
    PASC: null,
    PASL: null,
    CRSS: null,
    CTRP: null,
    VISI: null,
    EFFT: null,
    POTN: null,
    PIAZ: null,
    PTIR: null,
    TIRD: null,
    DRBL: null,
    TIRV: null,
    TSTA: null,
    FINA: null,
    ACCL: null,
    VELO: null,
    RESI: null,
    FRZA: null,
    AGIL: null,
    ELEV: null,
    RIFL: null,
    EQLB: null,
    PNIZ: null,
    CRIG: null,
    FRED: null,
    MABI: null,
    Tratti: null,
    RuoloInCampo: null,
    MarketStatus: null,
    Role1: null,
    Role2: null,
    Role3: null,
    Trait1: null,
    Trait2: null,
    IconTrait1: null,
    IconTrait2: null,
  };
}

const PlayerProfile = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { effectiveTeam } = useAuth();

  const playerId = Number(id);
  const isValidId = Number.isInteger(playerId) && playerId > 0;
  const forceRookieMode = searchParams.get("rookie") === "1";
  const defaultTab = searchParams.get("tab") || undefined;

  const { data: activePlayer, isLoading: loadingPlayer } = useQuery<Player | null>({
    queryKey: ["player_profile_entity", playerId],
    queryFn: () => fetchPlayerById(playerId),
    enabled: isValidId && !forceRookieMode,
    staleTime: 30 * 1000,
  });

  const { data: allCareerSummaries = [], isLoading: loadingCareers } = useQuery({
    queryKey: ["archive_players_career_summary"],
    queryFn: fetchAllPlayersCareerSummary,
    enabled: isValidId,
    staleTime: 60 * 1000,
  });

  const careerSummary = useMemo(
    () => allCareerSummaries.find((p) => p.player_id === playerId),
    [allCareerSummaries, playerId]
  );

  const shouldTryRookie =
    isValidId &&
    (forceRookieMode || (!loadingPlayer && !activePlayer && !loadingCareers && !careerSummary));

  const { data: rookiePlayer, isLoading: loadingRookie } = useQuery<Player | null>({
    queryKey: ["player_profile_rookie", playerId, effectiveTeam || "anon"],
    queryFn: async () => {
      const { data: rpcData, error: rpcErr } = await supabase.rpc("rpc_get_scouted_rookies", {
        p_team_id: effectiveTeam || null,
      });

      if (!rpcErr && Array.isArray(rpcData)) {
        const match = rpcData.find((r: any) => Number(r.ID) === playerId);
        if (match) {
          return {
            ...(match as Player),
            isRookie: true,
          } as Player;
        }
      }

      const { data: rawRookie } = await supabase
        .from(ROOKIE_TABLE)
        .select("*")
        .eq("ID", playerId)
        .maybeSingle();

      if (rawRookie) {
        return {
          ...(rawRookie as Player),
          isRookie: true,
        } as Player;
      }

      return null;
    },
    enabled: shouldTryRookie,
    staleTime: 30 * 1000,
  });

  const { data: archiveDetail, isLoading: loadingArchiveDetail } = useQuery({
    queryKey: ["archive_player_detail", playerId],
    queryFn: () => fetchPlayerArchiveDetail(playerId),
    enabled: isValidId,
    staleTime: 60 * 1000,
  });

  const { data: jerseyHistoryRows = [] } = useQuery({
    queryKey: ["player_jersey_history", playerId],
    queryFn: () => fetchPlayerJerseyHistory(playerId),
    enabled: isValidId,
    staleTime: 60 * 1000,
  });

  const resolvedPlayer: Player | null = useMemo(() => {
    if (forceRookieMode && rookiePlayer) return rookiePlayer;
    if (activePlayer) return activePlayer;
    if (careerSummary) return buildSyntheticPlayerFromCareer(careerSummary);
    if (rookiePlayer) return rookiePlayer;
    return null;
  }, [forceRookieMode, rookiePlayer, activePlayer, careerSummary]);

  const jerseyStints = useMemo(
    () =>
      groupJerseyHistory(
        jerseyHistoryRows,
        resolvedPlayer?.Squadra ?? careerSummary?.squadra_attuale,
        resolvedPlayer?.NumeroMaglia
      ),
    [jerseyHistoryRows, resolvedPlayer?.Squadra, resolvedPlayer?.NumeroMaglia, careerSummary?.squadra_attuale]
  );

  const isLoading =
    loadingPlayer ||
    (shouldTryRookie && loadingRookie) ||
    (!activePlayer && !rookiePlayer && loadingCareers);

  const handleGoBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/archivio/giocatori");
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground transition-colors">
      <Navbar />

      <main className="container mx-auto px-4 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="outline" size="sm" onClick={handleGoBack} className="gap-1.5 font-semibold">
            <ArrowLeft className="h-4 w-4" />
            Torna indietro
          </Button>

          <Link to="/archivio/giocatori">
            <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground hover:text-foreground">
              <Archive className="h-4 w-4" />
              Archivio Giocatori
            </Button>
          </Link>
        </div>

        {!isValidId ? (
          <Card className="p-12 text-center border border-border/80 space-y-3">
            <UserX className="h-10 w-10 text-muted-foreground mx-auto" />
            <h2 className="text-lg font-bold">ID calciatore non valido</h2>
            <p className="text-sm text-muted-foreground">
              Controlla l'indirizzo della pagina o torna all'Archivio Giocatori.
            </p>
          </Card>
        ) : isLoading ? (
          <Card className="p-16 text-center border border-border/80 space-y-3">
            <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto" />
            <p className="text-sm font-medium text-muted-foreground">Caricamento scheda calciatore...</p>
          </Card>
        ) : !resolvedPlayer ? (
          <Card className="p-12 text-center border border-border/80 space-y-3">
            <UserX className="h-10 w-10 text-muted-foreground mx-auto" />
            <h2 className="text-lg font-bold">Calciatore non trovato (#{playerId})</h2>
            <p className="text-sm text-muted-foreground">
              Il calciatore richiesto non è presente né nel database attivo né nell'archivio storico.
            </p>
          </Card>
        ) : (
          <PlayerUnifiedProfile
            currentPlayer={resolvedPlayer}
            careerSummary={careerSummary}
            archiveDetail={archiveDetail}
            loadingArchiveDetail={loadingArchiveDetail}
            jerseyStints={jerseyStints}
            defaultTab={defaultTab}
          />
        )}
      </main>
    </div>
  );
};

export default PlayerProfile;
