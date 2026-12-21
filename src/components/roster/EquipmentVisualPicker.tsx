import { useEffect, useMemo, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Ban,
  Check,
  Crosshair,
  Footprints,
  Grid2x2,
  Hand,
  Search,
  X,
} from "lucide-react";
import {
  getGloveImageUrl,
  getShoeImageUrl,
} from "@/constants/equipmentCatalog";

export type EquipmentKind = "shoes" | "gloves";

interface EquipmentVisualPickerProps {
  kind: EquipmentKind;
  label: string;
  value: number;
  codes: number[];
  onChange: (code: number) => void;
  disabled?: boolean;
  disabledLabel?: string;
}

export function EquipmentThumb({
  kind,
  code,
  className = "h-12 w-12",
  imgClassName = "h-full w-full object-contain",
}: {
  kind: EquipmentKind;
  code: number | null | undefined;
  className?: string;
  imgClassName?: string;
}) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [kind, code]);

  const num = code !== null && code !== undefined ? Number(code) : null;
  const imageUrl =
    kind === "shoes" ? getShoeImageUrl(num) : getGloveImageUrl(num);

  if (!imageUrl || hasError) {
    return (
      <div
        className={`${className} flex flex-col items-center justify-center rounded-lg bg-muted/70 dark:bg-zinc-800/80 border border-border/70 text-muted-foreground shrink-0`}
      >
        {kind === "shoes" ? (
          <Footprints className="h-4 w-4 opacity-70" />
        ) : (
          <Hand className="h-4 w-4 opacity-70" />
        )}
        {num !== null && num > 0 && (
          <span className="text-[8px] font-mono font-bold leading-none mt-0.5">
            #{num}
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      className={`${className} flex items-center justify-center rounded-lg bg-muted/70 dark:bg-zinc-800/80 border border-border/70 p-1 shrink-0 overflow-hidden`}
    >
      <img
        src={imageUrl}
        alt={kind === "shoes" ? `Scarpini #${num}` : `Guanti #${num}`}
        loading="lazy"
        decoding="async"
        className={`${imgClassName} drop-shadow-xs`}
        onError={() => setHasError(true)}
      />
    </div>
  );
}

export function EquipmentVisualPicker({
  kind,
  label,
  value,
  codes,
  onChange,
  disabled = false,
  disabledLabel = "Non disponibile",
}: EquipmentVisualPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const gridRef = useRef<HTMLDivElement | null>(null);

  const isGloves = kind === "gloves";
  const currentCode = Number(value) || 0;
  const availableCount = codes.length;

  useEffect(() => {
    if (!open) {
      setSearch("");
    }
  }, [open]);

  const trimmedSearch = search.trim().toLowerCase().replace(/^#/, "");

  const showNoneTile = useMemo(() => {
    if (!isGloves) return false;
    if (!trimmedSearch) return true;
    return (
      trimmedSearch === "0" ||
      "nessuno".includes(trimmedSearch) ||
      "default".includes(trimmedSearch)
    );
  }, [isGloves, trimmedSearch]);

  const filteredCodes = useMemo(() => {
    if (!trimmedSearch) return codes;
    return codes.filter((c) => String(c).includes(trimmedSearch));
  }, [codes, trimmedSearch]);

  const scrollToSelected = () => {
    if (!gridRef.current) return;
    const el = gridRef.current.querySelector<HTMLElement>(
      `[data-equipment-code="${currentCode}"]`
    );
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const handleSelect = (code: number) => {
    onChange(code);
    setOpen(false);
  };

  const currentValueLabel =
    isGloves && currentCode === 0 ? "Nessuno (Default)" : `#${currentCode}`;

  const modalTitle = isGloves
    ? "Catalogo Guanti Portiere"
    : "Catalogo Scarpini";
  const modalDescription = isGloves
    ? "Scegli il modello di guanti guardando l'anteprima. Il codice numerico selezionato viene salvato direttamente per il database del gioco."
    : "Scegli il modello di scarpini guardando l'anteprima. Il codice numerico selezionato viene salvato direttamente per il database del gioco.";

  return (
    <div className="space-y-1.5">
      <label
        className={`text-xs font-bold ${
          disabled ? "text-muted-foreground" : "text-foreground"
        }`}
      >
        {label}
      </label>

      {disabled ? (
        <div className="h-[74px] px-3 rounded-xl border border-border/80 bg-muted/30 flex items-center gap-3 opacity-60 cursor-not-allowed">
          <div className="h-12 w-12 rounded-lg bg-muted border border-border/60 flex items-center justify-center shrink-0">
            <Ban className="h-5 w-5 text-muted-foreground" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-muted-foreground truncate">
              {disabledLabel}
            </div>
            <div className="text-[11px] text-muted-foreground/80">
              Non equipaggiabile per questo ruolo
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="group w-full h-[74px] px-3 rounded-xl border border-border/80 bg-card hover:bg-muted/40 hover:border-emerald-500/50 transition-all flex items-center justify-between gap-3 text-left shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          <div className="flex items-center gap-3 min-w-0">
            {isGloves && currentCode === 0 ? (
              <div className="h-14 w-14 rounded-xl bg-muted/70 dark:bg-zinc-800/80 border border-border/80 flex items-center justify-center shrink-0 text-muted-foreground">
                <Hand className="h-5 w-5 opacity-60" />
              </div>
            ) : (
              <EquipmentThumb
                kind={kind}
                code={currentCode}
                className="h-14 w-14 rounded-xl border-border/80"
                imgClassName="h-full w-full object-contain transition-transform duration-150 group-hover:scale-105"
              />
            )}
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5">
                <Badge
                  variant="outline"
                  className="font-mono font-bold text-[11px] px-1.5 py-0 border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                >
                  {currentValueLabel}
                </Badge>
              </div>
              <p className="text-[11px] text-muted-foreground truncate">
                {availableCount} modelli disponibili
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border/80 bg-muted/50 group-hover:bg-emerald-600 group-hover:text-white group-hover:border-emerald-500 text-xs font-bold text-foreground transition-colors shrink-0">
            <Grid2x2 className="h-3.5 w-3.5" />
            Cambia
          </span>
        </button>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col bg-card border-border/80 p-0 gap-0 overflow-hidden">
          <DialogHeader className="p-5 pb-4 border-b border-border/60 shrink-0 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pr-6">
              <div className="space-y-1">
                <DialogTitle className="text-lg font-extrabold flex items-center gap-2">
                  {isGloves ? (
                    <Hand className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Footprints className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  )}
                  {modalTitle}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {modalDescription}
                </DialogDescription>
              </div>

              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-muted/50 border border-border/70 shrink-0 self-start sm:self-auto">
                {isGloves && currentCode === 0 ? (
                  <div className="h-8 w-8 rounded-lg bg-background border border-border/60 flex items-center justify-center text-muted-foreground">
                    <Hand className="h-4 w-4 opacity-60" />
                  </div>
                ) : (
                  <EquipmentThumb
                    kind={kind}
                    code={currentCode}
                    className="h-8 w-8 rounded-lg"
                  />
                )}
                <div className="text-[11px] leading-tight">
                  <div className="text-muted-foreground font-medium">Attuale</div>
                  <div className="font-mono font-extrabold text-foreground">
                    {currentValueLabel}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    isGloves
                      ? "Cerca per codice (es. 7, 141) o 'nessuno'..."
                      : "Cerca per codice (es. 0, 35, 409)..."
                  }
                  className="pl-9 pr-8 text-xs font-mono"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    aria-label="Cancella ricerca"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Badge variant="outline" className="font-mono text-xs h-10 px-3">
                  {filteredCodes.length + (showNoneTile ? 1 : 0)} visibili
                </Badge>
                {((isGloves && currentCode === 0 && showNoneTile) ||
                  filteredCodes.includes(currentCode)) && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={scrollToSelected}
                    className="h-10 text-xs font-bold gap-1.5"
                  >
                    <Crosshair className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    Vai al selezionato
                  </Button>
                )}
              </div>
            </div>
          </DialogHeader>

          <div
            ref={gridRef}
            className="p-5 overflow-y-auto flex-1 max-h-[60vh] bg-muted/15"
          >
            {!showNoneTile && filteredCodes.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <p className="text-sm font-bold text-foreground">
                  Nessun modello trovato per &quot;{search}&quot;
                </p>
                <p className="text-xs text-muted-foreground">
                  Prova con un codice numerico diverso oppure azzera la ricerca.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setSearch("")}
                  className="mt-2 text-xs"
                >
                  Mostra tutti i modelli
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5">
                {showNoneTile && (
                  <button
                    type="button"
                    data-equipment-code={0}
                    onClick={() => handleSelect(0)}
                    className={`group relative flex flex-col items-center justify-between gap-2 p-2.5 rounded-xl border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                      currentCode === 0
                        ? "border-emerald-500 bg-emerald-500/10 ring-2 ring-emerald-500/30 shadow-sm"
                        : "border-border/80 bg-card hover:border-emerald-500/50 hover:bg-muted/40"
                    }`}
                  >
                    {currentCode === 0 && (
                      <span className="absolute top-1.5 right-1.5 h-5 w-5 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                    <div className="h-20 w-full rounded-lg bg-muted/70 dark:bg-zinc-800/80 border border-border/60 flex flex-col items-center justify-center text-muted-foreground gap-1">
                      <Ban className="h-6 w-6 opacity-60" />
                      <span className="text-[10px] font-semibold">Default</span>
                    </div>
                    <span className="font-mono text-xs font-extrabold text-foreground">
                      0 • Nessuno
                    </span>
                  </button>
                )}

                {filteredCodes.map((code) => {
                  const isSelected = currentCode === code;
                  const imgUrl = isGloves
                    ? getGloveImageUrl(code)
                    : getShoeImageUrl(code);

                  return (
                    <button
                      key={code}
                      type="button"
                      data-equipment-code={code}
                      onClick={() => handleSelect(code)}
                      className={`group relative flex flex-col items-center justify-between gap-2 p-2.5 rounded-xl border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                        isSelected
                          ? "border-emerald-500 bg-emerald-500/10 ring-2 ring-emerald-500/30 shadow-sm"
                          : "border-border/80 bg-card hover:border-emerald-500/50 hover:bg-muted/40"
                      }`}
                    >
                      {isSelected && (
                        <span className="absolute top-1.5 right-1.5 z-10 h-5 w-5 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                      <div className="h-20 w-full rounded-lg bg-muted/70 dark:bg-zinc-800/80 border border-border/60 p-1.5 flex items-center justify-center overflow-hidden">
                        {imgUrl ? (
                          <img
                            src={imgUrl}
                            alt={
                              isGloves ? `Guanti #${code}` : `Scarpini #${code}`
                            }
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-contain drop-shadow-sm transition-transform duration-150 group-hover:scale-110"
                          />
                        ) : (
                          <span className="font-mono text-xs text-muted-foreground">
                            #{code}
                          </span>
                        )}
                      </div>
                      <span
                        className={`font-mono text-xs font-extrabold ${
                          isSelected
                            ? "text-emerald-700 dark:text-emerald-300"
                            : "text-foreground"
                        }`}
                      >
                        #{code}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
