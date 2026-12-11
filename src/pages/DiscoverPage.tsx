import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Check,
  CheckCircle2,
  FolderPlus,
  Heart,
  ListPlus,
  Play,
  RotateCcw,
  X,
} from "lucide-react";
import {
  InfiniteSwipeDeck,
  type CardSwipeItem,
  type InfiniteSwipeDeckHandle,
} from "@/components/ui/skiper-ui/skiper48";
import { MusicToggleButton } from "@/components/ui/skiper-ui/skiper25";
import { useCoverPreloader } from "@/hooks/useCoverPreloader";
import { formatDuration, usePlayerStore } from "@/store/usePlayerStore";
import { cn } from "@/lib/utils";

export const DiscoverPage: React.FC = () => {
  const {
    discoverDeck,
    discoverLoading,
    discoverSourceLabel,
    playlists,
    likedTrackIds,
    previewTrackId,
    settings,
    consumeDiscoverCard,
    resetDiscoverDeck,
    togglePreviewTrack,
    stopPreview,
    playTrack,
    addToQueue,
    addTrackToPlaylist,
  } = usePlayerStore();

  const deckRef = useRef<InfiniteSwipeDeckHandle>(null);
  const [dragProgress, setDragProgress] = useState(0);
  const [feedbackLabel, setFeedbackLabel] = useState<string | null>(null);
  const [playlistMenuOpen, setPlaylistMenuOpen] = useState(false);

  const upcomingTracks = useMemo(
    () => discoverDeck.slice(0, 10).map((d) => d.track),
    [discoverDeck],
  );
  const { cachedCount, totalCount, getResolvedCoverUrl } =
    useCoverPreloader(upcomingTracks);

  const activeEntry = discoverDeck[0];
  const activeTrack = activeEntry?.track;

  // Auto-preview active Discover card when enabled in Settings
  useEffect(() => {
    if (!settings.discoverAutoPreview || !activeTrack) return;
    togglePreviewTrack(activeTrack.id, true);
  }, [activeEntry?.deckUid, settings.discoverAutoPreview]);

  // Stop discover preview cleanly when leaving DiscoverPage
  useEffect(() => {
    return () => {
      stopPreview();
    };
  }, []);

  // Keyboard ArrowLeft (Heart/Like) & ArrowRight (Cross/Pass) on DiscoverPage
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        deckRef.current?.swipe("left");
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        deckRef.current?.swipe("right");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const swipeItems: CardSwipeItem[] = useMemo(
    () =>
      discoverDeck.slice(0, 5).map((entry) => ({
        id: entry.track.id,
        deckUid: entry.deckUid,
        src: getResolvedCoverUrl(entry.track.coverUrl),
        alt: entry.track.title,
        title: entry.track.title,
        artist: entry.track.artist,
        album: entry.track.album,
        tag: entry.track.genre
          ? `${entry.track.genre} • ${formatDuration(entry.track.durationMs)}`
          : formatDuration(entry.track.durationMs),
      })),
    [discoverDeck, getResolvedCoverUrl],
  );

  const showFeedback = (text: string) => {
    setFeedbackLabel(text);
    setTimeout(() => setFeedbackLabel(null), 950);
  };

  const handleLeftLike = () => {
    setPlaylistMenuOpen(false);
    consumeDiscoverCard("like");
    showFeedback("Beğenilenlere Eklendi ♥");
  };

  const handleRightPass = () => {
    setPlaylistMenuOpen(false);
    consumeDiscoverCard("pass");
    showFeedback("Geçildi ✕");
  };

  const userPlaylists = useMemo(
    () => playlists.filter((p) => p.type === "playlist"),
    [playlists],
  );

  const leftPull = Math.max(0, -dragProgress);
  const rightPull = Math.max(0, dragProgress);

  return (
    <div className="mx-auto flex max-w-5xl flex-col items-center pb-44 pt-6">
      {/* Header Row */}
      <div className="mb-6 flex w-full flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold leading-tight tracking-[-0.03em] text-[#F4F2EC]">
            Şarkı Keşfet
          </h1>
          <p className="mt-0.5 text-[13px] text-[#8E8C86]">
            {discoverSourceLabel} • Sola (←) beğen, sağa (→) geç
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="semruk-card inline-flex items-center gap-1.5 !rounded-full px-3 py-1.5 text-[11px] tabular-nums text-[var(--semruk-muted)]">
            <CheckCircle2 className="h-3.5 w-3.5 text-[var(--semruk-text)]" />
            <span>
              {cachedCount}/{totalCount} kapak önbellekte
            </span>
          </div>

          <button
            type="button"
            disabled={discoverLoading}
            onClick={resetDiscoverDeck}
            title="Yeni 10'lu Öneri Destesi Yükle"
            className="semruk-card semruk-card-hover inline-flex cursor-pointer items-center gap-1.5 !rounded-full px-3 py-1.5 text-xs text-[var(--semruk-muted)] hover:text-[var(--semruk-text)] disabled:opacity-50"
          >
            <RotateCcw
              className={cn("h-3.5 w-3.5", discoverLoading && "animate-spin")}
            />
            {discoverLoading ? "Yükleniyor..." : "Yeni 10'lu"}
          </button>
        </div>
      </div>

      {/* 3-Column Tactile Arena: Far Left Heart | Infinite Card Stack | Far Right Cross */}
      <div className="relative flex w-full items-center justify-between gap-4 px-2 sm:px-6">
        {/* FAR LEFT: KALP (BEĞEN) */}
        <motion.button
          type="button"
          onClick={() => deckRef.current?.swipe("left")}
          title="Sola kaydır / Beğen (←)"
          animate={{
            scale: 1 + leftPull * 0.2,
          }}
          transition={{ type: "spring", stiffness: 360, damping: 24 }}
          className={cn(
            "flex h-16 w-16 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border transition-colors sm:h-20 sm:w-20",
            leftPull > 0.25
              ? "border-[#F4F2EC] bg-[#F4F2EC] text-[#08080B]"
              : "semruk-card semruk-card-hover text-[var(--semruk-text)]",
          )}
        >
          <Heart className={cn("h-6 w-6", leftPull > 0.25 && "fill-current")} />
          <span className="text-[10px] font-semibold uppercase tracking-wider">
            Beğen
          </span>
        </motion.button>

        {/* CENTER: INFINITE SWIPE STACK */}
        <div className="relative flex flex-1 flex-col items-center justify-center py-2">
          {feedbackLabel && (
            <div className="pointer-events-none absolute -top-3 z-40 rounded-full border border-[#26262C] bg-[#16161B] px-3.5 py-1 text-xs font-medium text-[#F4F2EC] shadow-md">
              {feedbackLabel}
            </div>
          )}

          <InfiniteSwipeDeck
            ref={deckRef}
            items={swipeItems}
            onSwipeLeftLike={handleLeftLike}
            onSwipeRightPass={handleRightPass}
            onDragProgress={setDragProgress}
            renderSlideTopRight={(item) => (
              <MusicToggleButton
                size="sm"
                isPlaying={previewTrackId === item.id}
                onToggle={() => togglePreviewTrack(item.id)}
                title="Önizlemeyi Aç / Kapat"
              />
            )}
            renderSlideFooter={(item) => {
              const isLiked = likedTrackIds.includes(item.id);
              return (
                <div className="flex items-center justify-between text-[11px] text-[#8E8C86]">
                  <span>← Beğen &nbsp;|&nbsp; Geç →</span>
                  <span>{isLiked ? "♥ Kütüphanede" : "Sürükle"}</span>
                </div>
              );
            }}
          />
        </div>

        {/* FAR RIGHT: ÇARPI (GEÇ) */}
        <motion.button
          type="button"
          onClick={() => deckRef.current?.swipe("right")}
          title="Sağa kaydır / Geç (→)"
          animate={{
            scale: 1 + rightPull * 0.2,
          }}
          transition={{ type: "spring", stiffness: 360, damping: 24 }}
          className={cn(
            "flex h-16 w-16 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border transition-colors sm:h-20 sm:w-20",
            rightPull > 0.25
              ? "border-[#F4F2EC] bg-[#24242B] text-[#F4F2EC]"
              : "semruk-card semruk-card-hover text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]",
          )}
        >
          <X className="h-6 w-6" />
          <span className="text-[10px] font-semibold uppercase tracking-wider">
            Geç
          </span>
        </motion.button>
      </div>

      {/* Bottom Secondary Actions + Quick Add to Playlist */}
      {activeTrack && (
        <div className="relative mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => playTrack(activeTrack.id)}
            title="Tam Parça Çal"
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-[#F4F2EC] px-5 text-xs font-bold text-[#0E0E10] transition-opacity hover:opacity-90"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Tam Çal
          </button>

          <button
            type="button"
            onClick={() => {
              addToQueue(activeTrack.id);
              showFeedback("Sıraya eklendi");
            }}
            title="Sıraya Ekle"
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-[#26262C] bg-[#16161B] px-4 text-xs font-medium text-[#8E8C86] transition-colors hover:border-[#3A3A42] hover:text-[#F4F2EC]"
          >
            <ListPlus className="h-4 w-4" />
            Sıraya Ekle
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setPlaylistMenuOpen((v) => !v)}
              title="Çalma Listesine Ekle"
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-[#26262C] bg-[#16161B] px-4 text-xs font-medium text-[#8E8C86] transition-colors hover:border-[#3A3A42] hover:text-[#F4F2EC]"
            >
              <FolderPlus className="h-4 w-4" />
              Listeye Ekle
            </button>

            {playlistMenuOpen && (
              <div className="absolute bottom-12 left-1/2 z-40 w-56 -translate-x-1/2 overflow-hidden rounded-xl border border-[#26262C] bg-[#151519] p-1.5 shadow-xl">
                <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#8E8C86]">
                  Çalma Listesi Seç
                </p>
                <div className="max-h-44 overflow-y-auto">
                  {userPlaylists.map((pl) => {
                    const already = pl.trackIds.includes(activeTrack.id);
                    return (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={async () => {
                          const ok = await addTrackToPlaylist(
                            pl.id,
                            activeTrack.id,
                          );
                          setPlaylistMenuOpen(false);
                          if (ok) showFeedback(`"${pl.title}" listesine eklendi`);
                        }}
                        className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-[#F4F2EC] hover:bg-[#1E1E24]"
                      >
                        <span className="truncate pr-2">{pl.title}</span>
                        {already && <Check className="h-3.5 w-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
