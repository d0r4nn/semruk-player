import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  Disc3,
  Heart,
  ListMusic,
  PackageOpen,
  PackageX,
  PictureInPicture2,
  Pin,
  Radio,
  RefreshCw,
  Repeat,
  Repeat1,
  Settings,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { CoverSquare } from "@/components/ui/CoverSquare";
import { DevicePickerPopover } from "@/components/player/DevicePickerPopover";
import { SleepTimerPopover } from "@/components/player/SleepTimerPopover";
import { LiquidMorphText } from "@/components/ui/morphing-text";
import { LiquidSeekBar } from "@/components/player/LiquidSeekBar";
import { VinylTurntable } from "@/components/stage/VinylTurntable";
import {
  ArrowIcon,
  PlayPauseAnimatedIcon,
  VolumeIcon,
} from "@/components/ui/skiper-ui/skiper99";
import { useAlbumPalette } from "@/lib/coverColor";
import { cn } from "@/lib/utils";
import { formatDuration, usePlayerStore } from "@/store/usePlayerStore";
import type { LyricsLine, LyricsPayload } from "@/types/music";

type StageMode = "split" | "cinema" | "vinyl";

function providerLabel(lyrics: LyricsPayload | null): string {
  if (!lyrics || lyrics.provider === "none") return "Söz Bulunamadı";
  if (lyrics.syncType === "instrumental") return "Enstrümantal";
  if (lyrics.provider === "spicy") {
    return lyrics.syncType === "syllable"
      ? "Spicy Lyrics • Hece Senkronlu"
      : "Spicy Lyrics • Senkronlu";
  }
  if (lyrics.provider === "karalyr") {
    return "Karalyr • Kelime Senkronlu";
  }
  if (lyrics.provider === "lrclib") {
    return lyrics.syncType === "syllable"
      ? "LRCLIB • Kelime Senkronlu"
      : lyrics.syncType === "line"
        ? "LRCLIB • Senkronlu"
        : "LRCLIB • Düz Metin";
  }
  return "lyrics.ovh • Düz Metin";
}

function findActiveLineIndex(lines: LyricsLine[], positionMs: number): number {
  if (lines.length === 0) return -1;
  const leadMs = positionMs + 130;
  let active = -1;
  for (let i = 0; i < lines.length; i++) {
    if (leadMs >= lines[i].startMs) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}

export const NowPlayingPage: React.FC = () => {
  const {
    tracks,
    currentTrackId,
    liveTrack,
    wsConnected,
    soloistLoggedIn,
    isPlaying,
    positionMs,
    volume,
    isMuted,
    shuffle,
    repeat,
    previewTrackId,
    likedTrackIds,
    shortcuts,
    isQueueOpen,
    settings,
    activeLyrics,
    lyricsLoading,
    lyricsConfig,
    floatingLyricsOpen,
    updateSettings,
    closeNowPlaying,
    setActivePage,
    togglePlayPause,
    skipNext,
    skipPrev,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    toggleLikeTrack,
    toggleShortcut,
    toggleQueue,
    toggleFloatingLyrics,
    fetchLyricsForTrack,
    startTrackRadio,
    openArtistByName,
  } = usePlayerStore();

  const [stageMode, setStageMode] = useState<StageMode>("split");
  const [vinylToolsOpen, setVinylToolsOpen] = useState(false);
  const [utilitiesOpen, setUtilitiesOpen] = useState(false);
  const [sleeveState, setSleeveState] = useState<"unboxed" | "dismissed">("unboxed");
  const [isBookletOpen, setIsBookletOpen] = useState(false);
  const [manualScrollPaused, setManualScrollPaused] = useState(false);

  const vinylToolsRef = useRef<HTMLDivElement>(null);
  const utilitiesRef = useRef<HTMLDivElement>(null);

  const scratchVolume = settings.scratchVolume ?? 75;
  const preMuteScratchVolRef = useRef(scratchVolume > 0 ? scratchVolume : 75);
  if (scratchVolume > 0) {
    preMuteScratchVolRef.current = scratchVolume;
  }

  useEffect(() => {
    if (stageMode !== "vinyl") {
      setVinylToolsOpen(false);
    }
  }, [stageMode]);

  useEffect(() => {
    if (!vinylToolsOpen && !utilitiesOpen) return;
    const onMouseDown = (ev: MouseEvent) => {
      const target = ev.target as Node;
      if (
        vinylToolsOpen &&
        vinylToolsRef.current &&
        !vinylToolsRef.current.contains(target)
      ) {
        setVinylToolsOpen(false);
      }
      if (
        utilitiesOpen &&
        utilitiesRef.current &&
        !utilitiesRef.current.contains(target)
      ) {
        setUtilitiesOpen(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        setVinylToolsOpen(false);
        setUtilitiesOpen(false);
      }
    };
    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [vinylToolsOpen, utilitiesOpen]);

  const lyricsContainerRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const manualPauseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const programmaticScrollRef = useRef(false);

  const currentTrack = useMemo(() => {
    if (wsConnected && soloistLoggedIn && liveTrack && !previewTrackId) {
      return liveTrack;
    }
    return tracks.find((t) => t.id === currentTrackId) ?? tracks[0];
  }, [
    tracks,
    currentTrackId,
    liveTrack,
    wsConnected,
    soloistLoggedIn,
    previewTrackId,
  ]);

  const palette = useAlbumPalette(currentTrack?.coverUrl);
  const isEditorial = settings.theme === "editorial-luxury";

  useEffect(() => {
    if (!currentTrack) return;
    setManualScrollPaused(false);
    void fetchLyricsForTrack(currentTrack, false);
  }, [
    currentTrack?.id,
    currentTrack?.title,
    currentTrack?.artist,
    fetchLyricsForTrack,
  ]);

  useEffect(() => {
    return () => {
      if (manualPauseTimerRef.current) clearTimeout(manualPauseTimerRef.current);
    };
  }, []);

  const isSynced =
    activeLyrics?.syncType === "syllable" || activeLyrics?.syncType === "line";

  const activeLineIdx = useMemo(() => {
    if (!activeLyrics || !isSynced) return -1;
    return findActiveLineIndex(activeLyrics.lines, positionMs);
  }, [activeLyrics, isSynced, positionMs]);

  useEffect(() => {
    if (stageMode === "vinyl" || manualScrollPaused || activeLineIdx < 0) {
      return;
    }
    const el = lineRefs.current[activeLineIdx];
    if (!el) return;
    programmaticScrollRef.current = true;
    el.scrollIntoView({
      behavior: settings.reducedMotion ? "auto" : "smooth",
      block: "center",
    });
    const t = setTimeout(() => {
      programmaticScrollRef.current = false;
    }, 350);
    return () => clearTimeout(t);
  }, [activeLineIdx, manualScrollPaused, stageMode, settings.reducedMotion]);

  const handleLyricsUserScroll = () => {
    if (programmaticScrollRef.current || !isSynced) return;
    setManualScrollPaused(true);
    if (manualPauseTimerRef.current) clearTimeout(manualPauseTimerRef.current);
    manualPauseTimerRef.current = setTimeout(() => {
      setManualScrollPaused(false);
    }, 4000);
  };

  const scrollBackToActiveLine = () => {
    setManualScrollPaused(false);
    const el = lineRefs.current[Math.max(0, activeLineIdx)];
    el?.scrollIntoView({
      behavior: settings.reducedMotion ? "auto" : "smooth",
      block: "center",
    });
  };

  if (!currentTrack) return null;

  const isLiked = likedTrackIds.includes(currentTrack.id);
  const isPinned = shortcuts.some(
    (s) => s.kind === "track" && s.targetId === currentTrack.id,
  );
  const coverLayoutId = settings.reducedMotion ? undefined : "semruk-active-cover";

  const renderLyricsColumn = (cinema = false) => {
    if (lyricsLoading && (!activeLyrics || activeLyrics.trackId !== currentTrack.id)) {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
          <div className="flex items-center gap-1.5">
            {[0, 1, 2].map((dot) => (
              <motion.span
                key={dot}
                animate={{ opacity: [0.3, 1, 0.3], scale: [0.85, 1.15, 0.85] }}
                transition={{
                  repeat: Infinity,
                  duration: 1.1,
                  delay: dot * 0.18,
                }}
                className="h-2.5 w-2.5 rounded-full bg-[#F4F2EC]"
              />
            ))}
          </div>
          <p className="text-sm text-[var(--semruk-muted)]">
            Şarkı sözleri getiriliyor...
          </p>
        </div>
      );
    }

    if (activeLyrics?.syncType === "instrumental") {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
          <div className="flex items-center gap-2.5">
            {[0, 1, 2].map((dot) => (
              <motion.span
                key={dot}
                animate={{ scale: [0.9, 1.35, 0.9], opacity: [0.45, 1, 0.45] }}
                transition={{
                  repeat: Infinity,
                  duration: 1.8,
                  delay: dot * 0.25,
                }}
                className="h-3.5 w-3.5 rounded-full bg-[#F4F2EC]"
              />
            ))}
          </div>
          <div>
            <p className="text-lg font-semibold text-[var(--semruk-text)]">
              Enstrümantal Parça
            </p>
            <p className="mt-1 text-xs text-[var(--semruk-muted)]">
              Bu parça için söz bulunmuyor — müziğin keyfini çıkar.
            </p>
          </div>
        </div>
      );
    }

    if (!activeLyrics || activeLyrics.lines.length === 0) {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
          <div className="semruk-card flex h-14 w-14 items-center justify-center text-[var(--semruk-muted)]">
            <Sparkles className="h-6 w-6" />
          </div>
          <div className="max-w-md space-y-1.5">
            <p className="text-base font-semibold text-[var(--semruk-text)]">
              Bu parça için şarkı sözü bulunamadı
            </p>
            <p className="text-xs leading-relaxed text-[var(--semruk-muted)]">
              Karalyr, LRCLIB ve yedek veritabanlarında eşleşen kayıt bulunamadı.
              {!lyricsConfig?.has_spicy_key &&
                " İstersen Ayarlar'dan Spicy Lyrics API anahtarı da ekleyebilirsin."}
            </p>
            {activeLyrics?.errorNote && (
              <p className="pt-1 text-[11px] text-amber-300/85">
                Not: {activeLyrics.errorNote}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => void fetchLyricsForTrack(currentTrack, true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface-2)] px-4 py-2 text-xs font-medium text-[var(--semruk-text)] transition-colors hover:border-[var(--semruk-border-hover)]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Tekrar Dene
            </button>
            {!lyricsConfig?.has_spicy_key && (
              <button
                type="button"
                onClick={() => setActivePage("settings")}
                className="cursor-pointer rounded-full bg-[#F4F2EC] px-4 py-2 text-xs font-semibold text-[#08080B] transition-opacity hover:opacity-90"
              >
                Spicy Lyrics Anahtarı Ekle →
              </button>
            )}
          </div>
        </div>
      );
    }

    if (!isSynced) {
      return (
        <div className="semruk-lyrics-mask h-full overflow-y-auto no-scrollbar px-2 py-12">
          <div className={cn("space-y-4", cinema ? "mx-auto max-w-3xl text-center" : "")}>
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface)] px-3 py-1 text-[11px] text-[var(--semruk-muted)]">
              Zaman senkronizasyonu yok • Düz metin
            </div>
            {activeLyrics.lines.map((line, i) => (
              <p
                key={`${i}-${line.text.slice(0, 12)}`}
                className={cn(
                  "font-semibold leading-relaxed text-[var(--semruk-text)]/90",
                  cinema ? "text-2xl sm:text-3xl" : "text-xl sm:text-2xl",
                )}
              >
                {line.text}
              </p>
            ))}
          </div>
        </div>
      );
    }

    return (
      <div className="relative h-full">
        <div
          ref={lyricsContainerRef}
          onScroll={handleLyricsUserScroll}
          className="semruk-lyrics-mask h-full overflow-y-auto no-scrollbar px-2 py-[28vh]"
        >
          <div
            className={cn(
              "space-y-5",
              cinema ? "mx-auto max-w-4xl text-center" : "max-w-2xl",
            )}
          >
            {activeLyrics.lines.map((line, idx) => {
              const isActive = idx === activeLineIdx;
              const isPast = activeLineIdx >= 0 && idx < activeLineIdx;
              const isSyllableLine =
                isActive &&
                activeLyrics.syncType === "syllable" &&
                line.words &&
                line.words.length > 0;

              return (
                <button
                  key={`${idx}-${line.startMs}`}
                  ref={(el) => {
                    lineRefs.current[idx] = el;
                  }}
                  type="button"
                  onClick={() => {
                    setManualScrollPaused(false);
                    seekTo(line.startMs);
                  }}
                  className={cn(
                    "block w-full cursor-pointer transition-all duration-300 focus:outline-none",
                    cinema
                      ? "text-center"
                      : line.isOppositeAligned
                        ? "text-right"
                        : "text-left",
                    cinema
                      ? "text-[26px] sm:text-[36px] lg:text-[40px]"
                      : "text-[22px] sm:text-[28px] lg:text-[31px]",
                    "font-bold leading-[1.24] tracking-[-0.025em]",
                    isActive
                      ? "scale-[1.015] text-white opacity-100 drop-shadow-[0_4px_24px_rgba(255,255,255,0.16)]"
                      : isPast
                        ? "text-[var(--semruk-text)] opacity-30 hover:opacity-80"
                        : cn(
                            "text-[var(--semruk-text)] opacity-45 hover:opacity-90",
                            !isEditorial && "blur-[0.45px] hover:blur-none",
                          ),
                  )}
                >
                  {isSyllableLine ? (
                    <span
                      className={cn(
                        "inline-flex flex-wrap gap-x-2 gap-y-1",
                        cinema && "justify-center",
                      )}
                    >
                      {line.words!.map((word, wIdx) => {
                        const dur = Math.max(1, word.endMs - word.startMs);
                        const progress = Math.min(
                          1,
                          Math.max(0, (positionMs - word.startMs) / dur),
                        );
                        const activeWord =
                          positionMs >= word.startMs && positionMs <= word.endMs;
                        const doneWord = positionMs > word.endMs;
                        return (
                          <span
                            key={`${wIdx}-${word.startMs}`}
                            style={{
                              opacity: doneWord
                                ? 1
                                : activeWord
                                  ? 0.55 + progress * 0.45
                                  : 0.42,
                              transform: activeWord
                                ? "translateY(-1.5px)"
                                : "translateY(0px)",
                            }}
                            className="inline-block transition-transform duration-150"
                          >
                            {word.text}
                          </span>
                        );
                      })}
                    </span>
                  ) : (
                    line.text
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {manualScrollPaused && (
          <button
            type="button"
            onClick={scrollBackToActiveLine}
            className="semruk-pill-glass absolute bottom-6 left-1/2 -translate-x-1/2 cursor-pointer rounded-full px-4 py-1.5 text-xs font-medium text-[var(--semruk-text)] transition-transform hover:scale-105"
          >
            Aktif satıra dön
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="relative flex h-[calc(100vh-40px)] w-full flex-col overflow-hidden">
      {/* Live Album-Art Mesh Backdrop */}
      {settings.dynamicAmbientBackdrop ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        >
          <img
            src={currentTrack.coverUrl}
            alt=""
            className="absolute inset-0 h-full w-full scale-125 object-cover opacity-[0.22] blur-[95px]"
          />
          <div
            className="semruk-mesh-orb absolute -left-[12%] -top-[18%] h-[64vh] w-[64vw] rounded-full blur-[120px]"
            style={{ background: `rgba(${palette.primary}, 0.58)` }}
          />
          <div
            className="semruk-mesh-orb absolute -bottom-[18%] -right-[10%] h-[58vh] w-[58vw] rounded-full blur-[125px]"
            style={{
              background: `rgba(${palette.secondary}, 0.52)`,
              animationDelay: "-7s",
            }}
          />
          <div
            className="semruk-mesh-orb absolute left-[34%] top-[28%] h-[42vh] w-[42vw] rounded-full blur-[130px]"
            style={{
              background: `rgba(${palette.tertiary}, 0.45)`,
              animationDelay: "-13s",
            }}
          />
          <div
            className={cn(
              "absolute inset-0",
              isEditorial ? "bg-black/72" : "bg-[#060609]/56",
            )}
          />
        </div>
      ) : (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 bg-[var(--semruk-bg)]"
        />
      )}

      {/* Stage Content Layer */}
      <div className="relative z-10 mx-auto flex h-full w-full max-w-6xl flex-col px-6 pb-24 pt-4">
        {/* Top Stage Control Bar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={closeNowPlaying}
            className="semruk-card semruk-card-hover inline-flex cursor-pointer items-center gap-2 !rounded-full px-4 py-2 text-xs font-medium text-[var(--semruk-text)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Geri
          </button>

          {/* Center Group: 3-Mode Stage Switcher + Top Plak Araçları Dropdown */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <div className="semruk-card inline-flex items-center !rounded-full p-1">
              <button
                type="button"
                onClick={() => setStageMode("split")}
                className={cn(
                  "cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                  stageMode === "split"
                    ? "bg-[#F4F2EC] text-[#08080B]"
                    : "text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]",
                )}
              >
                Bölünmüş Sahne
              </button>
              <button
                type="button"
                onClick={() => setStageMode("cinema")}
                className={cn(
                  "cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                  stageMode === "cinema"
                    ? "bg-[#F4F2EC] text-[#08080B]"
                    : "text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]",
                )}
              >
                Sinema Sözler
              </button>
              <button
                type="button"
                onClick={() => setStageMode("vinyl")}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                  stageMode === "vinyl"
                    ? "bg-[#F4F2EC] text-[#08080B]"
                    : "text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]",
                )}
              >
                <Disc3 className="h-3.5 w-3.5" />
                Plak &amp; Kitapçık
              </button>
            </div>

            {stageMode === "vinyl" && (
              <div ref={vinylToolsRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setVinylToolsOpen((v) => !v);
                    setUtilitiesOpen(false);
                  }}
                  title="Plak Araçları"
                  aria-expanded={vinylToolsOpen}
                  className={cn(
                    "semruk-card semruk-card-hover inline-flex h-[38px] cursor-pointer items-center gap-1.5 !rounded-full px-3.5 text-xs font-medium transition-colors",
                    vinylToolsOpen
                      ? "border-[var(--semruk-border-hover)] text-[var(--semruk-text)]"
                      : "text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]",
                  )}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>Plak Araçları</span>
                  <ChevronDown
                    className={cn(
                      "h-3.5 w-3.5 transition-transform duration-200",
                      vinylToolsOpen && "rotate-180",
                    )}
                  />
                </button>

                <AnimatePresence>
                  {vinylToolsOpen && (
                    <motion.div
                      key="vinyl-tools-dropdown"
                      initial={{ opacity: 0, y: -8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.96 }}
                      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute left-0 top-full z-50 mt-2 w-64 origin-top divide-y divide-[var(--semruk-border)] rounded-2xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)]/95 p-1.5 shadow-2xl backdrop-blur-xl"
                    >
                      {/* 1. Baskı Stili */}
                      <div className="p-1.5">
                        <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--semruk-surface)] p-1 text-[11px]">
                          <button
                            type="button"
                            onClick={() =>
                              updateSettings({ vinylStyle: "album-tinted" })
                            }
                            className={cn(
                              "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 font-medium transition-colors",
                              settings.vinylStyle === "album-tinted"
                                ? "bg-[#F4F2EC] text-[#08080B]"
                                : "text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]",
                            )}
                          >
                            <span
                              className="h-2 w-2 rounded-full border border-black/20"
                              style={{
                                backgroundColor: `rgb(${palette.primary})`,
                              }}
                            />
                            Özel Baskı
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateSettings({ vinylStyle: "classic-black" })
                            }
                            className={cn(
                              "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 font-medium transition-colors",
                              settings.vinylStyle === "classic-black"
                                ? "bg-[#F4F2EC] text-[#08080B]"
                                : "text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]",
                            )}
                          >
                            <Disc3 className="h-3 w-3" />
                            Siyah LP
                          </button>
                        </div>
                      </div>

                      {/* 2. Albüm Kutusu */}
                      <div className="p-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (sleeveState === "dismissed") {
                              setSleeveState("unboxed");
                            } else {
                              setIsBookletOpen(false);
                              setSleeveState("dismissed");
                            }
                            setVinylToolsOpen(false);
                          }}
                          className="flex w-full cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[var(--semruk-text)] transition-colors hover:bg-[var(--semruk-surface)]"
                        >
                          <span className="inline-flex items-center gap-2">
                            {sleeveState === "dismissed" ? (
                              <PackageOpen className="h-3.5 w-3.5 text-[#1ED760]" />
                            ) : (
                              <PackageX className="h-3.5 w-3.5 text-[var(--semruk-muted)]" />
                            )}
                            {sleeveState === "dismissed"
                              ? "Kutuyu Getir"
                              : "Kutuyu Gönder"}
                          </span>
                        </button>
                      </div>

                      {/* 3. Kitapçık & Künye */}
                      <div className="p-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (sleeveState === "dismissed") {
                              setSleeveState("unboxed");
                              setIsBookletOpen(true);
                            } else {
                              setIsBookletOpen((v) => !v);
                            }
                            setVinylToolsOpen(false);
                          }}
                          className="flex w-full cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[var(--semruk-text)] transition-colors hover:bg-[var(--semruk-surface)]"
                        >
                          <span className="inline-flex items-center gap-2">
                            <BookOpen className="h-3.5 w-3.5 text-[var(--semruk-muted)]" />
                            {sleeveState !== "dismissed" && isBookletOpen
                              ? "Kapağa Dön"
                              : "Kitapçık & Künye"}
                          </span>
                        </button>
                      </div>

                      {/* 4. DJ Scratch Sesi */}
                      <div className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs">
                        <button
                          type="button"
                          onClick={() =>
                            updateSettings({
                              scratchVolume:
                                scratchVolume > 0
                                  ? 0
                                  : preMuteScratchVolRef.current,
                            })
                          }
                          title={
                            scratchVolume > 0
                              ? "Scratch sesini kapat"
                              : "Scratch sesini aç"
                          }
                          className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-[var(--semruk-text)] hover:opacity-80"
                        >
                          {scratchVolume > 0 ? (
                            <Volume2 className="h-3.5 w-3.5 text-[#1ED760]" />
                          ) : (
                            <VolumeX className="h-3.5 w-3.5 text-[var(--semruk-muted)]" />
                          )}
                          <span>Scratch</span>
                        </button>

                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={scratchVolume}
                          onChange={(e) =>
                            updateSettings({
                              scratchVolume: Number(e.target.value),
                            })
                          }
                          aria-label="DJ Scratch ses seviyesi"
                          className="h-1 w-20 cursor-pointer accent-[#F4F2EC]"
                        />

                        <span className="w-8 text-right text-[11px] tabular-nums text-[var(--semruk-muted)]">
                          {scratchVolume}%
                        </span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </div>

          {/* Right Utilities Dropdown Button (Default Closed, Opens Downward) */}
          <div ref={utilitiesRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setUtilitiesOpen((v) => !v);
                setVinylToolsOpen(false);
              }}
              title={
                utilitiesOpen ? "Araç menüsünü kapat" : "Sahne araçlarını aç"
              }
              aria-label={
                utilitiesOpen ? "Araç menüsünü kapat" : "Sahne araçlarını aç"
              }
              aria-expanded={utilitiesOpen}
              className={cn(
                "semruk-card semruk-card-hover flex h-9 w-9 cursor-pointer items-center justify-center !rounded-full transition-colors",
                utilitiesOpen
                  ? "border-[var(--semruk-border-hover)] text-[var(--semruk-text)]"
                  : "text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]",
              )}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </button>

            <AnimatePresence>
              {utilitiesOpen && (
                <motion.div
                  key="now-playing-utilities-dropdown"
                  initial={{ opacity: 0, y: -8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.96 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute right-0 top-full z-50 mt-2 w-64 origin-top divide-y divide-[var(--semruk-border)] rounded-2xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)]/95 p-1.5 shadow-2xl backdrop-blur-xl"
                >
                  {/* 1. Söz Kaynağı + Yenile */}
                  <div className="flex items-center justify-between px-3 py-2 text-xs">
                    <div className="flex items-center gap-2 text-[var(--semruk-muted)]">
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          activeLyrics?.provider === "spicy" ||
                            activeLyrics?.provider === "karalyr"
                            ? "bg-[#1ED760]"
                            : activeLyrics?.provider !== "none"
                              ? "bg-[#F4F2EC]"
                              : "bg-[var(--semruk-muted)]/40",
                        )}
                      />
                      <span>{providerLabel(activeLyrics)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void fetchLyricsForTrack(currentTrack, true)}
                      title="Şarkı sözlerini yenile"
                      className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[var(--semruk-text)] opacity-75 transition-opacity hover:bg-white/10 hover:opacity-100"
                    >
                      <RefreshCw
                        className={cn("h-3 w-3", lyricsLoading && "animate-spin")}
                      />
                    </button>
                  </div>

                  {/* 2. Cihazlar & Uyku Zamanlayıcısı */}
                  <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                    <span className="text-[var(--semruk-muted)]">
                      Cihaz &amp; Uyku
                    </span>
                    <div className="flex items-center gap-1.5">
                      <DevicePickerPopover
                        placement="bottom"
                        buttonClassName="semruk-card semruk-card-hover !h-7 !w-7 !rounded-full"
                      />
                      <SleepTimerPopover placement="bottom" compact />
                    </div>
                  </div>

                  {/* 3. Radyo & Mini Söz Penceresi */}
                  <div className="space-y-0.5 p-1">
                    <button
                      type="button"
                      onClick={() => {
                        void startTrackRadio(currentTrack);
                        setUtilitiesOpen(false);
                      }}
                      className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[var(--semruk-text)] transition-colors hover:bg-[var(--semruk-surface)]"
                    >
                      <Radio className="h-3.5 w-3.5 text-[var(--semruk-muted)]" />
                      <span>Bu Parçadan Radyo Başlat</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        void toggleFloatingLyrics();
                        setUtilitiesOpen(false);
                      }}
                      className="flex w-full cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[var(--semruk-text)] transition-colors hover:bg-[var(--semruk-surface)]"
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <PictureInPicture2
                          className={cn(
                            "h-3.5 w-3.5",
                            floatingLyricsOpen
                              ? "text-[#1ED760]"
                              : "text-[var(--semruk-muted)]",
                          )}
                        />
                        <span>Yüzen Mini Söz Penceresi</span>
                      </span>
                      {floatingLyricsOpen && (
                        <span className="h-1.5 w-1.5 rounded-full bg-[#1ED760]" />
                      )}
                    </button>
                  </div>

                  {/* 4. Sıradakiler & Ayarlar */}
                  <div className="space-y-0.5 p-1">
                    <button
                      type="button"
                      onClick={() => {
                        toggleQueue();
                        setUtilitiesOpen(false);
                      }}
                      className="flex w-full cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[var(--semruk-text)] transition-colors hover:bg-[var(--semruk-surface)]"
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <ListMusic className="h-3.5 w-3.5 text-[var(--semruk-muted)]" />
                        <span>Sıradakiler (Q)</span>
                      </span>
                      {isQueueOpen && (
                        <span className="h-1.5 w-1.5 rounded-full bg-[#1ED760]" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setUtilitiesOpen(false);
                        setActivePage("settings");
                      }}
                      className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[var(--semruk-text)] transition-colors hover:bg-[var(--semruk-surface)]"
                    >
                      <Settings className="h-3.5 w-3.5 text-[var(--semruk-muted)]" />
                      <span>Tema ve Söz Ayarları</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Main Stage Body */}
        {stageMode === "split" && (
          <div className="mt-5 grid min-h-0 flex-1 grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left Artwork & Full Transport */}
            <div className="flex flex-col items-center justify-center lg:col-span-5">
              <div className="w-full max-w-[360px] space-y-5">
                {/* 3D Perspective Track Cover + Spatial Underglow */}
                <div className="relative mx-auto w-full max-w-[310px]" style={{ perspective: 1100 }}>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -bottom-5 left-1/2 h-12 w-5/6 -translate-x-1/2 rounded-full blur-2xl transition-colors duration-1000"
                    style={{
                      background: `radial-gradient(ellipse at center, rgba(${palette.primary}, 0.55), transparent 72%)`,
                    }}
                  />

                  <AnimatePresence mode="wait">
                    <motion.div
                      key={currentTrack.id}
                      layoutId={coverLayoutId}
                      initial={
                        settings.reducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, rotateY: -14, scale: 0.94 }
                      }
                      animate={{
                        opacity: 1,
                        rotateY: 0,
                        scale: isPlaying ? 1 : 0.94,
                      }}
                      exit={
                        settings.reducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, rotateY: 12, scale: 0.95 }
                      }
                      transition={{ type: "spring", stiffness: 240, damping: 24 }}
                      style={{
                        boxShadow: `0 26px 65px rgba(${palette.primary}, 0.34), 0 12px 30px rgba(0, 0, 0, 0.55)`,
                      }}
                      className={cn(
                        "relative z-10 aspect-square w-full overflow-hidden border border-white/12",
                        isEditorial ? "rounded-xl" : "rounded-3xl",
                      )}
                    >
                      <img
                        src={currentTrack.coverUrl}
                        alt={currentTrack.title}
                        className="h-full w-full object-cover"
                      />
                    </motion.div>
                  </AnimatePresence>
                </div>

                {/* Morphing Title + Artist + Quick Actions */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <LiquidMorphText
                      text={currentTrack.title}
                      durationMs={640}
                      disabled={settings.reducedMotion}
                      className="text-xl font-bold leading-snug tracking-[-0.02em] text-[var(--semruk-text)] sm:text-2xl"
                    />
                    <div className="flex flex-wrap items-center gap-1.5 text-sm text-[var(--semruk-muted)]">
                      <button
                        type="button"
                        onClick={() => void openArtistByName(currentTrack.artist)}
                        title={`${currentTrack.artist} sayfasına git`}
                        className="cursor-pointer truncate text-left transition-colors hover:text-[var(--semruk-text)] hover:underline"
                      >
                        {currentTrack.artist}
                      </button>
                      <span aria-hidden="true">•</span>
                      <span className="truncate">{currentTrack.album}</span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1 pt-1">
                    <button
                      type="button"
                      onClick={() => toggleLikeTrack(currentTrack.id)}
                      title={isLiked ? "Beğeniden çıkar" : "Beğen"}
                      className={cn(
                        "flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface)] transition-colors hover:border-[var(--semruk-border-hover)]",
                        isLiked
                          ? "text-[#1ED760]"
                          : "text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]",
                      )}
                    >
                      <Heart className={cn("h-4 w-4", isLiked && "fill-current")} />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        toggleShortcut({
                          kind: "track",
                          targetId: currentTrack.id,
                        })
                      }
                      title={isPinned ? "Kısayoldan çıkar" : "Kitaplığa sabitle"}
                      className={cn(
                        "flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface)] transition-colors hover:border-[var(--semruk-border-hover)]",
                        isPinned
                          ? "text-[var(--semruk-text)]"
                          : "text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]",
                      )}
                    >
                      <Pin className={cn("h-4 w-4", isPinned && "fill-current")} />
                    </button>
                  </div>
                </div>

                {/* Liquid Glass / Classic Seek Bar */}
                <div className="space-y-1">
                  <LiquidSeekBar
                    positionMs={positionMs}
                    durationMs={currentTrack.durationMs}
                    onSeek={seekTo}
                    lyrics={activeLyrics}
                    enabled={settings.liquidSeekBar}
                    isEditorial={isEditorial}
                  />
                  <div className="flex items-center justify-between text-[11px] tabular-nums text-[var(--semruk-muted)]">
                    <span>{formatDuration(positionMs)}</span>
                    <span>{formatDuration(currentTrack.durationMs)}</span>
                  </div>
                </div>

                {/* Transport Row */}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={toggleShuffle}
                    title="Karıştır"
                    className={cn(
                      "flex h-9 w-9 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-white/10",
                      shuffle
                        ? "text-[#1ED760]"
                        : "text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]",
                    )}
                  >
                    <Shuffle className="h-4 w-4" />
                  </button>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={skipPrev}
                      title="Önceki Parça"
                      className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[var(--semruk-text)] transition-colors hover:bg-white/10"
                    >
                      <ArrowIcon direction="left" />
                    </button>

                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.06 }}
                      whileTap={{ scale: 0.94 }}
                      onClick={togglePlayPause}
                      title={isPlaying ? "Duraklat" : "Oynat"}
                      className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-[#F4F2EC] text-[#08080B] shadow-lg"
                    >
                      <PlayPauseAnimatedIcon isPlaying={isPlaying} />
                    </motion.button>

                    <button
                      type="button"
                      onClick={skipNext}
                      title="Sonraki Parça"
                      className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[var(--semruk-text)] transition-colors hover:bg-white/10"
                    >
                      <ArrowIcon direction="right" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={cycleRepeat}
                    title="Tekrar Modu"
                    className={cn(
                      "flex h-9 w-9 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-white/10",
                      repeat !== "off"
                        ? "text-[#1ED760]"
                        : "text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]",
                    )}
                  >
                    {repeat === "track" ? (
                      <Repeat1 className="h-4 w-4" />
                    ) : (
                      <Repeat className="h-4 w-4" />
                    )}
                  </button>
                </div>

                {/* Volume Row */}
                <div className="flex items-center gap-2.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface)] px-3.5 py-2">
                  <div className="h-5 w-5 text-[var(--semruk-muted)]">
                    <VolumeIcon
                      muted={isMuted || volume === 0}
                      onToggle={toggleMute}
                    />
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={isMuted ? 0 : volume}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    aria-label="Ses seviyesi"
                    className="h-1 flex-1 cursor-pointer accent-[#F4F2EC]"
                  />
                  <span className="w-7 text-right text-[11px] tabular-nums text-[var(--semruk-muted)]">
                    {isMuted ? 0 : volume}%
                  </span>
                </div>
              </div>
            </div>

            {/* Right Lyrics Column */}
            <div className="min-h-0 lg:col-span-7">{renderLyricsColumn(false)}</div>
          </div>
        )}

        {stageMode === "cinema" && (
          <div className="mt-4 flex min-h-0 flex-1 flex-col gap-4">
            <div className="semruk-card mx-auto flex w-full max-w-2xl shrink-0 items-center justify-between gap-4 px-4 py-2.5">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <motion.div layoutId={coverLayoutId}>
                  <CoverSquare
                    src={currentTrack.coverUrl}
                    alt={currentTrack.title}
                    size={44}
                    rounded={isEditorial ? "rounded-md" : "rounded-xl"}
                  />
                </motion.div>
                <div className="min-w-0 flex-1">
                  <LiquidMorphText
                    text={currentTrack.title}
                    durationMs={560}
                    disabled={settings.reducedMotion}
                    className="text-sm font-semibold text-[var(--semruk-text)]"
                  />
                  <button
                    type="button"
                    onClick={() => void openArtistByName(currentTrack.artist)}
                    title={`${currentTrack.artist} sayfasına git`}
                    className="block max-w-full cursor-pointer truncate text-left text-xs text-[var(--semruk-muted)] transition-colors hover:text-[var(--semruk-text)] hover:underline"
                  >
                    {currentTrack.artist}
                  </button>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={skipPrev}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
                >
                  <ArrowIcon direction="left" />
                </button>
                <button
                  type="button"
                  onClick={togglePlayPause}
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#F4F2EC] text-[#08080B]"
                >
                  <PlayPauseAnimatedIcon isPlaying={isPlaying} />
                </button>
                <button
                  type="button"
                  onClick={skipNext}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
                >
                  <ArrowIcon direction="right" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1">{renderLyricsColumn(true)}</div>
          </div>
        )}

        {stageMode === "vinyl" && (
          <div className="mt-3 flex min-h-0 flex-1 flex-col justify-between gap-3">
            <VinylTurntable
              track={currentTrack}
              isPlaying={isPlaying}
              positionMs={positionMs}
              palette={palette}
              vinylStyle={settings.vinylStyle}
              sleeveState={sleeveState}
              onChangeSleeveState={setSleeveState}
              isBookletOpen={isBookletOpen}
              onChangeBookletOpen={setIsBookletOpen}
              onTogglePlay={togglePlayPause}
              activeLyrics={activeLyrics}
              activeLineIdx={activeLineIdx}
              onSeek={seekTo}
              reducedMotion={settings.reducedMotion}
              layoutId={coverLayoutId}
            />

            {/* Compact Bottom Transport + Morphing Track Title/Artist */}
            <div className="semruk-card mx-auto flex w-full max-w-3xl shrink-0 flex-col gap-2 px-5 py-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <LiquidMorphText
                    text={currentTrack.title}
                    durationMs={640}
                    disabled={settings.reducedMotion}
                    className="text-sm font-bold text-[var(--semruk-text)]"
                  />
                  <button
                    type="button"
                    onClick={() => void openArtistByName(currentTrack.artist)}
                    title={`${currentTrack.artist} sayfasına git`}
                    className="block max-w-full cursor-pointer truncate text-left text-xs text-[var(--semruk-muted)] transition-colors hover:text-[var(--semruk-text)] hover:underline"
                  >
                    {currentTrack.artist}
                  </button>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleShuffle}
                    className={cn(
                      "flex h-8 w-8 cursor-pointer items-center justify-center rounded-full hover:bg-white/10",
                      shuffle ? "text-[#1ED760]" : "text-[var(--semruk-muted)]",
                    )}
                  >
                    <Shuffle className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={skipPrev}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--semruk-text)] hover:bg-white/10"
                  >
                    <ArrowIcon direction="left" />
                  </button>
                  <button
                    type="button"
                    onClick={togglePlayPause}
                    className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#F4F2EC] text-[#08080B]"
                  >
                    <PlayPauseAnimatedIcon isPlaying={isPlaying} />
                  </button>
                  <button
                    type="button"
                    onClick={skipNext}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--semruk-text)] hover:bg-white/10"
                  >
                    <ArrowIcon direction="right" />
                  </button>
                  <button
                    type="button"
                    onClick={cycleRepeat}
                    className={cn(
                      "flex h-8 w-8 cursor-pointer items-center justify-center rounded-full hover:bg-white/10",
                      repeat !== "off"
                        ? "text-[#1ED760]"
                        : "text-[var(--semruk-muted)]",
                    )}
                  >
                    {repeat === "track" ? (
                      <Repeat1 className="h-3.5 w-3.5" />
                    ) : (
                      <Repeat className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="w-8 text-right text-[10px] tabular-nums text-[var(--semruk-muted)]">
                  {formatDuration(positionMs)}
                </span>
                <LiquidSeekBar
                  compact
                  positionMs={positionMs}
                  durationMs={currentTrack.durationMs}
                  onSeek={seekTo}
                  lyrics={activeLyrics}
                  enabled={settings.liquidSeekBar}
                  isEditorial={isEditorial}
                  className="flex-1"
                />
                <span className="w-8 text-[10px] tabular-nums text-[var(--semruk-muted)]">
                  {formatDuration(currentTrack.durationMs)}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
