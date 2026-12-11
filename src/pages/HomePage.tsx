import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  Disc3,
  Mic2,
  Pause,
  Play,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { CoverSquare } from "@/components/ui/CoverSquare";
import { EditorialTrackRow } from "@/components/playlist/EditorialTrackRow";
import { MusicToggleButton } from "@/components/ui/skiper-ui/skiper25";
import { useAlbumPalette } from "@/lib/coverColor";
import { cn } from "@/lib/utils";
import { usePlayerStore } from "@/store/usePlayerStore";
import type { Playlist, Track } from "@/types/music";

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return "Günaydın";
  if (hour >= 12 && hour < 18) return "İyi günler";
  if (hour >= 18 && hour < 22) return "İyi akşamlar";
  return "İyi geceler";
}

const HorizontalShelf: React.FC<{
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, subtitle, action, children }) => {
  const railRef = useRef<HTMLDivElement>(null);

  const scrollByAmount = (dir: "left" | "right") => {
    const el = railRef.current;
    if (!el) return;
    const amount = Math.max(320, el.clientWidth * 0.72);
    el.scrollBy({
      left: dir === "left" ? -amount : amount,
      behavior: "smooth",
    });
  };

  return (
    <section className="space-y-3.5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-semibold tracking-[-0.02em] text-[var(--semruk-text)]">
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs text-[var(--semruk-muted)]">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-2">
          {action}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => scrollByAmount("left")}
              aria-label={`${title} sola kaydır`}
              className="semruk-card semruk-card-hover flex h-7 w-7 cursor-pointer items-center justify-center !rounded-full text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => scrollByAmount("right")}
              aria-label={`${title} sağa kaydır`}
              className="semruk-card semruk-card-hover flex h-7 w-7 cursor-pointer items-center justify-center !rounded-full text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div
        ref={railRef}
        className="no-scrollbar flex gap-4 overflow-x-auto pb-1.5"
      >
        {children}
      </div>
    </section>
  );
};

export const HomePage: React.FC = () => {
  const {
    tracks,
    topTracks,
    topArtists,
    recentTracks,
    playlists,
    savedAlbums,
    currentTrackId,
    liveTrack,
    isPlaying,
    previewTrackId,
    likedTrackIds,
    shortcuts,
    wsConnected,
    soloistLoggedIn,
    soloistStatus,
    spotifyLoggedIn,
    spotifyUser,
    searchResults,
    searchLoading,
    settings,
    searchCatalog,
    clearSearch,
    playTrack,
    playPlaylist,
    playArtistTopTracks,
    togglePlayPause,
    togglePreviewTrack,
    toggleLikeTrack,
    toggleShortcut,
    addToQueue,
    openPlaylist,
    openNowPlaying,
    setActivePage,
  } = usePlayerStore();

  const [query, setQuery] = useState("");
  const isEditorial = settings.theme === "editorial-luxury";

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      clearSearch();
      return;
    }
    if (!spotifyLoggedIn) return;
    const t = setTimeout(() => {
      void searchCatalog(q);
    }, 340);
    return () => clearTimeout(t);
  }, [query, spotifyLoggedIn, searchCatalog, clearSearch]);

  const activeTrack: Track | undefined = useMemo(() => {
    if (wsConnected && soloistLoggedIn && liveTrack && !previewTrackId) {
      return liveTrack;
    }
    return tracks.find((t) => t.id === currentTrackId) ?? topTracks[0] ?? tracks[0];
  }, [
    wsConnected,
    soloistLoggedIn,
    liveTrack,
    previewTrackId,
    tracks,
    currentTrackId,
    topTracks,
  ]);

  const heroTrack = activeTrack ?? topTracks[0] ?? tracks[0];
  const heroPalette = useAlbumPalette(heroTrack?.coverUrl);
  const heroIsActivePlaying =
    Boolean(heroTrack) && activeTrack?.id === heroTrack?.id && isPlaying;

  const userOnlyPlaylists = useMemo(
    () => playlists.filter((p) => p.type === "playlist"),
    [playlists],
  );

  const quickLaunchTiles = useMemo(() => {
    if (shortcuts.length >= 2) {
      return shortcuts.slice(0, 4).map((sc) => ({
        id: sc.id,
        kind: sc.kind,
        targetId: sc.targetId,
        title: sc.title,
        subtitle: sc.subtitle,
        coverUrl: sc.coverUrl,
      }));
    }
    return playlists.slice(0, 4).map((pl) => ({
      id: `ql-${pl.id}`,
      kind: "playlist" as const,
      targetId: pl.id,
      title: pl.title,
      subtitle: pl.type === "album" ? "Albüm" : pl.owner,
      coverUrl: pl.coverUrl,
    }));
  }, [shortcuts, playlists]);

  const filteredTracks = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    if (spotifyLoggedIn && searchResults) return searchResults.tracks;
    return tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q),
    );
  }, [tracks, query, spotifyLoggedIn, searchResults]);

  const filteredPlaylists = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    if (spotifyLoggedIn && searchResults) {
      return searchResults.playlists.slice(0, 8);
    }
    return playlists.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q),
    );
  }, [playlists, query, spotifyLoggedIn, searchResults]);

  const renderShelfPlaylistCard = (pl: Playlist, idx: number, badge?: string) => (
    <motion.div
      key={pl.id}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(idx * 0.03, 0.24) }}
      onClick={() => openPlaylist(pl.id)}
      className="semruk-card semruk-card-hover group w-[178px] shrink-0 cursor-pointer p-3"
    >
      <div className="relative overflow-hidden rounded-[var(--semruk-radius-sm)]">
        <img
          src={pl.coverUrl}
          alt={pl.title}
          loading="lazy"
          className="aspect-square w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
        />
        {badge && (
          <span className="absolute left-2 top-2 rounded-full border border-white/15 bg-black/65 px-2 py-0.5 text-[10px] font-medium text-[#F4F2EC] backdrop-blur-md">
            {badge}
          </span>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            playPlaylist(pl.id);
          }}
          title="Listeyi oynat"
          className="absolute bottom-2.5 right-2.5 flex h-10 w-10 translate-y-1 cursor-pointer items-center justify-center rounded-full bg-[#F4F2EC] text-[#08080B] opacity-0 shadow-lg transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100"
        >
          <Play className="h-4 w-4 translate-x-[1px] fill-current" />
        </button>
      </div>

      <div className="mt-2.5 min-w-0">
        <p className="truncate text-[13.5px] font-semibold text-[var(--semruk-text)]">
          {pl.title}
        </p>
        <p className="mt-0.5 truncate text-xs text-[var(--semruk-muted)]">
          {pl.trackIds.length > 0 ? `${pl.trackIds.length} parça • ` : ""}
          {pl.owner}
        </p>
      </div>
    </motion.div>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-9 pb-44 pt-6">
      {/* Header + Search */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] text-[var(--semruk-text)] sm:text-[31px]">
              {spotifyUser?.displayName
                ? `${getTimeGreeting()}, ${spotifyUser.displayName}`
                : getTimeGreeting()}
            </h1>

            {wsConnected && (
              <button
                type="button"
                onClick={() => setActivePage("settings")}
                className="semruk-card semruk-card-hover inline-flex cursor-pointer items-center gap-1.5 !rounded-full px-3 py-1 text-[11px] text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
              >
                <span
                  className={
                    soloistLoggedIn
                      ? "h-1.5 w-1.5 rounded-full bg-[#1ED760]"
                      : "h-1.5 w-1.5 rounded-full bg-amber-400"
                  }
                />
                {soloistLoggedIn
                  ? `${soloistStatus?.device_name ?? "Soloist"} Bağlı`
                  : "Connect Eşleştirmesi Bekleniyor"}
              </button>
            )}
          </div>
          <p className="mt-0.5 text-[13px] text-[var(--semruk-muted)]">
            {spotifyLoggedIn
              ? "Spotify hesabın bağlı • Canlı katalog ve Soloist ses motoru"
              : "Semruk Player masaüstü istemcisi"}
          </p>
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--semruk-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              spotifyLoggedIn
                ? "Spotify'da şarkı, sanatçı veya liste ara..."
                : "Şarkı, sanatçı veya liste ara..."
            }
            aria-label="Şarkı, sanatçı veya liste ara"
            className="semruk-card h-10 w-full !rounded-full pl-10 pr-9 text-sm text-[var(--semruk-text)] placeholder:text-[var(--semruk-muted)] transition-colors focus:border-[var(--semruk-border-hover)] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Aramayı temizle"
              className="absolute right-3 top-1/2 flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Search Mode */}
      {query.trim() ? (
        <div className="space-y-8">
          {filteredPlaylists.length > 0 && (
            <section className="space-y-3.5">
              <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--semruk-text)]">
                Listeler ve Albümler
              </h2>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                {filteredPlaylists.map((playlist, idx) => (
                  <motion.div
                    key={playlist.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.03 }}
                    onClick={() => openPlaylist(playlist.id)}
                    className="semruk-card semruk-card-hover group flex cursor-pointer items-center gap-3.5 p-2.5"
                  >
                    <CoverSquare
                      src={playlist.coverUrl}
                      alt={playlist.title}
                      size={52}
                      rounded={isEditorial ? "rounded-md" : "rounded-xl"}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[var(--semruk-text)]">
                        {playlist.title}
                      </p>
                      <p className="truncate text-xs text-[var(--semruk-muted)]">
                        {playlist.type === "album" ? "Albüm" : playlist.owner}
                      </p>
                    </div>
                  </motion.div>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-3.5">
            <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--semruk-text)]">
              {searchLoading ? "Spotify'da aranıyor..." : "Arama Sonuçları"}
            </h2>
            <div className="semruk-card overflow-hidden">
              {filteredTracks.map((track, idx) => (
                <EditorialTrackRow
                  key={track.id}
                  track={track}
                  index={idx}
                  isCurrent={currentTrackId === track.id}
                  isPlaying={isPlaying}
                  isPreviewing={previewTrackId === track.id}
                  isLiked={likedTrackIds.includes(track.id)}
                  isPinned={shortcuts.some(
                    (s) => s.kind === "track" && s.targetId === track.id,
                  )}
                  onPlay={() => playTrack(track.id)}
                  onTogglePreview={() => togglePreviewTrack(track.id)}
                  onToggleLike={() => toggleLikeTrack(track.id)}
                  onTogglePin={() =>
                    toggleShortcut({ kind: "track", targetId: track.id })
                  }
                  onAddToQueue={() => addToQueue(track.id)}
                />
              ))}
              {filteredTracks.length === 0 && !searchLoading && (
                <div className="py-10 text-center text-sm text-[var(--semruk-muted)]">
                  &ldquo;{query}&rdquo; için eşleşen şarkı bulunamadı.
                </div>
              )}
            </div>
          </section>
        </div>
      ) : (
        <>
          {/* Module 1: Canlı Hero Bento Vitrin */}
          {heroTrack && (
            <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Left 7 cols: Hero Featured Card */}
              <div
                className="semruk-card relative overflow-hidden p-5 sm:p-6 lg:col-span-7"
                style={{
                  borderColor: `rgba(${heroPalette.primary}, 0.28)`,
                }}
              >
                {/* Album-tinted atmospheric wash inside Hero card */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 overflow-hidden"
                >
                  <img
                    src={heroTrack.coverUrl}
                    alt=""
                    className="h-full w-full scale-125 object-cover opacity-20 blur-3xl"
                  />
                  <div
                    className="absolute inset-0"
                    style={{
                      background: `radial-gradient(circle at 18% 25%, rgba(${heroPalette.primary}, 0.34), transparent 58%), linear-gradient(120deg, rgba(10,10,14,0.82), rgba(10,10,14,0.92))`,
                    }}
                  />
                </div>

                <div className="relative z-10 flex h-full flex-col justify-between gap-5 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-4 sm:gap-5">
                    <div
                      onClick={openNowPlaying}
                      className="group relative shrink-0 cursor-pointer"
                      title="Şarkı Sözleri & Sahneyi Aç (L)"
                    >
                      <CoverSquare
                        src={heroTrack.coverUrl}
                        alt={heroTrack.title}
                        size={120}
                        rounded={isEditorial ? "rounded-lg" : "rounded-2xl"}
                        className="shadow-[0_14px_34px_rgba(0,0,0,0.55)] transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </div>

                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-black/40 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--semruk-text)]">
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full",
                            heroIsActivePlaying
                              ? "animate-pulse bg-[#1ED760]"
                              : "bg-[#F4F2EC]/70",
                          )}
                        />
                        {heroIsActivePlaying ? "Şu An Çalıyor" : "Öne Çıkan Parça"}
                      </div>

                      <div>
                        <h2 className="line-clamp-2 text-xl font-bold leading-tight tracking-[-0.02em] text-white sm:text-2xl">
                          {heroTrack.title}
                        </h2>
                        <p className="mt-0.5 truncate text-sm text-white/70">
                          {heroTrack.artist} • {heroTrack.album}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (activeTrack?.id === heroTrack.id) {
                              togglePlayPause();
                            } else {
                              playTrack(heroTrack.id);
                            }
                          }}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#F4F2EC] px-4 py-2 text-xs font-semibold text-[#08080B] transition-transform hover:scale-[1.02]"
                        >
                          {heroIsActivePlaying ? (
                            <Pause className="h-3.5 w-3.5 fill-current" />
                          ) : (
                            <Play className="h-3.5 w-3.5 translate-x-[0.5px] fill-current" />
                          )}
                          {heroIsActivePlaying ? "Duraklat" : "Oynat"}
                        </button>

                        <button
                          type="button"
                          onClick={openNowPlaying}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-medium text-white backdrop-blur-md transition-colors hover:bg-white/18"
                        >
                          <Mic2 className="h-3.5 w-3.5" />
                          Şarkı Sözleri &amp; Sahne
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right 5 cols: 2x2 Quick Launch Bento Grid */}
              <div className="grid grid-cols-2 gap-3 lg:col-span-5">
                {quickLaunchTiles.map((tile) => (
                  <div
                    key={tile.id}
                    role="button"
                    tabIndex={0}
                    onClick={() =>
                      tile.kind === "playlist"
                        ? openPlaylist(tile.targetId)
                        : playTrack(tile.targetId)
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        if (tile.kind === "playlist") openPlaylist(tile.targetId);
                        else playTrack(tile.targetId);
                      }
                    }}
                    className="semruk-card semruk-card-hover group relative flex cursor-pointer flex-col justify-between overflow-hidden p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <CoverSquare
                        src={tile.coverUrl}
                        alt={tile.title}
                        size={48}
                        rounded={isEditorial ? "rounded-md" : "rounded-xl"}
                      />
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F4F2EC] text-[#08080B] opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                        <Play className="h-3 w-3 translate-x-[0.5px] fill-current" />
                      </span>
                    </div>

                    <div className="mt-3 min-w-0">
                      <p className="line-clamp-1 text-[13px] font-semibold text-[var(--semruk-text)]">
                        {tile.title}
                      </p>
                      <p className="truncate text-[11px] text-[var(--semruk-muted)]">
                        {tile.subtitle}
                      </p>
                    </div>
                  </div>
                ))}

                {quickLaunchTiles.length < 4 && (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setActivePage("discover")}
                    className="semruk-card semruk-card-hover flex cursor-pointer flex-col justify-between p-3.5"
                  >
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-surface-2)] text-[var(--semruk-text)]">
                      <Sparkles className="h-5 w-5" />
                    </div>
                    <div className="mt-3">
                      <p className="text-[13px] font-semibold text-[var(--semruk-text)]">
                        Şarkı Keşfet
                      </p>
                      <p className="text-[11px] text-[var(--semruk-muted)]">
                        10 yeni kapakla akış
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Module 2A: Favori Sanatçılar */}
          {topArtists.length > 0 && (
            <HorizontalShelf
              title="Favori Sanatçıların"
              subtitle="Son 4 haftada en çok dinlediklerin — tıkla ve en popülerlerini başlat"
            >
              {topArtists.map((artist) => (
                <button
                  key={artist.id}
                  type="button"
                  onClick={() => void playArtistTopTracks(artist)}
                  className="semruk-card semruk-card-hover group flex w-[144px] shrink-0 cursor-pointer flex-col items-center p-3.5 text-center"
                >
                  <div
                    className={cn(
                      "relative h-[102px] w-[102px] overflow-hidden border border-[var(--semruk-border)] shadow-md",
                      isEditorial ? "rounded-xl" : "rounded-full",
                    )}
                  >
                    <img
                      src={artist.imageUrl}
                      alt={artist.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity group-hover:opacity-100">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F4F2EC] text-[#08080B]">
                        <Play className="h-4 w-4 translate-x-[0.5px] fill-current" />
                      </span>
                    </div>
                  </div>
                  <p className="mt-3 w-full truncate text-[13px] font-semibold text-[var(--semruk-text)]">
                    {artist.name}
                  </p>
                  <p className="mt-0.5 w-full truncate text-[11px] text-[var(--semruk-muted)]">
                    {artist.genres[0] || "Sanatçı"}
                  </p>
                </button>
              ))}
            </HorizontalShelf>
          )}

          {/* Module 2B: Bu Ayın Zirvesi (Top Tracks Horizontal Shelf) */}
          {topTracks.length > 0 && (
            <HorizontalShelf
              title="Bu Ayın Zirvesi"
              subtitle="Son dönemde en çok döndürdüğün parçalar"
              action={
                <button
                  type="button"
                  onClick={() => setActivePage("discover")}
                  className="semruk-card semruk-card-hover cursor-pointer !rounded-full px-3 py-1 text-xs font-medium text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
                >
                  Şarkı Keşfet →
                </button>
              }
            >
              {topTracks.slice(0, 12).map((track, idx) => {
                const isCur = activeTrack?.id === track.id;
                return (
                  <div
                    key={track.id}
                    onClick={() => playTrack(track.id)}
                    className="semruk-card semruk-card-hover group w-[172px] shrink-0 cursor-pointer p-3"
                  >
                    <div className="relative overflow-hidden rounded-[var(--semruk-radius-sm)]">
                      <img
                        src={track.coverUrl}
                        alt={track.title}
                        loading="lazy"
                        className="aspect-square w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                      />
                      <span className="absolute left-2 top-2 rounded-full border border-white/15 bg-black/70 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#F4F2EC] backdrop-blur-md">
                        #{(idx + 1).toString().padStart(2, "0")}
                      </span>
                      <div
                        className="absolute bottom-2 right-2 flex items-center gap-1.5 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <MusicToggleButton
                          size="sm"
                          isPlaying={previewTrackId === track.id}
                          onToggle={() => togglePreviewTrack(track.id)}
                          title="Nakarattan önizle"
                        />
                        <button
                          type="button"
                          onClick={() => playTrack(track.id)}
                          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#F4F2EC] text-[#08080B] shadow-lg"
                        >
                          <Play className="h-3.5 w-3.5 translate-x-[0.5px] fill-current" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2.5 min-w-0">
                      <div className="flex items-center gap-1.5">
                        {isCur && isPlaying && (
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#1ED760]" />
                        )}
                        <p className="truncate text-[13.5px] font-semibold text-[var(--semruk-text)]">
                          {track.title}
                        </p>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[var(--semruk-muted)]">
                        {track.artist}
                      </p>
                    </div>
                  </div>
                );
              })}
            </HorizontalShelf>
          )}

          {/* Module 3A: Çalma Listelerin Shelf */}
          {userOnlyPlaylists.length > 0 && (
            <HorizontalShelf title="Çalma Listelerin">
              {userOnlyPlaylists.map((pl, idx) =>
                renderShelfPlaylistCard(pl, idx),
              )}
            </HorizontalShelf>
          )}

          {/* Module 3B: Kayıtlı Albümlerin Shelf */}
          {savedAlbums.length > 0 && (
            <HorizontalShelf
              title="Kayıtlı Albümlerin"
              action={
                <span className="inline-flex items-center gap-1 text-xs text-[var(--semruk-muted)]">
                  <Disc3 className="h-3.5 w-3.5" />
                  {savedAlbums.length} albüm
                </span>
              }
            >
              {savedAlbums.map((alb, idx) =>
                renderShelfPlaylistCard(alb, idx, "ALBÜM"),
              )}
            </HorizontalShelf>
          )}

          {/* Recently Played List */}
          <section className="space-y-3.5">
            <h2 className="text-[19px] font-semibold tracking-[-0.02em] text-[var(--semruk-text)]">
              Son Çalınanlar
            </h2>
            <div className="semruk-card overflow-hidden">
              {(recentTracks.length > 0 ? recentTracks : tracks)
                .slice(0, 10)
                .map((track, idx) => (
                  <EditorialTrackRow
                    key={track.id}
                    track={track}
                    index={idx}
                    isCurrent={activeTrack?.id === track.id}
                    isPlaying={isPlaying}
                    isPreviewing={previewTrackId === track.id}
                    isLiked={likedTrackIds.includes(track.id)}
                    isPinned={shortcuts.some(
                      (s) => s.kind === "track" && s.targetId === track.id,
                    )}
                    onPlay={() => playTrack(track.id)}
                    onTogglePreview={() => togglePreviewTrack(track.id)}
                    onToggleLike={() => toggleLikeTrack(track.id)}
                    onTogglePin={() =>
                      toggleShortcut({ kind: "track", targetId: track.id })
                    }
                    onAddToQueue={() => addToQueue(track.id)}
                  />
                ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
};
