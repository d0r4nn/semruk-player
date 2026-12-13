import React, { useEffect, useRef, useState } from "react";
import { Moon, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { usePlayerStore } from "@/store/usePlayerStore";

const PRESET_MINUTES = [15, 30, 45, 60] as const;

function formatTimerClock(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

interface SleepTimerPopoverProps {
  compact?: boolean;
  align?: "left" | "right";
  placement?: "top" | "bottom";
  onOpenChange?: (open: boolean) => void;
}

export const SleepTimerPopover: React.FC<SleepTimerPopoverProps> = ({
  compact = false,
  align = "right",
  placement = "top",
  onOpenChange,
}) => {
  const {
    sleepTimerMode,
    sleepTimerRemainingSec,
    setSleepTimer,
    cancelSleepTimer,
  } = usePlayerStore();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const setMenuOpen = (next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (ev: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(ev.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    return () => window.removeEventListener("mousedown", onPointerDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const isActive = sleepTimerMode !== "off";

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setMenuOpen(!open);
        }}
        title="Uyku Zamanlayıcısı"
        aria-label="Uyku Zamanlayıcısı"
        className={`inline-flex items-center gap-1.5 rounded-full border transition-colors ${
          compact ? "h-7 px-2 text-[11px]" : "h-8 px-2.5 text-xs"
        } ${
          isActive
            ? "border-[#1ED760]/40 bg-[#1ED760]/12 text-[#1ED760]"
            : "border-[var(--semruk-border)] bg-transparent text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
        }`}
      >
        <Moon className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
        {sleepTimerMode === "minutes" && sleepTimerRemainingSec !== null ? (
          <span className="tabular-nums font-medium">
            {formatTimerClock(sleepTimerRemainingSec)}
          </span>
        ) : sleepTimerMode === "track_end" ? (
          <span className="font-medium">Parça</span>
        ) : null}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.96 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            className={`absolute z-50 w-60 rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)] p-2 shadow-2xl ${
              placement === "bottom" ? "top-full mt-2" : "bottom-full mb-2"
            } ${align === "right" ? "right-0" : "left-0"}`}
          >
            <div className="mb-1.5 flex items-center justify-between px-2 py-1">
              <span className="text-xs font-semibold text-[var(--semruk-text)]">
                Uyku Zamanlayıcısı
              </span>
              {isActive ? (
                <button
                  type="button"
                  onClick={() => {
                    cancelSleepTimer();
                    setMenuOpen(false);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-red-400 hover:text-red-300"
                >
                  <X className="h-3 w-3" />
                  İptal
                </button>
              ) : null}
            </div>

            <div className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  setSleepTimer("track_end");
                  setMenuOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                  sleepTimerMode === "track_end"
                    ? "bg-[#1ED760]/15 text-[#1ED760]"
                    : "text-[var(--semruk-text)] hover:bg-[var(--semruk-surface)]"
                }`}
              >
                <span>Bu Parça Bitince</span>
                {sleepTimerMode === "track_end" ? (
                  <span className="h-1.5 w-1.5 rounded-full bg-[#1ED760]" />
                ) : null}
              </button>

              {PRESET_MINUTES.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => {
                    setSleepTimer("minutes", mins);
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs text-[var(--semruk-text)] transition-colors hover:bg-[var(--semruk-surface)]"
                >
                  <span>{mins} Dakika</span>
                  <span className="text-[10px] text-[var(--semruk-muted)]">
                    Fade-out
                  </span>
                </button>
              ))}
            </div>

            <p className="mt-2 border-t border-[var(--semruk-border)] px-2 pt-2 text-[10px] leading-relaxed text-[var(--semruk-muted)]">
              Süre dolmadan son 10 saniyede ses yumuşak biçimde kısılır.
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
