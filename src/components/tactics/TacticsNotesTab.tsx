import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plus,
  StickyNote,
  Trash2,
} from "lucide-react";
import { TacticalNote } from "@/types/tactics";

export type NotesSaveStatus = "idle" | "saving" | "saved" | "error";

interface TacticsNotesTabProps {
  notes: TacticalNote[];
  onChangeNotes: (next: TacticalNote[]) => void;
  saveStatus: NotesSaveStatus;
  lastSavedAt: string | null;
  onRetrySave: () => void;
  loading?: boolean;
}

const createNoteId = () => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `note-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
};

const formatSavedTime = (iso: string | null): string => {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("it-IT", {
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatNoteDate = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export function TacticsNotesTab({
  notes,
  onChangeNotes,
  saveStatus,
  lastSavedAt,
  onRetrySave,
  loading = false,
}: TacticsNotesTabProps) {
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(
    notes[0]?.id ?? null
  );

  // Sincronizza la selezione quando cambiano le note (es. cambio squadra o eliminazione)
  useEffect(() => {
    if (notes.length === 0) {
      if (selectedNoteId !== null) setSelectedNoteId(null);
      return;
    }
    if (!selectedNoteId || !notes.some((n) => n.id === selectedNoteId)) {
      setSelectedNoteId(notes[0].id);
    }
  }, [notes, selectedNoteId]);

  const selectedNote = useMemo(
    () => notes.find((n) => n.id === selectedNoteId) ?? null,
    [notes, selectedNoteId]
  );

  const handleCreateNote = () => {
    const newNote: TacticalNote = {
      id: createNoteId(),
      title: "",
      content: "",
      updatedAt: new Date().toISOString(),
    };
    onChangeNotes([newNote, ...notes]);
    setSelectedNoteId(newNote.id);
  };

  const handleUpdateNote = (
    noteId: string,
    patch: Partial<Pick<TacticalNote, "title" | "content">>
  ) => {
    const nowIso = new Date().toISOString();
    onChangeNotes(
      notes.map((n) =>
        n.id === noteId ? { ...n, ...patch, updatedAt: nowIso } : n
      )
    );
  };

  const handleDeleteNote = (noteId: string) => {
    const nextNotes = notes.filter((n) => n.id !== noteId);
    onChangeNotes(nextNotes);
    if (selectedNoteId === noteId) {
      setSelectedNoteId(nextNotes[0]?.id ?? null);
    }
  };

  const savedTimeLabel = formatSavedTime(lastSavedAt);

  return (
    <Card className="border border-border/80 bg-card shadow-md">
      <CardHeader className="pb-4 border-b border-border/60">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="text-lg sm:text-xl font-extrabold flex items-center gap-2">
              <StickyNote className="w-5 h-5 text-emerald-500" />
              <span>Note Tattiche</span>
            </CardTitle>
            <CardDescription className="text-xs sm:text-sm">
              Appunti privati dello staff su schemi, contromisure, palle inattive e rotazioni.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {/* Indicatore stato autosalvataggio */}
            <div className="flex items-center gap-1.5 text-xs font-medium min-h-[28px]">
              {saveStatus === "saving" && (
                <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Salvataggio...</span>
                </span>
              )}
              {saveStatus === "saved" && (
                <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    Salvato{savedTimeLabel ? ` alle ${savedTimeLabel}` : ""}
                  </span>
                </span>
              )}
              {saveStatus === "error" && (
                <span className="inline-flex items-center gap-2 text-destructive">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>Errore salvataggio</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onRetrySave}
                    className="h-7 px-2 text-xs border-destructive/40 text-destructive hover:bg-destructive/10"
                  >
                    Riprova
                  </Button>
                </span>
              )}
              {saveStatus === "idle" && (
                <span className="text-muted-foreground">
                  Autosalvataggio attivo
                </span>
              )}
            </div>

            <Button
              type="button"
              size="sm"
              onClick={handleCreateNote}
              disabled={loading}
              className="h-8 px-3 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nuova Nota</span>
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-6">
        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Caricamento note...</span>
          </div>
        ) : notes.length === 0 ? (
          <div className="py-12 px-4 rounded-xl border border-dashed border-border bg-muted/20 text-center space-y-3">
            <StickyNote className="w-8 h-8 text-muted-foreground/60 mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">
                Nessuna nota tattica presente
              </p>
              <p className="text-xs text-muted-foreground">
                Crea una nota per segnare idee su moduli, marcature o avversari. Ogni modifica si salva in automatico.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={handleCreateNote}
              className="h-8 px-4 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Crea la prima nota</span>
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Lista note */}
            <div className="lg:col-span-4 space-y-2 max-h-[480px] overflow-y-auto pr-1">
              {notes.map((note) => {
                const isSelected = note.id === selectedNote?.id;
                const displayTitle = note.title.trim() || "Nota senza titolo";
                const preview = note.content.trim() || "Nessun contenuto...";

                return (
                  <div
                    key={note.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedNoteId(note.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedNoteId(note.id);
                      }
                    }}
                    className={`group rounded-xl border p-3 transition-all cursor-pointer ${
                      isSelected
                        ? "border-emerald-500/60 bg-emerald-500/10 shadow-sm"
                        : "border-border/70 bg-muted/20 hover:bg-muted/40 hover:border-border"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-bold truncate ${
                            isSelected ? "text-foreground" : "text-foreground/90"
                          }`}
                        >
                          {displayTitle}
                        </p>
                        <p className="text-xs text-muted-foreground truncate mt-0.5">
                          {preview}
                        </p>
                        <p className="text-[11px] text-muted-foreground/70 mt-1.5">
                          {formatNoteDate(note.updatedAt)}
                        </p>
                      </div>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteNote(note.id);
                        }}
                        title="Elimina nota"
                        aria-label={`Elimina ${displayTitle}`}
                        className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Editor nota selezionata */}
            <div className="lg:col-span-8">
              {selectedNote ? (
                <div className="rounded-xl border border-border/70 bg-muted/15 p-4 space-y-3">
                  <Input
                    value={selectedNote.title}
                    onChange={(e) =>
                      handleUpdateNote(selectedNote.id, { title: e.target.value })
                    }
                    placeholder="Titolo della nota (es. Contromisure 4-3-3, Corner offensivi...)"
                    className="font-bold text-sm sm:text-base bg-background border-border/80"
                  />

                  <Textarea
                    value={selectedNote.content}
                    onChange={(e) =>
                      handleUpdateNote(selectedNote.id, {
                        content: e.target.value,
                      })
                    }
                    placeholder="Scrivi qui i tuoi appunti tattici..."
                    className="min-h-[320px] resize-y text-sm leading-relaxed bg-background border-border/80"
                  />

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-border/60 text-xs text-muted-foreground">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-mono">
                        {selectedNote.content.length} caratteri
                      </span>
                      <span>•</span>
                      <span>
                        Aggiornata: {formatNoteDate(selectedNote.updatedAt)}
                      </span>
                    </div>

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteNote(selectedNote.id)}
                      className="h-7 px-2.5 text-xs text-destructive hover:text-destructive hover:bg-destructive/10 gap-1.5 self-start sm:self-auto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Elimina nota</span>
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
