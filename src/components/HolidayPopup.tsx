import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

const STORAGE_KEY = "lcsim_holiday_popup_last_shown";
const MIN_DELAY_MS = 30_000;
const MAX_DELAY_MS = 300_000;
const BUSY_RETRY_DELAY_MS = 15_000;

let memoryLastShownDate: string | null = null;

/** Returns true when `date` falls within Dec 8 through Jan 6 (local time). */
export function isHolidayPeriod(date: Date = new Date()): boolean {
  const month = date.getMonth();
  const day = date.getDate();
  return (month === 11 && day >= 8) || (month === 0 && day <= 6);
}

function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function hasShownToday(): boolean {
  const todayKey = getLocalDateKey();
  if (memoryLastShownDate === todayKey) {
    return true;
  }
  try {
    return window.localStorage.getItem(STORAGE_KEY) === todayKey;
  } catch {
    return false;
  }
}

function markShownToday(): void {
  const todayKey = getLocalDateKey();
  memoryLastShownDate = todayKey;
  try {
    window.localStorage.setItem(STORAGE_KEY, todayKey);
  } catch {
    // Ignore storage errors (e.g. private mode / blocked storage); memory fallback is set.
  }
}

function isPreviewMode(): boolean {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get("previewHolidayPopup") === "1";
  } catch {
    return false;
  }
}

/**
 * Festive holiday popup shown at most once per day at a random interval
 * between December 8 and January 6.
 */
export function HolidayPopup() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (isPreviewMode()) {
      setOpen(true);
      return;
    }

    if (!isHolidayPeriod() || hasShownToday()) {
      return;
    }

    let timeoutId: number | undefined;
    let cancelled = false;

    const scheduleAttempt = (delayMs: number) => {
      timeoutId = window.setTimeout(() => {
        if (cancelled) return;
        if (!isHolidayPeriod() || hasShownToday()) return;

        // Avoid stacking on top of an already open modal dialog.
        if (document.querySelector('[role="dialog"]')) {
          scheduleAttempt(BUSY_RETRY_DELAY_MS);
          return;
        }

        markShownToday();
        setOpen(true);
      }, delayMs);
    };

    const randomDelay =
      MIN_DELAY_MS + Math.floor(Math.random() * (MAX_DELAY_MS - MIN_DELAY_MS + 1));
    scheduleAttempt(randomDelay);

    return () => {
      cancelled = true;
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }
    };
  }, []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-sm sm:max-w-md p-0 overflow-hidden border-amber-500/40 bg-card shadow-2xl rounded-xl [&>button]:bg-black/50 [&>button]:text-white [&>button]:hover:bg-black/70 [&>button]:rounded-full [&>button]:p-1.5 [&>button]:opacity-90">
        <div className="relative w-full overflow-hidden">
          <img
            src="/images/lcsim-buone-feste.jpg"
            alt="Buone Feste dalla LCSIM"
            className="w-full max-h-[58vh] object-cover object-top block"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-card via-card/40 to-transparent" />
        </div>

        <div className="p-5 sm:p-6 pt-2 sm:pt-3 text-center space-y-3">
          <DialogHeader className="text-center sm:text-center space-y-2">
            <DialogTitle className="text-xl sm:text-2xl font-bold flex items-center justify-center gap-2">
              <Sparkles className="h-5 w-5 text-amber-500 shrink-0" />
              <span>Buone Feste dalla LCSIM!</span>
              <Sparkles className="h-5 w-5 text-amber-500 shrink-0" />
            </DialogTitle>
            <DialogDescription className="text-sm sm:text-base text-muted-foreground leading-relaxed">
              Tutto lo staff della LCSIM vi augura un sereno Natale e uno splendido Anno Nuovo, dentro e fuori dal campo!
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="pt-2 sm:justify-center">
            <Button
              type="button"
              onClick={() => setOpen(false)}
              className="w-full sm:w-auto px-8"
            >
              Grazie, Buone Feste!
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
