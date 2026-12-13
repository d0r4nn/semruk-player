import React, { useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { formatDuration } from "@/store/usePlayerStore";
import type { LyricsPayload } from "@/types/music";

interface LiquidSeekBarProps {
  positionMs: number;
  durationMs: number;
  onSeek: (ms: number) => void;
  lyrics?: LyricsPayload | null;
  enabled: boolean;
  isEditorial?: boolean;
  compact?: boolean;
  className?: string;
}

function getLyricPreviewAtTime(
  lyrics: LyricsPayload | null | undefined,
  ms: number,
): string | null {
  if (
    !lyrics ||
    (lyrics.syncType !== "line" && lyrics.syncType !== "syllable") ||
    lyrics.lines.length === 0
  ) {
    return null;
  }

  let match: string | null = null;
  for (let i = 0; i < lyrics.lines.length; i++) {
    const line = lyrics.lines[i];
    if (ms + 80 >= line.startMs) {
      if (!line.isInstrumental && line.text !== "•••") {
        match = line.text;
      }
    } else {
      break;
    }
  }
  return match;
}

export const LiquidSeekBar: React.FC<LiquidSeekBarProps> = ({
  positionMs,
  durationMs,
  onSeek,
  lyrics,
  enabled,
  isEditorial = false,
  compact = false,
  className,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);
  const [dragRatio, setDragRatio] = useState<number | null>(null);

  const safeDuration = Math.max(1, durationMs);
  const effectiveRatio =
    dragRatio ?? Math.min(1, Math.max(0, positionMs / safeDuration));
  const progressPct = effectiveRatio * 100;

  const hoverMs =
    hoverRatio !== null ? Math.round(hoverRatio * safeDuration) : null;

  const hoverLyric = useMemo(() => {
    if (!enabled || compact || hoverMs === null) return null;
    return getLyricPreviewAtTime(lyrics, hoverMs);
  }, [enabled, compact, hoverMs, lyrics]);

  const computeRatioFromClientX = (clientX: number): number => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 0;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  };

  if (!enabled) {
    return (
      <div
        ref={trackRef}
        onClick={(e) => {
          const ratio = computeRatioFromClientX(e.clientX);
          onSeek(Math.round(ratio * safeDuration));
        }}
        className={cn(
          "relative w-full cursor-pointer overflow-hidden rounded-full bg-white/15",
          compact ? "h-1.5" : "h-2",
          className,
        )}
      >
        <div
          className="h-full rounded-full transition-[width] duration-150"
          style={{
            width: `${progressPct}%`,
            backgroundColor: isEditorial ? "#F6F3EB" : "#FFFFFF",
          }}
        />
      </div>
    );
  }

  const isHovering = hoverRatio !== null || dragRatio !== null;

  return (
    <div className={cn("relative flex w-full items-center py-1.5", className)}>
      {/* Floating Liquid-Glass Timestamp & Lyric Preview Bubble */}
      {isHovering && hoverMs !== null && (
        <div
          style={{
            left: `${Math.min(94, Math.max(6, (dragRatio ?? hoverRatio ?? 0.5) * 100))}%`,
          }}
          className="semruk-pill-glass pointer-events-none absolute -top-9 z-30 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full px-2.5 py-1 text-[10.5px] text-[var(--semruk-text)] shadow-xl"
        >
          <span className="font-mono font-semibold tabular-nums">
            {formatDuration(hoverMs)}
          </span>
          {hoverLyric && (
            <span className="max-w-[190px] truncate border-l border-white/15 pl-2 text-[var(--semruk-muted)]">
              {hoverLyric}
            </span>
          )}
        </div>
      )}

      {/* Expandable Liquid Glass Capsule Track */}
      <div
        ref={trackRef}
        onPointerEnter={(e) => setHoverRatio(computeRatioFromClientX(e.clientX))}
        onPointerMove={(e) => {
          const r = computeRatioFromClientX(e.clientX);
          setHoverRatio(r);
          if (dragRatio !== null) {
            setDragRatio(r);
          }
        }}
        onPointerLeave={() => {
          if (dragRatio === null) setHoverRatio(null);
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const r = computeRatioFromClientX(e.clientX);
          setDragRatio(r);
          setHoverRatio(r);
        }}
        onPointerUp={(e) => {
          if (dragRatio !== null) {
            const finalR = computeRatioFromClientX(e.clientX);
            onSeek(Math.round(finalR * safeDuration));
            setDragRatio(null);
          }
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        className={cn(
          "group relative w-full cursor-pointer overflow-hidden rounded-full border transition-all duration-200 select-none",
          isHovering
            ? compact
              ? "h-2.5 border-white/25 bg-white/15 backdrop-blur-md"
              : "h-3 border-white/25 bg-white/15 shadow-[inset_0_1px_1px_rgba(255,255,255,0.2)] backdrop-blur-md"
            : compact
              ? "h-1.5 border-transparent bg-white/15"
              : "h-2 border-transparent bg-white/15",
        )}
      >
        {/* Specular top rim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-white/25 opacity-60"
        />

        {/* Hover ghost preview fill */}
        {hoverRatio !== null && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 bg-white/15 transition-[width] duration-75"
            style={{ width: `${hoverRatio * 100}%` }}
          />
        )}

        {/* Active Album-Tinted Liquid Fill */}
        <div
          className="relative h-full rounded-full transition-[width] duration-100"
          style={{
            width: `${progressPct}%`,
            background: isEditorial
              ? "#F6F3EB"
              : "linear-gradient(90deg, rgba(var(--album-c1), 0.95), #F4F2EC)",
            boxShadow: isHovering
              ? "0 0 14px rgba(var(--album-c1), 0.65)"
              : undefined,
          }}
        >
          {/* Glowing thumb tip when hovered */}
          <span
            className={cn(
              "absolute right-0 top-1/2 -translate-y-1/2 rounded-full bg-white shadow-sm transition-all duration-150",
              isHovering
                ? compact
                  ? "h-2.5 w-2.5 opacity-100"
                  : "h-3 w-3 opacity-100"
                : "h-2 w-2 opacity-0",
            )}
          />
        </div>
      </div>
    </div>
  );
};
