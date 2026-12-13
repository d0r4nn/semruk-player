import React from "react";
import { motion } from "framer-motion";
import { Heart, ListPlus, Mic2, Pin, Radio } from "lucide-react";
import { CoverSquare } from "@/components/ui/CoverSquare";
import { MusicToggleButton } from "@/components/ui/skiper-ui/skiper25";
import { formatDuration, usePlayerStore } from "@/store/usePlayerStore";
import type { Track } from "@/types/music";
import { cn } from "@/lib/utils";

interface EditorialTrackRowProps {
  track: Track;
  index: number;
  isCurrent: boolean;
  isPlaying: boolean;
  isPreviewing: boolean;
  isLiked: boolean;
  isPinned: boolean;
  onPlay: () => void;
  onTogglePreview: () => void;
  onToggleLike: () => void;
  onTogglePin: () => void;
  onAddToQueue: () => void;
}

export const EditorialTrackRow: React.FC<EditorialTrackRowProps> = ({
  track,
  index,
  isCurrent,
  isPlaying,
  isPreviewing,
  isLiked,
  isPinned,
  onPlay,
  onTogglePreview,
  onToggleLike,
  onTogglePin,
  onAddToQueue,
}) => {
  const openNowPlaying = usePlayerStore((s) => s.openNowPlaying);
  const openArtistByName = usePlayerStore((s) => s.openArtistByName);
  const startTrackRadio = usePlayerStore((s) => s.startTrackRadio);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onPlay}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onPlay();
        }
      }}
      className={cn(
        "group flex h-[60px] cursor-pointer items-center gap-3.5 border-b border-[var(--semruk-border)] px-4 transition-colors last:border-b-0 hover:bg-white/[0.05] focus-visible:bg-white/[0.05] focus-visible:outline-none",
        isCurrent && "bg-white/[0.04]",
      )}
    >
      {/* Track number or #1ED760 live animated equalizer */}
      <div className="flex w-5 shrink-0 items-center justify-center">
        {isCurrent && isPlaying ? (
          <div
            aria-label="Şu an çalıyor"
            className="flex h-3.5 items-end gap-[2px]"
          >
            {[0, 1, 2].map((bar) => (
              <motion.span
                key={bar}
                animate={{ height: [4, 12 - bar * 2, 5, 13, 4] }}
                transition={{
                  repeat: Infinity,
                  duration: 0.78 + bar * 0.16,
                  ease: "easeInOut",
                }}
                className="w-[2px] rounded-full bg-[#1ED760]"
              />
            ))}
          </div>
        ) : (
          <span
            className={cn(
              "text-xs tabular-nums",
              isCurrent
                ? "font-semibold text-[var(--semruk-text)]"
                : "text-[var(--semruk-muted)]",
            )}
          >
            {index + 1}
          </span>
        )}
      </div>

      <CoverSquare src={track.coverUrl} alt={track.title} size={40} />

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-[var(--semruk-text)]">
          {track.title}
        </p>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void openArtistByName(track.artist);
          }}
          title={`${track.artist} sayfasına git`}
          className="block max-w-full cursor-pointer truncate text-left text-xs text-[var(--semruk-muted)] transition-colors hover:text-[var(--semruk-text)] hover:underline"
        >
          {track.artist}
        </button>
      </div>

      <span className="hidden md:block w-44 shrink-0 truncate text-xs text-[var(--semruk-muted)]">
        {track.album}
      </span>

      <div
        className="flex shrink-0 items-center gap-1"
        onClick={(e) => e.stopPropagation()}
      >
        {isCurrent && (
          <button
            type="button"
            onClick={openNowPlaying}
            title="Şarkı Sözleri & Sahne (L)"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--semruk-muted)] transition-colors hover:bg-white/10 hover:text-[var(--semruk-text)]"
          >
            <Mic2 className="h-3.5 w-3.5" />
          </button>
        )}

        <MusicToggleButton
          size="sm"
          isPlaying={isPreviewing}
          onToggle={onTogglePreview}
          title="Nakarattan önizle"
        />

        <button
          type="button"
          onClick={onToggleLike}
          title={isLiked ? "Beğeniden çıkar" : "Beğen"}
          className={cn(
            "flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-white/10",
            isLiked
              ? "text-[var(--semruk-text)]"
              : "text-[var(--semruk-muted)] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 hover:text-[var(--semruk-text)]",
          )}
        >
          <Heart className={cn("h-4 w-4", isLiked && "fill-current")} />
        </button>

        <button
          type="button"
          onClick={onTogglePin}
          title={isPinned ? "Kısayoldan kaldır" : "Kitaplık kısayoluna sabitle"}
          className={cn(
            "flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-white/10",
            isPinned
              ? "text-[var(--semruk-text)]"
              : "text-[var(--semruk-muted)] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 hover:text-[var(--semruk-text)]",
          )}
        >
          <Pin className={cn("h-3.5 w-3.5", isPinned && "fill-current")} />
        </button>

        <button
          type="button"
          onClick={() => void startTrackRadio(track)}
          title="Bu parçadan radyo başlat"
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--semruk-muted)] opacity-0 transition-colors hover:bg-white/10 hover:text-[var(--semruk-text)] group-hover:opacity-100 group-focus-within:opacity-100"
        >
          <Radio className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onAddToQueue}
          title="Sıraya ekle"
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--semruk-muted)] opacity-0 transition-colors hover:bg-white/10 hover:text-[var(--semruk-text)] group-hover:opacity-100 group-focus-within:opacity-100"
        >
          <ListPlus className="h-4 w-4" />
        </button>
      </div>

      <span className="w-11 shrink-0 text-right text-xs tabular-nums text-[var(--semruk-muted)]">
        {formatDuration(track.durationMs)}
      </span>
    </div>
  );
};
