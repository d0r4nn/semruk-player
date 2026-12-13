import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowUpDown,
  CopyCheck,
  Download,
  Layers,
  List,
  ListPlus,
  Pin,
  Play,
} from "lucide-react";
import { fetchPlaylistTracksRaw } from "@/services/spotifyApi";
import { CoverSquare } from "@/components/ui/CoverSquare";
import { EditorialTrackRow } from "@/components/playlist/EditorialTrackRow";
import {
  Carousel_001,
  type PerspectiveCarouselItem,
} from "@/components/ui/skiper-ui/skiper47";
import { MusicToggleButton } from "@/components/ui/skiper-ui/skiper25";
import {
  formatDuration,
  LIKED_PLAYLIST_ID,
  usePlayerStore,
} from "@/store/usePlayerStore";
import type { Playlist } from "@/types/music";
import { cn } from "@/lib/utils";

interface PlaylistViewProps {
  playlist: Playlist;
  onBack: () => void;
}

export const PlaylistView: React.FC<PlaylistViewProps> = ({
  playlist,
  onBack,
}) => {
  const {
    tracks,
    savedTracks,
    playlistTracksCache,
    playlistLoadingId,
    loadPlaylistTracks,
    playlistViewMode,
    setPlaylistViewMode,
    currentTrackId,
    isPlaying,
    previewTrackId,
    likedTrackIds,
    shortcuts,
    playTrack,
    playPlaylist,
    togglePreviewTrack,
    toggleLikeTrack,
    toggleShortcut,
    addToQueue,
    spotifyLoggedIn,
    removeDuplicatesFromPlaylist,
    showToast,
  } = usePlayerStore();

  type SortMode = "default" | "title" | "artist" | "duration";
  const [sortMode, setSortMode] = useState<SortMode>("default");
  const [rawEntries, setRawEntries] = useState<typeof tracks | null>(null);
  const [rawSnapshotId, setRawSnapshotId] = useState<string | undefined>(undefined);
  const [cleaningDuplicates, setCleaningDuplicates] = useState(false);

  useEffect(() => {
    void loadPlaylistTracks(playlist.id);
  }, [playlist.id, loadPlaylistTracks]);

  useEffect(() => {
    let cancelled = false;
    setRawEntries(null);
    setRawSnapshotId(undefined);

    if (
      !spotifyLoggedIn ||
      playlist.type !== "playlist" ||
      playlist.id === LIKED_PLAYLIST_ID ||
      playlist.id.startsWith("pl-")
    ) {
      return;
    }

    void fetchPlaylistTracksRaw(playlist.id)
      .then((res) => {
        if (!cancelled) {
          setRawEntries(res.tracks);
          setRawSnapshotId(res.snapshotId);
        }
      })
      .catch(() => {
        // ignore duplicate scan error
      });

    return () => {
      cancelled = true;
    };
  }, [playlist.id, playlist.type, spotifyLoggedIn]);

  const playlistTracks = useMemo(() => {
    if (playlist.id === LIKED_PLAYLIST_ID) {
      return savedTracks.length > 0
        ? savedTracks
        : tracks.filter((t) => likedTrackIds.includes(t.id));
    }
    const cached = playlistTracksCache[playlist.id];
    if (cached && cached.length > 0) return cached;
    return playlist.trackIds
      .map((id) => tracks.find((t) => t.id === id))
      .filter((t): t is NonNullable<typeof t> => Boolean(t));
  }, [
    playlist.id,
    playlist.trackIds,
    playlistTracksCache,
    tracks,
    savedTracks,
    likedTrackIds,
  ]);

  const [focusedCardId, setFocusedCardId] = useState<string>(
    playlistTracks[0]?.id ?? "",
  );

  useEffect(() => {
    if (!focusedCardId && playlistTracks[0]) {
      setFocusedCardId(playlistTracks[0].id);
    }
  }, [focusedCardId, playlistTracks]);

  const isLoadingTracks = playlistLoadingId === playlist.id;
  const isPlaylistPinned = shortcuts.some(
    (s) => s.kind === "playlist" && s.targetId === playlist.id,
  );

  const carouselItems: PerspectiveCarouselItem[] = useMemo(
    () =>
      playlistTracks.map((t) => ({
        id: t.id,
        src: t.coverUrl,
        alt: t.title,
        title: t.title,
        subtitle: t.artist,
        durationLabel: formatDuration(t.durationMs),
      })),
    [playlistTracks],
  );

  const focusedTrack =
    playlistTracks.find((t) => t.id === focusedCardId) ?? playlistTracks[0];

  const sortedTracks = useMemo(() => {
    if (sortMode === "default") return playlistTracks;
    const copy = [...playlistTracks];
    if (sortMode === "title") {
      copy.sort((a, b) => a.title.localeCompare(b.title, "tr-TR"));
    } else if (sortMode === "artist") {
      copy.sort((a, b) => a.artist.localeCompare(b.artist, "tr-TR"));
    } else if (sortMode === "duration") {
      copy.sort((a, b) => a.durationMs - b.durationMs);
    }
    return copy;
  }, [playlistTracks, sortMode]);

  const duplicateRemovals = useMemo(() => {
    const source = rawEntries ?? playlistTracks;
    const seen = new Set<string>();
    const removals: Array<{ uri: string; position: number }> = [];
    source.forEach((t, pos) => {
      const primaryArtist = (t.artist.split(",")[0] ?? t.artist)
        .trim()
        .toLowerCase();
      const key = `${t.title.trim().toLowerCase()}::${primaryArtist}`;
      if (seen.has(key)) {
        removals.push({
          uri: t.uri || `spotify:track:${t.id}`,
          position: pos,
        });
      } else {
        seen.add(key);
      }
    });
    return removals;
  }, [rawEntries, playlistTracks]);

  const handleCleanDuplicates = async () => {
    if (duplicateRemovals.length === 0 || cleaningDuplicates) return;
    setCleaningDuplicates(true);
    try {
      await removeDuplicatesFromPlaylist(
        playlist.id,
        duplicateRemovals,
        rawSnapshotId,
      );
      const removedPos = new Set(duplicateRemovals.map((r) => r.position));
      if (rawEntries) {
        setRawEntries(rawEntries.filter((_, idx) => !removedPos.has(idx)));
      }
    } catch {
      showToast("Tekrarlanan parçalar temizlenirken hata oluştu.");
    } finally {
      setCleaningDuplicates(false);
    }
  };

  const triggerDownload = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    const payload = {
      title: playlist.title,
      owner: playlist.owner,
      exportedAt: new Date().toISOString(),
      trackCount: sortedTracks.length,
      tracks: sortedTracks.map((t) => ({
        title: t.title,
        artist: t.artist,
        album: t.album,
        durationMs: t.durationMs,
        uri: t.uri,
      })),
    };
    const safeName = playlist.title.replace(/[\\/:*?"<>|]/g, "_");
    triggerDownload(
      `${safeName}.json`,
      JSON.stringify(payload, null, 2),
      "application/json;charset=utf-8",
    );
    showToast(`"${playlist.title}.json" dışa aktarıldı.`);
  };

  const handleExportCsv = () => {
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = [
      ["Baslik", "Sanatci", "Album", "Sure", "URI"].join(","),
      ...sortedTracks.map((t) =>
        [
          esc(t.title),
          esc(t.artist),
          esc(t.album),
          esc(formatDuration(t.durationMs)),
          esc(t.uri),
        ].join(","),
      ),
    ];
    const safeName = playlist.title.replace(/[\\/:*?"<>|]/g, "_");
    triggerDownload(
      `${safeName}.csv`,
      `\uFEFF${rows.join("\n")}`,
      "text/csv;charset=utf-8",
    );
    showToast(`"${playlist.title}.csv" dışa aktarıldı.`);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-44 pt-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="semruk-card semruk-card-hover inline-flex cursor-pointer items-center gap-2 !rounded-full px-3.5 py-1.5 text-xs font-medium text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Kitaplığa Dön
        </button>

        {/* 2-Mode Switcher */}
        <div className="semruk-card inline-flex items-center !rounded-full p-1">
          <button
            type="button"
            onClick={() => setPlaylistViewMode("list")}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
              playlistViewMode === "list"
                ? "bg-[#F4F2EC] text-[#0E0E10]"
                : "text-[#8E8C86] hover:text-[#F4F2EC]",
            )}
          >
            <List className="h-3.5 w-3.5" />
            Mod 1: Liste
          </button>
          <button
            type="button"
            onClick={() => setPlaylistViewMode("cards")}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
              playlistViewMode === "cards"
                ? "bg-[#F4F2EC] text-[#0E0E10]"
                : "text-[#8E8C86] hover:text-[#F4F2EC]",
            )}
          >
            <Layers className="h-3.5 w-3.5" />
            Mod 2: Kartlar
          </button>
        </div>
      </div>

      {/* Playlist Header */}
      <div className="semruk-card p-6">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end">
          <CoverSquare
            src={playlist.coverUrl}
            alt={playlist.title}
            size={140}
            rounded="rounded-2xl"
          />
          <div className="min-w-0 flex-1 space-y-2.5">
            <span className="inline-block rounded-full border border-[#26262C] bg-[#1B1B20] px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wider text-[#8E8C86]">
              {playlist.type === "album" ? "Albüm" : "Çalma Listesi"}
            </span>
            <h1 className="text-[26px] font-bold leading-tight tracking-[-0.03em] text-[#F4F2EC]">
              {playlist.title}
            </h1>
            <p className="text-sm text-[#8E8C86]">{playlist.description}</p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => playPlaylist(playlist.id)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#F4F2EC] px-5 py-2 text-xs font-bold text-[#0E0E10] transition-opacity hover:opacity-90"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Tümünü Çal
              </button>

              <button
                type="button"
                onClick={() =>
                  toggleShortcut({ kind: "playlist", targetId: playlist.id })
                }
                className={cn(
                  "inline-flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition-colors",
                  isPlaylistPinned
                    ? "border-[#F4F2EC]/60 bg-[#24242B] text-[#F4F2EC]"
                    : "border-[#26262C] bg-[#1B1B20] text-[#8E8C86] hover:border-[#3A3A42] hover:text-[#F4F2EC]",
                )}
              >
                <Pin
                  className={cn(
                    "h-3.5 w-3.5",
                    isPlaylistPinned && "fill-current",
                  )}
                />
                {isPlaylistPinned ? "Kısayollarda Sabit" : "Kısayola Ekle"}
              </button>

              <span className="text-xs text-[#8E8C86]">
                {playlist.owner} • {playlistTracks.length} parça
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Akıllı Liste Stüdyosu */}
      <div className="semruk-card flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-[var(--semruk-muted)]">
            <ArrowUpDown className="h-3.5 w-3.5" />
            Sırala:
          </span>
          {(
            [
              ["default", "Varsayılan"],
              ["title", "A → Z"],
              ["artist", "Sanatçı"],
              ["duration", "Süre"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSortMode(id)}
              className={cn(
                "cursor-pointer rounded-full px-2.5 py-1 text-xs transition-colors",
                sortMode === id
                  ? "bg-[#F4F2EC] font-semibold text-[#0E0E10]"
                  : "text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {playlist.type === "playlist" && playlist.id !== LIKED_PLAYLIST_ID ? (
            <button
              type="button"
              disabled={duplicateRemovals.length === 0 || cleaningDuplicates}
              onClick={() => void handleCleanDuplicates()}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                duplicateRemovals.length > 0
                  ? "cursor-pointer border-[#1ED760]/40 bg-[#1ED760]/12 text-[#1ED760] hover:bg-[#1ED760]/20"
                  : "cursor-default border-[var(--semruk-border)] text-[var(--semruk-muted)] opacity-70",
              )}
            >
              <CopyCheck className="h-3.5 w-3.5" />
              {cleaningDuplicates
                ? "Temizleniyor..."
                : duplicateRemovals.length > 0
                  ? `${duplicateRemovals.length} Tekrar Temizle`
                  : "Tekrar Yok"}
            </button>
          ) : null}

          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--semruk-border)] px-2.5 py-1 text-xs text-[var(--semruk-muted)] transition-colors hover:text-[var(--semruk-text)]"
          >
            <Download className="h-3 w-3" />
            JSON
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--semruk-border)] px-2.5 py-1 text-xs text-[var(--semruk-muted)] transition-colors hover:text-[var(--semruk-text)]"
          >
            <Download className="h-3 w-3" />
            CSV
          </button>
        </div>
      </div>

      {isLoadingTracks && playlistTracks.length === 0 ? (
        <div className="semruk-card py-12 text-center text-sm text-[var(--semruk-muted)]">
          Spotify parçaları yükleniyor...
        </div>
      ) : playlistViewMode === "list" ? (
        <motion.div
          key="list-mode"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="semruk-card overflow-hidden"
        >
          {sortedTracks.map((track, idx) => {
            const isCurrent = currentTrackId === track.id;
            const isLiked = likedTrackIds.includes(track.id);
            const isPinned = shortcuts.some(
              (s) => s.kind === "track" && s.targetId === track.id,
            );

            return (
              <EditorialTrackRow
                key={`${track.id}-${idx}`}
                track={track}
                index={idx}
                isCurrent={isCurrent}
                isPlaying={isPlaying}
                isPreviewing={previewTrackId === track.id}
                isLiked={isLiked}
                isPinned={isPinned}
                onPlay={() =>
                  playTrack(
                    track.id,
                    sortedTracks.slice(idx + 1).map((t) => t.id),
                  )
                }
                onTogglePreview={() => togglePreviewTrack(track.id)}
                onToggleLike={() => toggleLikeTrack(track.id)}
                onTogglePin={() =>
                  toggleShortcut({ kind: "track", targetId: track.id })
                }
                onAddToQueue={() => addToQueue(track.id)}
              />
            );
          })}
        </motion.div>
      ) : (
        <motion.div
          key="cards-mode"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="semruk-card flex flex-col items-center justify-center px-4 py-6"
        >
          <Carousel_001
            images={carouselItems}
            showPagination
            showNavigation
            activeId={currentTrackId}
            onActiveChange={(item) => setFocusedCardId(item.id)}
            onItemClick={(item) => playTrack(item.id)}
            renderBadge={(item) => (
              <div onClick={(e) => e.stopPropagation()}>
                <MusicToggleButton
                  size="sm"
                  isPlaying={previewTrackId === item.id}
                  onToggle={() => togglePreviewTrack(item.id)}
                />
              </div>
            )}
          />

          {focusedTrack && (
            <div className="mt-2 flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-[#26262C] bg-[#16161B] px-5 py-3">
              <div className="mr-2 text-center sm:text-left">
                <p className="text-sm font-semibold text-[#F4F2EC]">
                  {focusedTrack.title}
                </p>
                <p className="text-xs text-[#8E8C86]">
                  {focusedTrack.artist} • {focusedTrack.album}
                </p>
              </div>
              <button
                type="button"
                onClick={() => playTrack(focusedTrack.id)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#F4F2EC] px-4 py-1.5 text-xs font-bold text-[#0E0E10] transition-opacity hover:opacity-90"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Çal
              </button>
              <button
                type="button"
                onClick={() => addToQueue(focusedTrack.id)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#26262C] bg-[#1B1B20] px-3.5 py-1.5 text-xs text-[#8E8C86] transition-colors hover:border-[#3A3A42] hover:text-[#F4F2EC]"
              >
                <ListPlus className="h-3.5 w-3.5" />
                Sıraya Ekle
              </button>
              <button
                type="button"
                onClick={() =>
                  toggleShortcut({ kind: "track", targetId: focusedTrack.id })
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#26262C] bg-[#1B1B20] px-3.5 py-1.5 text-xs text-[#8E8C86] transition-colors hover:border-[#3A3A42] hover:text-[#F4F2EC]"
              >
                <Pin className="h-3.5 w-3.5" />
                Sabitle
              </button>
            </div>
          )}
        </motion.div>
      )}
    </div>
  );
};
