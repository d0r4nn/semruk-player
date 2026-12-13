import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  Clock3,
  Disc3,
  ExternalLink,
  Loader2,
  Mic2,
  Pause,
  Play,
  Radio,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { CoverSquare } from "@/components/ui/CoverSquare";
import { SemrukLogo } from "@/components/ui/SemrukLogo";
import { EditorialTrackRow } from "@/components/playlist/EditorialTrackRow";
import { MusicToggleButton } from "@/components/ui/skiper-ui/skiper25";
import { useAlbumPalette } from "@/lib/coverColor";
import { cn } from "@/lib/utils";
import { isTauriRuntime } from "@/services/soloistBridge";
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
    releaseRadar,
    openArtist,
    openRadarRelease,
    togglePulseModal,
  } = usePlayerStore();

  const [query, setQuery] = useState("");
  const [appVersion, setAppVersion] = useState("1.5.5");
  const [searchFocused, setSearchFocused] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem("semruk_recent_searches_v1");
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === "string").slice(0, 5)
        : [];
    } catch {
      return [];
    }
  });
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const isEditorial = settings.theme === "editorial-luxury";

  const saveRecentSearch = (term: string) => {
    const clean = term.trim();
    if (clean.length < 2) return;
    setRecentSearches((prev) => {
      const next = [
        clean,
        ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase()),
      ].slice(0, 5);
      try {
        localStorage.setItem("semruk_recent_searches_v1", JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      const insideInput =
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        el?.isContentEditable;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchFocused(true);
      } else if (!insideInput && e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchFocused(true);
      }
    };
    window.addEventListener("keydown", onGlobalKeyDown);
    return () => window.removeEventListener("keydown", onGlobalKeyDown);
  }, []);

  useEffect(() => {
    if (!searchFocused) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setSearchFocused(false);
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    return () => window.removeEventListener("mousedown", onPointerDown);
  }, [searchFocused]);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    void import("@tauri-apps/api/app")
      .then(({ getVersion }) => getVersion())
      .then((ver) => setAppVersion(ver))
      .catch(() => {});
  }, []);

  const openGithubRepo = async () => {
    const url = "https://github.com/d0r4nn/semruk-player";
    if (isTauriRuntime()) {
      try {
        const { openUrl } = await import("@tauri-apps/plugin-opener");
        await openUrl(url);
        return;
      } catch {
        // fall back to window.open
      }
    }
    window.open(url, "_blank", "noopener,noreferrer");
  };

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      clearSearch();
      return;
    }
    if (!spotifyLoggedIn) return;
    const t = setTimeout(() => {
      saveRecentSearch(q);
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
                className="semruk-card semruk-card-hover inline-flex cursor-pointer items-center gap-1.5 !rounded-full px-3 py-1 text-[11px] font-medium text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
              >
                <span
                  className={
                    soloistLoggedIn
                      ? "h-1.5 w-1.5 rounded-full bg-[#1ED760]"
                      : "h-1.5 w-1.5 rounded-full bg-amber-400"
                  }
                />
                {soloistLoggedIn ? "Soloist Active" : "Connect Bekleniyor"}
              </button>
            )}

            <button
              type="button"
              onClick={() => togglePulseModal(true)}
              className="semruk-card semruk-card-hover inline-flex cursor-pointer items-center gap-1.5 !rounded-full px-3 py-1 text-[11px] font-medium text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
            >
              <Clock3 className="h-3.5 w-3.5 text-[#1ED760]" />
              Stats
            </button>
          </div>
          <p className="mt-0.5 text-[13px] text-[var(--semruk-muted)]">
            {spotifyLoggedIn
              ? "Spotify hesabın bağlı • Canlı katalog ve Soloist ses motoru"
              : "Semruk Player masaüstü istemcisi"}
          </p>
        </div>

        <div
          ref={searchContainerRef}
          className={cn(
            "relative z-30 w-full transition-all duration-200",
            searchFocused || query.trim() ? "sm:w-96" : "sm:w-80",
          )}
        >
          {searchLoading ? (
            <Loader2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#1ED760]" />
          ) : (
            <Search
              className={cn(
                "pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 transition-colors",
                searchFocused
                  ? "text-[var(--semruk-text)]"
                  : "text-[var(--semruk-muted)]",
              )}
            />
          )}
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onFocus={() => setSearchFocused(true)}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setQuery("");
                setSearchFocused(false);
                searchInputRef.current?.blur();
              } else if (e.key === "Enter" && query.trim()) {
                saveRecentSearch(query);
                setSearchFocused(false);
              }
            }}
            placeholder={
              spotifyLoggedIn
                ? "Spotify'da şarkı, sanatçı veya liste ara..."
                : "Şarkı, sanatçı veya liste ara..."
            }
            aria-label="Şarkı, sanatçı veya liste ara"
            className={cn(
              "semruk-card h-10 w-full !rounded-full pl-10 text-sm text-[var(--semruk-text)] placeholder:text-[var(--semruk-muted)] transition-all duration-200 focus:outline-none",
              query ? "pr-9" : "pr-16",
              searchFocused
                ? "border-[#F4F2EC]/45 shadow-[0_0_0_3px_rgba(244,242,236,0.06)]"
                : "focus:border-[var(--semruk-border-hover)]",
            )}
          />
          {!query && !searchFocused && (
            <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-md border border-[var(--semruk-border)] bg-[var(--semruk-bg)]/70 px-1.5 py-0.5 font-mono text-[10px] text-[var(--semruk-muted)]">
              Ctrl K
            </kbd>
          )}

          <AnimatePresence>
            {searchFocused && !query.trim() && (
              <motion.div
                initial={{ opacity: 0, y: -6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.98 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
                className="absolute left-0 right-0 top-full mt-2 space-y-3 rounded-2xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)]/96 p-3.5 shadow-2xl backdrop-blur-xl"
              >
                {recentSearches.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--semruk-muted)]">
                        Son Aramalar
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setRecentSearches([]);
                          try {
                            localStorage.removeItem("semruk_recent_searches_v1");
                          } catch {
                            // ignore
                          }
                        }}
                        className="cursor-pointer text-[10px] text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
                      >
                        Temizle
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {recentSearches.map((term) => (
                        <button
                          key={term}
                          type="button"
                          onClick={() => {
                            setQuery(term);
                            setSearchFocused(false);
                          }}
                          className="cursor-pointer rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface)] px-2.5 py-1 text-xs text-[var(--semruk-text)] transition-colors hover:border-[var(--semruk-border-hover)]"
                        >
                          {term}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {topArtists.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="block px-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--semruk-muted)]">
                      Sanatçılar
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {topArtists.slice(0, 6).map((artist) => (
                        <button
                          key={artist.id}
                          type="button"
                          onClick={() => {
                            setSearchFocused(false);
                            void openArtist(artist);
                          }}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface)] py-1 pl-1.5 pr-2.5 text-xs text-[var(--semruk-text)] transition-colors hover:border-[var(--semruk-border-hover)]"
                        >
                          <img
                            src={artist.imageUrl}
                            alt=""
                            className="h-4 w-4 rounded-full object-cover"
                          />
                          <span>{artist.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {userOnlyPlaylists.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="block px-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--semruk-muted)]">
                      Hızlı Listeler
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {userOnlyPlaylists.slice(0, 4).map((pl) => (
                        <button
                          key={pl.id}
                          type="button"
                          onClick={() => {
                            setSearchFocused(false);
                            openPlaylist(pl.id);
                          }}
                          className="cursor-pointer rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface)] px-2.5 py-1 text-xs text-[var(--semruk-muted)] transition-colors hover:border-[var(--semruk-border-hover)] hover:text-[var(--semruk-text)]"
                        >
                          {pl.title}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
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
                <div
                  key={artist.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => void openArtist(artist)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      void openArtist(artist);
                    }
                  }}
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
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void playArtistTopTracks(artist);
                        }}
                        title={`${artist.name} popülerlerini çal`}
                        aria-label={`${artist.name} popülerlerini çal`}
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#F4F2EC] text-[#08080B] transition-transform hover:scale-105"
                      >
                        <Play className="h-4 w-4 translate-x-[0.5px] fill-current" />
                      </button>
                    </div>
                  </div>
                  <p className="mt-3 w-full truncate text-[13px] font-semibold text-[var(--semruk-text)]">
                    {artist.name}
                  </p>
                  <p className="mt-0.5 w-full truncate text-[11px] text-[var(--semruk-muted)]">
                    {artist.genres[0] || "Sanatçı"}
                  </p>
                </div>
              ))}
            </HorizontalShelf>
          )}

          {/* Module 2A+: Yeni Çıkanlar Radarı+ */}
          {releaseRadar.length > 0 && (
            <HorizontalShelf
              title="Yeni Çıkanlar Radarı+"
              subtitle="En çok dinlediğin sanatçılardan en güncel albüm ve tekliler"
              action={
                <span className="inline-flex items-center gap-1 text-xs text-[var(--semruk-muted)]">
                  <Radio className="h-3.5 w-3.5 text-[#1ED760]" />
                  {releaseRadar.length} yayın
                </span>
              }
            >
              {releaseRadar.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openRadarRelease(item)}
                  className="semruk-card semruk-card-hover group w-[166px] shrink-0 cursor-pointer p-3 text-left"
                >
                  <div className="relative overflow-hidden rounded-[var(--semruk-radius-sm)]">
                    <img
                      src={item.coverUrl}
                      alt={item.name}
                      loading="lazy"
                      className="aspect-square w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                    />
                    <span className="absolute left-2 top-2 rounded-full border border-white/15 bg-black/75 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[#F4F2EC] backdrop-blur-md">
                      {item.albumType === "album" ? "Albüm" : "Tekli"}
                    </span>
                  </div>
                  <div className="mt-2.5 min-w-0">
                    <p className="truncate text-[13.5px] font-semibold text-[var(--semruk-text)]">
                      {item.name}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[var(--semruk-muted)]">
                      {item.artistName}
                    </p>
                    {item.releaseDate ? (
                      <p className="mt-0.5 truncate text-[10px] tabular-nums text-[var(--semruk-muted)]/80">
                        {item.releaseDate}
                      </p>
                    ) : null}
                  </div>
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

      {/* Editorial Footer: App Version + GitHub Link */}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--semruk-border)] pt-6 text-xs text-[var(--semruk-muted)]">
        <div className="flex items-center gap-2.5">
          <SemrukLogo className="h-5 w-5 shrink-0" />
          <span className="font-semibold text-[var(--semruk-text)]">
            Semruk Player
          </span>
          <span className="rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--semruk-muted)]">
            v{appVersion}
          </span>
        </div>

        <button
          type="button"
          onClick={() => void openGithubRepo()}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface)] px-3.5 py-1.5 text-[11.5px] font-medium text-[var(--semruk-text)] transition-colors hover:border-[var(--semruk-border-hover)]"
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="h-3.5 w-3.5 fill-current"
          >
            <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.1.78-.25.78-.55v-1.93c-3.2.7-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.79 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.7 5.39-5.27 5.68.41.36.79 1.06.79 2.14v3.17c0 .31.21.66.79.55A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
          </svg>
          <span>github.com/d0r4nn/semruk-player</span>
          <ExternalLink className="h-3 w-3 opacity-70" />
        </button>
      </footer>
    </div>
  );
};
