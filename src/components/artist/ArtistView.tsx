import React, { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  ArrowLeft,
  BookOpen,
  CalendarRange,
  ChevronDown,
  ChevronUp,
  Clock3,
  Disc3,
  ExternalLink,
  Heart,
  LayoutGrid,
  Play,
  Radio,
  Shuffle,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useScroll,
  useTransform,
} from "framer-motion";
import { EditorialTrackRow } from "@/components/playlist/EditorialTrackRow";
import { useAlbumPalette } from "@/lib/coverColor";
import { cn } from "@/lib/utils";
import { getListeningEvents } from "@/services/listeningStats";
import { isTauriRuntime } from "@/services/soloistBridge";
import { usePlayerStore } from "@/store/usePlayerStore";
import type { ArtistHeroStyle, Playlist, Track } from "@/types/music";

type ReleaseFilter = "all" | "album" | "single";
type DiscographyMode = "grid" | "timeline";

const FILM_GRAIN_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" stitchTiles="stitch"/></filter><rect width="160" height="160" filter="url(#n)" opacity="0.55"/></svg>`,
)}`;

async function openExternalUrl(url: string): Promise<void> {
  if (!url) return;
  if (isTauriRuntime()) {
    try {
      const { openUrl } = await import("@tauri-apps/plugin-opener");
      await openUrl(url);
      return;
    } catch {
      // fall through to browser open
    }
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

function getReleaseYear(releaseDate?: string): string {
  const match = releaseDate?.match(/\d{4}/);
  return match ? match[0] : "Diğer";
}

function releaseTypeLabel(albumType?: string): string {
  if (!albumType) return "Yayın";
  const lower = albumType.toLowerCase();
  if (lower === "album") return "Albüm";
  if (lower === "single") return "Tekli / EP";
  if (lower === "compilation") return "Derleme";
  return "Yayın";
}

const ArtistStage: React.FC = () => {
  const {
    selectedArtist,
    artistHistory,
    closeArtist,
    openArtist,
    currentTrackId,
    liveTrack,
    isPlaying,
    wsConnected,
    soloistLoggedIn,
    previewTrackId,
    likedTrackIds,
    savedTracks,
    tracks,
    shortcuts,
    settings,
    updateSettings,
    playTrack,
    playPlaylist,
    togglePlayPause,
    togglePreviewTrack,
    toggleLikeTrack,
    toggleShortcut,
    addToQueue,
    openPlaylist,
    loadPlaylistTracks,
    startTrackRadio,
  } = usePlayerStore();

  const scrollRef = useRef<HTMLDivElement>(null);
  const [showStickyHeader, setShowStickyHeader] = useState(false);
  const [showAllTracks, setShowAllTracks] = useState(false);
  const [releaseFilter, setReleaseFilter] = useState<ReleaseFilter>("all");
  const [discographyMode, setDiscographyMode] = useState<DiscographyMode>("grid");
  const [bioModalOpen, setBioModalOpen] = useState(false);

  const { scrollY } = useScroll({ container: scrollRef });
  useMotionValueEvent(scrollY, "change", (latest) => {
    setShowStickyHeader(latest > 340);
  });

  const reduced = settings.reducedMotion;
  const heroY = useTransform(scrollY, [0, 480], [0, 110]);
  const heroScale = useTransform(scrollY, [0, 480], [1, 1.09]);
  const heroOpacity = useTransform(scrollY, [0, 420], [1, 0.25]);

  const artistId = selectedArtist?.artist.id ?? "";

  useEffect(() => {
    setShowAllTracks(false);
    setReleaseFilter("all");
    setBioModalOpen(false);
    setShowStickyHeader(false);
    scrollRef.current?.scrollTo({ top: 0, behavior: "auto" });
  }, [artistId]);

  const portraitUrl =
    selectedArtist?.artist.imageUrl ||
    selectedArtist?.dossier?.wikiImageUrl ||
    selectedArtist?.albums[0]?.coverUrl ||
    "";
  const artistPalette = useAlbumPalette(portraitUrl);

  const activeTrackId =
    wsConnected && soloistLoggedIn && liveTrack && !previewTrackId
      ? liveTrack.id
      : currentTrackId;

  const artistLikedTracks = useMemo(() => {
    if (!selectedArtist) return [] as Track[];
    const lowerArtist = selectedArtist.artist.name.trim().toLowerCase();
    const seen = new Set<string>();
    const out: Track[] = [];

    const candidates = [
      ...savedTracks,
      ...tracks.filter((t) => likedTrackIds.includes(t.id)),
      ...selectedArtist.topTracks.filter((t) => likedTrackIds.includes(t.id)),
    ];

    for (const trk of candidates) {
      if (seen.has(trk.id)) continue;
      if (trk.artist.toLowerCase().includes(lowerArtist)) {
        seen.add(trk.id);
        out.push(trk);
      }
    }
    return out;
  }, [selectedArtist, savedTracks, tracks, likedTrackIds]);

  const pulseConnection = useMemo(() => {
    if (!selectedArtist) return { count: 0, minutes: 0 };
    const lowerArtist = selectedArtist.artist.name.trim().toLowerCase();
    const events = getListeningEvents();
    let count = 0;
    let totalMs = 0;
    for (const ev of events) {
      if (ev.artist.toLowerCase().includes(lowerArtist)) {
        count += 1;
        totalMs += ev.durationMs || 180_000;
      }
    }
    return { count, minutes: Math.round(totalMs / 60_000) };
  }, [selectedArtist]);

  const filteredAlbums = useMemo(() => {
    const all = selectedArtist?.albums ?? [];
    if (releaseFilter === "all") return all;
    if (releaseFilter === "album") {
      return all.filter(
        (a) => (a.albumType || "album").toLowerCase() === "album",
      );
    }
    return all.filter(
      (a) => (a.albumType || "").toLowerCase() !== "album",
    );
  }, [selectedArtist?.albums, releaseFilter]);

  const timelineGroups = useMemo(() => {
    const groups = new Map<string, Playlist[]>();
    for (const alb of filteredAlbums) {
      const year = getReleaseYear(alb.releaseDate);
      const list = groups.get(year) ?? [];
      list.push(alb);
      groups.set(year, list);
    }
    return [...groups.entries()].sort((a, b) => {
      if (a[0] === "Diğer") return 1;
      if (b[0] === "Diğer") return -1;
      return b[0].localeCompare(a[0]);
    });
  }, [filteredAlbums]);

  if (!selectedArtist) return null;

  const {
    artist,
    topTracks,
    albums,
    relatedArtists,
    dossier,
    isFollowing,
    loading,
    dossierLoading,
  } = selectedArtist;

  const heroStyle: ArtistHeroStyle = settings.artistHeroStyle ?? "cinematic";
  const backLabel = artistHistory.length > 0 ? "Önceki Sanatçı" : "Geri Dön";
  const latestRelease = albums[0] ?? null;
  const visibleTracks = topTracks.slice(0, showAllTracks ? topTracks.length : 5);

  const eyebrowItems = [
    dossier?.origin,
    dossier?.activeYears,
    dossier?.artistType,
  ].filter((x): x is string => Boolean(x));

  const handlePlayAll = () => {
    if (topTracks.length === 0) return;
    playTrack(
      topTracks[0].id,
      topTracks.slice(1).map((t) => t.id),
    );
  };

  const handleShufflePlay = () => {
    if (topTracks.length === 0) return;
    const pool = [...topTracks].sort(() => Math.random() - 0.5);
    playTrack(
      pool[0].id,
      pool.slice(1).map((t) => t.id),
    );
  };

  const handlePlayLiked = () => {
    if (artistLikedTracks.length === 0) return;
    playTrack(
      artistLikedTracks[0].id,
      artistLikedTracks.slice(1).map((t) => t.id),
    );
  };

  const openAlbumDetail = (album: Playlist) => {
    openPlaylist(album.id);
    void loadPlaylistTracks(album.id);
  };

  const bioText = dossier?.bio ?? "";
  const isBioLong = bioText.length > 360;
  const bioPreview = isBioLong ? `${bioText.slice(0, 360).trim()}...` : bioText;

  const stageVars = {
    "--artist-c1": artistPalette.primary,
    "--artist-c2": artistPalette.secondary,
    "--artist-c3": artistPalette.tertiary,
  } as CSSProperties;

  const renderHeroSwitcher = () => (
    <div
      className="inline-flex items-center rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-bg)]/70 p-0.5 backdrop-blur-md"
      role="group"
      aria-label="Hero Görünümü"
    >
      {(
        [
          { id: "cinematic", label: "Sinematik" },
          { id: "editorial", label: "Editoryal" },
        ] as const
      ).map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => updateSettings({ artistHeroStyle: opt.id })}
          className={cn(
            "cursor-pointer rounded-full px-3 py-1 text-[11px] font-medium transition-colors",
            heroStyle === opt.id
              ? "bg-[#F4F2EC] text-[#08080B]"
              : "text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]",
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );

  const renderActionButtons = () => (
    <div className="flex flex-wrap items-center gap-2.5 pt-1">
      <button
        type="button"
        disabled={topTracks.length === 0}
        onClick={handlePlayAll}
        className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#F4F2EC] px-5 py-2.5 text-xs font-bold text-[#08080B] shadow-lg transition-transform hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Play className="h-3.5 w-3.5 fill-current" />
        Popülerleri Çal
      </button>

      <button
        type="button"
        disabled={topTracks.length === 0}
        onClick={handleShufflePlay}
        className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-bg)]/65 px-4 py-2.5 text-xs font-medium text-[var(--semruk-text)] backdrop-blur-md transition-colors hover:border-[var(--semruk-border-hover)] disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Shuffle className="h-3.5 w-3.5" />
        Karıştır
      </button>

      <button
        type="button"
        disabled={topTracks.length === 0}
        onClick={() => {
          if (topTracks[0]) {
            void startTrackRadio(topTracks[0]);
          }
        }}
        className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-bg)]/65 px-4 py-2.5 text-xs font-medium text-[var(--semruk-text)] backdrop-blur-md transition-colors hover:border-[var(--semruk-border-hover)] disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Radio className="h-3.5 w-3.5" />
        Sanatçı Radyosu
      </button>
    </div>
  );

  const renderMetaChips = () => (
    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--semruk-muted)]">
      {isFollowing === true && (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1ED760]/35 bg-[#1ED760]/12 px-2.5 py-1 text-[11px] font-medium text-[#1ED760] backdrop-blur-md">
          <span className="h-1.5 w-1.5 rounded-full bg-[#1ED760]" />
          Takip Ediliyor
        </span>
      )}
      {typeof artist.followers === "number" && artist.followers > 0 && (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-bg)]/60 px-2.5 py-1 backdrop-blur-md">
          <Users className="h-3 w-3" />
          {artist.followers.toLocaleString("tr-TR")} takipçi
        </span>
      )}
      {artist.genres.slice(0, 3).map((genre) => (
        <span
          key={genre}
          className="rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-bg)]/60 px-2.5 py-1 capitalize backdrop-blur-md"
        >
          {genre}
        </span>
      ))}
    </div>
  );

  return (
    <div
      ref={scrollRef}
      style={stageVars}
      className="relative h-full w-full overflow-y-auto overflow-x-hidden bg-[var(--semruk-bg)]"
    >
      {/* Sticky Glass Header (takes 0 flow height) */}
      <div className="sticky top-0 z-30 h-0 overflow-visible">
        <AnimatePresence>
          {showStickyHeader && (
            <motion.div
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="border-b border-[var(--semruk-border)] bg-[var(--semruk-bg)]/82 px-6 backdrop-blur-xl"
            >
              <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-3">
                  <button
                    type="button"
                    onClick={closeArtist}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface)] px-3 py-1 text-xs font-medium text-[var(--semruk-muted)] transition-colors hover:text-[var(--semruk-text)]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    {backLabel}
                  </button>

                  {portraitUrl ? (
                    <img
                      src={portraitUrl}
                      alt={artist.name}
                      className="h-7 w-7 shrink-0 rounded-full border border-[var(--semruk-border)] object-cover"
                    />
                  ) : null}

                  <span className="truncate font-display text-sm font-bold tracking-tight text-[var(--semruk-text)]">
                    {artist.name}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={topTracks.length === 0}
                    onClick={handlePlayAll}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#F4F2EC] px-3.5 py-1.5 text-xs font-bold text-[#08080B] transition-opacity hover:opacity-90 disabled:opacity-40"
                  >
                    <Play className="h-3 w-3 fill-current" />
                    Çal
                  </button>
                  <button
                    type="button"
                    disabled={topTracks.length === 0}
                    onClick={() => topTracks[0] && void startTrackRadio(topTracks[0])}
                    title="Sanatçı Radyosu"
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface)] px-3 py-1.5 text-xs font-medium text-[var(--semruk-text)] transition-colors hover:border-[var(--semruk-border-hover)] disabled:opacity-40"
                  >
                    <Radio className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Radyo</span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* HERO SECTION */}
      {heroStyle === "cinematic" ? (
        <section className="relative h-[62vh] min-h-[440px] max-h-[620px] w-full overflow-hidden border-b border-[var(--semruk-border)]">
          {/* Parallax Portrait Canvas */}
          <motion.div
            style={
              reduced
                ? undefined
                : { y: heroY, scale: heroScale, opacity: heroOpacity }
            }
            className="pointer-events-none absolute inset-0 origin-center"
          >
            {portraitUrl ? (
              <img
                src={portraitUrl}
                alt=""
                aria-hidden
                className="h-full w-full object-cover object-[50%_22%]"
              />
            ) : (
              <div
                className="h-full w-full"
                style={{
                  background: `radial-gradient(circle at 60% 30%, rgba(var(--artist-c1), 0.45), rgba(var(--artist-c3), 0.9) 70%)`,
                }}
              />
            )}
          </motion.div>

          {/* Atmospheric Color Wash & Multi-Stop Vignette */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0"
            style={{
              background: `
                radial-gradient(ellipse 80% 60% at 75% 20%, rgba(var(--artist-c1), 0.28), transparent 65%),
                linear-gradient(180deg, rgba(8,8,11,0.35) 0%, rgba(8,8,11,0.48) 45%, var(--semruk-bg) 100%),
                linear-gradient(90deg, rgba(8,8,11,0.82) 0%, rgba(8,8,11,0.38) 55%, rgba(8,8,11,0.22) 100%)
              `,
            }}
          />

          {/* Analog Film Grain Texture */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.045] mix-blend-overlay"
            style={{ backgroundImage: `url("${FILM_GRAIN_SVG}")` }}
          />

          {/* Hero Foreground Layout */}
          <div className="relative z-10 mx-auto flex h-full max-w-[1200px] flex-col justify-between px-6 pb-9 pt-5">
            {/* Top Utility Row */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={closeArtist}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-bg)]/70 px-3.5 py-1.5 text-xs font-medium text-[var(--semruk-text)] backdrop-blur-md transition-colors hover:border-[var(--semruk-border-hover)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {backLabel}
              </button>

              {renderHeroSwitcher()}
            </div>

            {/* Editorial Title + Actions */}
            <div className="max-w-3xl space-y-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--semruk-text)]/75">
                {eyebrowItems.length > 0
                  ? ["ARTIST", ...eyebrowItems].join(" • ")
                  : "ARTIST"}
              </p>

              <h1 className="font-display text-[clamp(40px,6.2vw,80px)] font-bold leading-[0.98] tracking-[-0.04em] text-[var(--semruk-text)] drop-shadow-sm">
                {artist.name}
              </h1>

              {dossier?.description && (
                <p className="max-w-xl text-sm leading-relaxed text-[var(--semruk-text)]/80">
                  {dossier.description}
                </p>
              )}

              {renderMetaChips()}
              {renderActionButtons()}
            </div>
          </div>
        </section>
      ) : (
        /* Editorial Split Magazine Cover Mode */
        <section
          className="relative w-full overflow-hidden border-b border-[var(--semruk-border)]"
          style={{
            background: `radial-gradient(ellipse 75% 80% at 85% 20%, rgba(var(--artist-c1), 0.22), transparent 68%)`,
          }}
        >
          <div className="mx-auto max-w-[1200px] px-6 pb-10 pt-5">
            <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={closeArtist}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--semruk-text)] transition-colors hover:border-[var(--semruk-border-hover)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {backLabel}
              </button>

              {renderHeroSwitcher()}
            </div>

            <div className="grid grid-cols-1 items-end gap-8 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-7">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--semruk-muted)]">
                  {eyebrowItems.length > 0
                    ? ["ARTIST", ...eyebrowItems].join(" • ")
                    : "ARTIST"}
                </p>

                <h1 className="font-display text-[clamp(38px,5.4vw,72px)] font-bold leading-[0.98] tracking-[-0.04em] text-[var(--semruk-text)]">
                  {artist.name}
                </h1>

                {dossier?.description && (
                  <p className="max-w-xl text-sm leading-relaxed text-[var(--semruk-muted)]">
                    {dossier.description}
                  </p>
                )}

                {renderMetaChips()}
                {renderActionButtons()}
              </div>

              <div className="lg:col-span-5">
                <div className="relative ml-auto aspect-[4/5] w-full max-w-[340px] overflow-hidden rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-surface)] shadow-2xl">
                  {portraitUrl ? (
                    <img
                      src={portraitUrl}
                      alt={artist.name}
                      className="h-full w-full object-cover object-top"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center font-display text-6xl font-bold text-[var(--semruk-muted)]">
                      {artist.name.charAt(0).toLocaleUpperCase("tr-TR")}
                    </div>
                  )}
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* SPOTLIGHT & PERSONAL CONNECTION */}
      {(latestRelease || artistLikedTracks.length > 0 || pulseConnection.count > 0) && (
        <section className="mx-auto mt-10 max-w-[1200px] px-6">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Son Yayın Spotlight */}
            {latestRelease ? (
              <div className="semruk-card group relative flex flex-col justify-between gap-4 overflow-hidden p-5 sm:flex-row sm:items-center lg:col-span-7">
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0 opacity-35"
                  style={{
                    background: `radial-gradient(circle at 0% 50%, rgba(var(--artist-c1), 0.24), transparent 60%)`,
                  }}
                />
                <div className="relative z-10 flex items-center gap-4 min-w-0">
                  <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg border border-[var(--semruk-border)] bg-[var(--semruk-surface-2)] shadow-lg sm:h-28 sm:w-28">
                    <img
                      src={latestRelease.coverUrl}
                      alt={latestRelease.title}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#1ED760]">
                      <Sparkles className="h-3 w-3" />
                      Son {releaseTypeLabel(latestRelease.albumType)}
                      {latestRelease.releaseDate ? ` • ${latestRelease.releaseDate}` : ""}
                    </span>
                    <h3 className="truncate font-display text-lg font-bold tracking-tight text-[var(--semruk-text)]">
                      {latestRelease.title}
                    </h3>
                    <p className="truncate text-xs text-[var(--semruk-muted)]">
                      {latestRelease.totalTracks
                        ? `${latestRelease.totalTracks} parça`
                        : latestRelease.description}
                    </p>
                  </div>
                </div>

                <div className="relative z-10 flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => playPlaylist(latestRelease.id)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#F4F2EC] px-4 py-2 text-xs font-bold text-[#08080B] transition-opacity hover:opacity-90"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Çal
                  </button>
                  <button
                    type="button"
                    onClick={() => openAlbumDetail(latestRelease)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-bg)]/60 px-3.5 py-2 text-xs font-medium text-[var(--semruk-text)] transition-colors hover:border-[var(--semruk-border-hover)]"
                  >
                    İncele
                  </button>
                </div>
              </div>
            ) : null}

            {/* Senin Bağlantın */}
            <div
              className={cn(
                "semruk-card flex flex-col justify-between gap-4 p-5",
                latestRelease ? "lg:col-span-5" : "lg:col-span-12",
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--semruk-muted)]">
                    Senin Bağlantın
                  </span>
                  <h3 className="mt-1 font-display text-base font-semibold text-[var(--semruk-text)]">
                    {artistLikedTracks.length > 0
                      ? `${artistLikedTracks.length} Beğenilen Parça`
                      : "Arşivindeki Yeriniz"}
                  </h3>
                </div>
                <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface-2)] text-[#1ED760]">
                  <Heart className="h-4 w-4 fill-current" />
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--semruk-border)] pt-3">
                <div className="flex items-center gap-4 text-xs text-[var(--semruk-muted)]">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock3 className="h-3.5 w-3.5" />
                    {pulseConnection.count > 0
                      ? `Çalma Süresi : ${pulseConnection.minutes} dk • ${pulseConnection.count} çalma`
                      : "Çalma Süresi : 0 dk"}
                  </span>
                </div>

                {artistLikedTracks.length > 0 && (
                  <button
                    type="button"
                    onClick={handlePlayLiked}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface-2)] px-3.5 py-1.5 text-xs font-medium text-[var(--semruk-text)] transition-colors hover:border-[var(--semruk-border-hover)]"
                  >
                    <Play className="h-3 w-3 fill-current" />
                    Beğendiklerini Çal
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* POPÜLER PARÇALAR */}
      <section className="mx-auto mt-12 max-w-[1200px] px-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold tracking-tight text-[var(--semruk-text)]">
              Popüler Parçalar
            </h2>
            <p className="text-xs text-[var(--semruk-muted)]">
              En sık dinlenen ve öne çıkan kayıtlar
            </p>
          </div>
          {topTracks.length > 5 && (
            <button
              type="button"
              onClick={() => setShowAllTracks((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--semruk-muted)] transition-colors hover:text-[var(--semruk-text)]"
            >
              {showAllTracks ? (
                <>
                  İlk 5&apos;e Daralt
                  <ChevronUp className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  Tümünü Göster ({topTracks.length})
                  <ChevronDown className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          )}
        </div>

        {loading && topTracks.length === 0 ? (
          <div className="semruk-card space-y-2 p-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-14 animate-pulse rounded-lg bg-[var(--semruk-surface-2)]"
              />
            ))}
          </div>
        ) : topTracks.length === 0 ? (
          <div className="semruk-card px-5 py-8 text-center text-sm text-[var(--semruk-muted)]">
            Bu sanatçı için popüler parça bulunamadı.
          </div>
        ) : (
          <div className="semruk-card overflow-hidden">
            {visibleTracks.map((track, idx) => {
              const isCurrent = track.id === activeTrackId;
              const isPinned = shortcuts.some(
                (s) => s.kind === "track" && s.targetId === track.id,
              );
              return (
                <EditorialTrackRow
                  key={track.id}
                  track={track}
                  index={idx}
                  isCurrent={isCurrent}
                  isPlaying={isCurrent && isPlaying}
                  isPreviewing={previewTrackId === track.id}
                  isLiked={likedTrackIds.includes(track.id)}
                  isPinned={isPinned}
                  onPlay={() => {
                    if (isCurrent) {
                      togglePlayPause();
                    } else {
                      playTrack(
                        track.id,
                        topTracks
                          .slice(idx + 1)
                          .map((t) => t.id),
                      );
                    }
                  }}
                  onTogglePreview={() => togglePreviewTrack(track.id)}
                  onToggleLike={() => toggleLikeTrack(track.id)}
                  onTogglePin={() =>
                    toggleShortcut({ kind: "track", targetId: track.id })
                  }
                  onAddToQueue={() => addToQueue(track.id)}
                />
              );
            })}
          </div>
        )}
      </section>

      {/* SİNEMATİK DİSKOGRAFİ */}
      <section className="mx-auto mt-14 max-w-[1200px] px-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold tracking-tight text-[var(--semruk-text)]">
              Diskografi
            </h2>
            <p className="text-xs text-[var(--semruk-muted)]">
              {filteredAlbums.length} yayın listeleniyor
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Release Type Filters */}
            <div className="inline-flex rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface)] p-0.5">
              {(
                [
                  { id: "all", label: "Tümü" },
                  { id: "album", label: "Albümler" },
                  { id: "single", label: "Tekliler" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setReleaseFilter(f.id)}
                  className={cn(
                    "cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors",
                    releaseFilter === f.id
                      ? "bg-[#F4F2EC] text-[#08080B]"
                      : "text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]",
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Grid vs Timeline Toggle */}
            <div className="inline-flex rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface)] p-0.5">
              <button
                type="button"
                onClick={() => setDiscographyMode("grid")}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors",
                  discographyMode === "grid"
                    ? "bg-[#F4F2EC] text-[#08080B]"
                    : "text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]",
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Vitrin
              </button>
              <button
                type="button"
                onClick={() => setDiscographyMode("timeline")}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors",
                  discographyMode === "timeline"
                    ? "bg-[#F4F2EC] text-[#08080B]"
                    : "text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]",
                )}
              >
                <CalendarRange className="h-3.5 w-3.5" />
                Zaman Tüneli
              </button>
            </div>
          </div>
        </div>

        {loading && albums.length === 0 ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="aspect-square animate-pulse rounded-xl bg-[var(--semruk-surface)]"
              />
            ))}
          </div>
        ) : filteredAlbums.length === 0 ? (
          <div className="semruk-card flex items-center gap-3 px-5 py-6 text-sm text-[var(--semruk-muted)]">
            <Disc3 className="h-4 w-4 shrink-0" />
            <span>Bu filtrede yayın bulunamadı.</span>
          </div>
        ) : discographyMode === "grid" ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
            {filteredAlbums.map((album) => {
              const year = getReleaseYear(album.releaseDate);
              return (
                <div
                  key={album.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openAlbumDetail(album)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openAlbumDetail(album);
                    }
                  }}
                  className="semruk-card semruk-card-hover group relative flex cursor-pointer flex-col gap-3 p-3.5 text-left"
                >
                  {/* Sleeve + Peeking Vinyl Record on Hover */}
                  <div className="relative pr-3">
                    <div
                      aria-hidden
                      className="pointer-events-none absolute right-2 top-1/2 aspect-square w-[82%] -translate-y-1/2 rounded-full border border-white/10 bg-[#0D0D10] opacity-0 shadow-xl transition-all duration-500 group-hover:translate-x-2.5 group-hover:rotate-45 group-hover:opacity-100"
                      style={{
                        backgroundImage:
                          "repeating-radial-gradient(circle, #18181d 0px, #18181d 2px, #0b0b0e 3px, #0b0b0e 5px)",
                      }}
                    >
                      <div className="absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/15 bg-[#F4F2EC]/80" />
                    </div>

                    <div className="relative z-10 aspect-square w-full overflow-hidden rounded-lg border border-[var(--semruk-border)] bg-[var(--semruk-surface-2)] shadow-md">
                      <img
                        src={album.coverUrl}
                        alt={album.title}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        loading="lazy"
                      />
                      {year !== "Diğer" && (
                        <span className="absolute left-2 top-2 rounded-full border border-white/15 bg-black/75 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#F4F2EC] backdrop-blur-md">
                          {year}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          playPlaylist(album.id);
                        }}
                        title={`${album.title} albümünü çal`}
                        aria-label={`${album.title} albümünü çal`}
                        className="absolute bottom-2 right-2 flex h-9 w-9 translate-y-1 cursor-pointer items-center justify-center rounded-full bg-[#F4F2EC] text-[#08080B] opacity-0 shadow-lg transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100"
                      >
                        <Play className="h-4 w-4 translate-x-[0.5px] fill-current" />
                      </button>
                    </div>
                  </div>

                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--semruk-text)]">
                      {album.title}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[var(--semruk-muted)]">
                      {releaseTypeLabel(album.albumType)}
                      {album.totalTracks ? ` • ${album.totalTracks} parça` : ""}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* Kariyer Zaman Tüneli (Timeline) */
          <div className="space-y-8 border-l border-[var(--semruk-border)] pl-5 sm:pl-7">
            {timelineGroups.map(([year, items]) => (
              <div key={year} className="relative space-y-3">
                <span
                  aria-hidden
                  className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--semruk-bg)] bg-[#F4F2EC] sm:-left-[33px]"
                />
                <div className="flex items-baseline gap-3">
                  <h3 className="font-display text-2xl font-bold tabular-nums tracking-tight text-[var(--semruk-text)]">
                    {year}
                  </h3>
                  <span className="text-xs text-[var(--semruk-muted)]">
                    {items.length} yayın
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {items.map((album) => (
                    <div
                      key={album.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => openAlbumDetail(album)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          openAlbumDetail(album);
                        }
                      }}
                      className="semruk-card semruk-card-hover group flex cursor-pointer items-center justify-between gap-3 p-3 text-left"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <img
                          src={album.coverUrl}
                          alt={album.title}
                          loading="lazy"
                          className="h-14 w-14 shrink-0 rounded-lg border border-[var(--semruk-border)] object-cover"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[var(--semruk-text)]">
                            {album.title}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-[var(--semruk-muted)]">
                            {releaseTypeLabel(album.albumType)}
                            {album.releaseDate ? ` • ${album.releaseDate}` : ""}
                            {album.totalTracks ? ` • ${album.totalTracks} parça` : ""}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          playPlaylist(album.id);
                        }}
                        title="Albümü çal"
                        className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F4F2EC] text-[#08080B] opacity-85 transition-opacity hover:opacity-100"
                      >
                        <Play className="h-3.5 w-3.5 translate-x-[0.5px] fill-current" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* HİKAYE & KÜNYE (Editorial Dossier) */}
      <section className="mx-auto mt-14 max-w-[1200px] px-6">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[var(--semruk-muted)]" />
            <h2 className="font-display text-xl font-semibold tracking-tight text-[var(--semruk-text)]">
              Hikaye &amp; Künye
            </h2>
          </div>
          {dossier?.wikiUrl && (
            <button
              type="button"
              onClick={() => void openExternalUrl(dossier.wikiUrl!)}
              className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--semruk-muted)] transition-colors hover:text-[var(--semruk-text)]"
            >
              Wikipedia
              <ExternalLink className="h-3 w-3" />
            </button>
          )}
        </div>

        {dossierLoading && !dossier ? (
          <div className="semruk-card grid gap-6 p-6 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-7">
              <div className="h-4 w-3/4 animate-pulse rounded bg-[var(--semruk-surface-2)]" />
              <div className="h-4 w-full animate-pulse rounded bg-[var(--semruk-surface-2)]" />
              <div className="h-4 w-5/6 animate-pulse rounded bg-[var(--semruk-surface-2)]" />
            </div>
            <div className="space-y-3 lg:col-span-5">
              <div className="h-8 animate-pulse rounded bg-[var(--semruk-surface-2)]" />
              <div className="h-8 animate-pulse rounded bg-[var(--semruk-surface-2)]" />
            </div>
          </div>
        ) : (
          <div className="semruk-card grid gap-8 p-6 lg:grid-cols-12">
            {/* Bio Column */}
            <div className="space-y-3 lg:col-span-7">
              {bioText ? (
                <>
                  <p className="text-sm leading-relaxed text-[var(--semruk-text)]/90">
                    {bioPreview}
                  </p>
                  {isBioLong && (
                    <button
                      type="button"
                      onClick={() => setBioModalOpen(true)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface-2)] px-3.5 py-1.5 text-xs font-medium text-[var(--semruk-text)] transition-colors hover:border-[var(--semruk-border-hover)]"
                    >
                      Tamamını Oku
                    </button>
                  )}
                </>
              ) : (
                <p className="text-sm text-[var(--semruk-muted)]">
                  Bu sanatçı için Wikipedia üzerinde özet biyografi bulunamadı.
                </p>
              )}

              {dossier?.links && dossier.links.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-2">
                  {dossier.links.map((link) => (
                    <button
                      key={link.url}
                      type="button"
                      onClick={() => void openExternalUrl(link.url)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-bg)]/60 px-3 py-1 text-xs text-[var(--semruk-muted)] transition-colors hover:border-[var(--semruk-border-hover)] hover:text-[var(--semruk-text)]"
                    >
                      {link.label}
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Structured Fact Sheet */}
            <div className="divide-y divide-[var(--semruk-border)] border-t border-[var(--semruk-border)] text-xs lg:col-span-5 lg:border-t-0">
              <div className="flex items-center justify-between py-2.5">
                <span className="text-[var(--semruk-muted)]">Köken</span>
                <span className="font-medium text-[var(--semruk-text)]">
                  {dossier?.origin || "Bilinmiyor"}
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-[var(--semruk-muted)]">Aktif Yıllar</span>
                <span className="font-medium tabular-nums text-[var(--semruk-text)]">
                  {dossier?.activeYears || "Bilinmiyor"}
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-[var(--semruk-muted)]">Sanatçı Tipi</span>
                <span className="font-medium text-[var(--semruk-text)]">
                  {dossier?.artistType || "Müzisyen"}
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-[var(--semruk-muted)]">Takipçi</span>
                <span className="font-medium tabular-nums text-[var(--semruk-text)]">
                  {typeof artist.followers === "number" && artist.followers > 0
                    ? artist.followers.toLocaleString("tr-TR")
                    : "—"}
                </span>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* AYNI EVRENDEN (Related Artists) */}
      {relatedArtists.length > 0 && (
        <section className="mx-auto mt-14 max-w-[1200px] px-6 pb-36">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl font-semibold tracking-tight text-[var(--semruk-text)]">
                Aynı Evrenden
              </h2>
              <p className="text-xs text-[var(--semruk-muted)]">
                Benzer tınılara ve sahneye sahip sanatçılar
              </p>
            </div>
          </div>

          <div className="no-scrollbar flex gap-4 overflow-x-auto pb-2">
            {relatedArtists.map((rel) => (
              <button
                key={rel.id}
                type="button"
                onClick={() => void openArtist(rel)}
                className="group relative aspect-[3/4] w-[164px] shrink-0 cursor-pointer overflow-hidden rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-surface)] text-left"
              >
                {rel.imageUrl ? (
                  <img
                    src={rel.imageUrl}
                    alt={rel.name}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center font-display text-4xl font-bold text-[var(--semruk-muted)]">
                    {rel.name.charAt(0).toLocaleUpperCase("tr-TR")}
                  </div>
                )}
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent"
                />
                <div className="absolute inset-x-0 bottom-0 p-3">
                  <p className="truncate text-sm font-semibold text-[#F4F2EC]">
                    {rel.name}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] capitalize text-[#F4F2EC]/70">
                    {rel.genres[0] || "Sanatçı"}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {relatedArtists.length === 0 && <div className="pb-36" />}

      {/* FULL BIOGRAPHY MODAL */}
      <AnimatePresence>
        {bioModalOpen && bioText && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setBioModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)] shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[var(--semruk-border)] px-6 py-4">
                <div className="flex items-center gap-3 min-w-0">
                  {portraitUrl ? (
                    <img
                      src={portraitUrl}
                      alt={artist.name}
                      className="h-9 w-9 shrink-0 rounded-full object-cover"
                    />
                  ) : null}
                  <div className="min-w-0">
                    <h3 className="truncate font-display text-base font-bold text-[var(--semruk-text)]">
                      {artist.name}
                    </h3>
                    <p className="truncate text-xs text-[var(--semruk-muted)]">
                      {dossier?.description || "Sanatçı Dosyası"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setBioModalOpen(false)}
                  aria-label="Kapat"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[var(--semruk-border)] text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-6">
                <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--semruk-text)]/90">
                  {bioText}
                </p>
              </div>

              {dossier?.wikiUrl && (
                <div className="flex justify-end border-t border-[var(--semruk-border)] px-6 py-3">
                  <button
                    type="button"
                    onClick={() => void openExternalUrl(dossier.wikiUrl!)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface)] px-4 py-1.5 text-xs font-medium text-[var(--semruk-text)] hover:border-[var(--semruk-border-hover)]"
                  >
                    Wikipedia&apos;da Aç
                    <ExternalLink className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export const ArtistView: React.FC = () => {
  const selectedArtist = usePlayerStore((s) => s.selectedArtist);
  if (!selectedArtist) return null;
  return <ArtistStage />;
};
