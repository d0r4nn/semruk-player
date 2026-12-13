import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ListMusic, Mic2, Repeat, Repeat1, Shuffle, X } from "lucide-react";
import {
  ArrowIcon,
  PlayPauseAnimatedIcon,
  VolumeIcon,
} from "@/components/ui/skiper-ui/skiper99";
import { CoverSquare } from "@/components/ui/CoverSquare";
import { DevicePickerPopover } from "@/components/player/DevicePickerPopover";
import { SleepTimerPopover } from "@/components/player/SleepTimerPopover";
import { LiquidSeekBar } from "@/components/player/LiquidSeekBar";
import { TrackTransitionText } from "@/components/player/TrackTransitionText";
import { formatDuration, usePlayerStore } from "@/store/usePlayerStore";
import { cn } from "@/lib/utils";

export const NowPlayingPill: React.FC = () => {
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
    previewRemainingSec,
    isQueueOpen,
    settings,
    activeLyrics,
    spotifyLoggedIn,
    soloistBusy,
    startSoloistEngine,
    togglePlayPause,
    skipNext,
    skipPrev,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    toggleQueue,
    stopPreview,
    openNowPlaying,
    openArtistByName,
  } = usePlayerStore();

  const [isHovered, setIsHovered] = useState(false);
  const [isInteracting, setIsInteracting] = useState(false);
  const [devicePopoverOpen, setDevicePopoverOpen] = useState(false);
  const [sleepPopoverOpen, setSleepPopoverOpen] = useState(false);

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

  const isExpanded =
    isHovered || isInteracting || devicePopoverOpen || sleepPopoverOpen;
  const isPreviewActive = previewTrackId === currentTrack.id;
  const isEditorial = settings.theme === "editorial-luxury";
  const coverLayoutId = settings.reducedMotion ? undefined : "semruk-active-cover";

  return (
    <div className="fixed bottom-[86px] left-1/2 z-40 -translate-x-1/2">
      <motion.div
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => {
          setIsHovered(false);
          setIsInteracting(false);
        }}
        initial={false}
        animate={{
          width: isExpanded ? 736 : 276,
          height: isExpanded ? 66 : 46,
          borderRadius: 9999,
        }}
        transition={{
          type: "spring",
          stiffness: 320,
          damping: 28,
          mass: 0.85,
        }}
        style={{
          maxWidth: "93vw",
          overflow:
            devicePopoverOpen || sleepPopoverOpen ? "visible" : "hidden",
        }}
        className="semruk-pill-glass relative flex items-center px-2.5"
      >
        <AnimatePresence mode="wait" initial={false}>
          {!isExpanded ? (
            <motion.div
              key="compact"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              onClick={openNowPlaying}
              title="Şarkı Sözleri & Sahneyi Aç (L)"
              className="flex w-full cursor-pointer items-center gap-2.5 px-0.5"
            >
              <motion.div layoutId={coverLayoutId}>
                <CoverSquare
                  src={currentTrack.coverUrl}
                  alt={currentTrack.title}
                  size={30}
                  rounded="rounded-full"
                />
              </motion.div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[var(--semruk-text)]">
                  {currentTrack.title}
                </p>
                <p className="truncate text-[10px] text-[var(--semruk-muted)]">
                  {isPreviewActive
                    ? `Önizleme${previewRemainingSec ? ` (${previewRemainingSec}s)` : ""} • `
                    : ""}
                  {currentTrack.artist}
                </p>
              </div>

              <div className="flex h-5 w-7 shrink-0 items-center justify-center gap-[2px] pr-1">
                {isPlaying ? (
                  [0, 1, 2].map((bar) => (
                    <motion.span
                      key={bar}
                      animate={{
                        height: [4, 12 - bar * 2, 5, 13, 4],
                      }}
                      transition={{
                        repeat: Infinity,
                        duration: 0.8 + bar * 0.18,
                        ease: "easeInOut",
                      }}
                      className="w-[2px] rounded-full bg-[#1ED760]"
                    />
                  ))
                ) : (
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      wsConnected && soloistLoggedIn
                        ? "bg-[#1ED760]/75"
                        : spotifyLoggedIn
                          ? "bg-amber-400"
                          : "bg-[var(--semruk-muted)]/45",
                    )}
                  />
                )}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="expanded"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.15 }}
              className="flex w-full items-center justify-between gap-3 px-1"
            >
              {/* Left: Clickable Cover/Title -> Stage, Clickable Artist -> Artist Page */}
              <div className="flex w-[190px] min-w-0 shrink-0 items-center gap-2.5 text-left">
                <button
                  type="button"
                  onClick={openNowPlaying}
                  title="Şarkı Sözleri & Sahne (L)"
                  className="group shrink-0 cursor-pointer"
                >
                  <motion.div
                    layoutId={coverLayoutId}
                    className="transition-transform group-hover:scale-105"
                  >
                    <CoverSquare
                      src={currentTrack.coverUrl}
                      alt={currentTrack.title}
                      size={42}
                      rounded="rounded-full"
                    />
                  </motion.div>
                </button>

                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={openNowPlaying}
                    title="Şarkı Sözleri & Sahne (L)"
                    className="block w-full cursor-pointer truncate text-left hover:underline"
                  >
                    <TrackTransitionText
                      text={currentTrack.title}
                      className="text-[13px]"
                    />
                  </button>
                  <div className="flex items-center gap-1.5">
                    {isPreviewActive && (
                      <span className="shrink-0 rounded bg-[#24242B] px-1 py-0.5 text-[9px] font-medium tabular-nums text-[#1ED760]">
                        Önizleme{previewRemainingSec ? ` ${previewRemainingSec}s` : ""}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void openArtistByName(currentTrack.artist);
                      }}
                      title={`${currentTrack.artist} sayfasına git`}
                      className="block max-w-full cursor-pointer truncate text-left text-[11px] text-[var(--semruk-muted)] transition-colors hover:text-[var(--semruk-text)] hover:underline"
                    >
                      {currentTrack.artist}
                    </button>
                  </div>
                </div>
              </div>

              {/* Center: Controls + Liquid Seek Bar */}
              <div className="flex flex-1 flex-col items-center justify-center gap-0.5 px-1">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={toggleShuffle}
                    title="Karıştır"
                    className={cn(
                      "flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-white/10",
                      shuffle
                        ? "text-[var(--semruk-text)]"
                        : "text-[var(--semruk-muted)]",
                    )}
                  >
                    <Shuffle className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={skipPrev}
                    title="Önceki Parça"
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--semruk-muted)] transition-colors hover:bg-white/10 hover:text-[var(--semruk-text)]"
                  >
                    <ArrowIcon direction="left" />
                  </button>

                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.06 }}
                    whileTap={{ scale: 0.93 }}
                    onClick={togglePlayPause}
                    title={isPlaying ? "Duraklat" : "Oynat"}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[#F4F2EC] text-[#08080B] transition-opacity hover:opacity-90"
                  >
                    <PlayPauseAnimatedIcon isPlaying={isPlaying} />
                  </motion.button>

                  <button
                    type="button"
                    onClick={skipNext}
                    title="Sonraki Parça"
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--semruk-muted)] transition-colors hover:bg-white/10 hover:text-[var(--semruk-text)]"
                  >
                    <ArrowIcon direction="right" />
                  </button>

                  <button
                    type="button"
                    onClick={cycleRepeat}
                    title="Tekrar Modu"
                    className={cn(
                      "flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-white/10",
                      repeat !== "off"
                        ? "text-[var(--semruk-text)]"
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

                <div className="flex w-full items-center gap-2">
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

              {/* Right: Start Soloist Button (when disconnected) + Stop Preview + Volume + Lyrics + Queue */}
              <div className="flex shrink-0 items-center gap-1 pr-1">
                {spotifyLoggedIn && !wsConnected && (
                  <button
                    type="button"
                    disabled={soloistBusy}
                    onClick={() => void startSoloistEngine()}
                    title="Ses motoru (Soloist) bağlı değil — başlatmak için tıkla"
                    className="cursor-pointer rounded-full border border-amber-400/35 bg-amber-400/15 px-2.5 py-1 text-[10px] font-semibold text-amber-200 transition-colors hover:bg-amber-400/25 disabled:opacity-50"
                  >
                    {soloistBusy ? "Açılıyor..." : "Sesi Başlat"}
                  </button>
                )}

                {isPreviewActive && (
                  <button
                    type="button"
                    onClick={stopPreview}
                    title="Önizlemeyi Kapat ve Önceki Şarkıya Dön"
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface-2)] text-[var(--semruk-text)] transition-colors hover:border-[var(--semruk-border-hover)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}

                <div className="flex items-center gap-1 rounded-full bg-white/5 px-2 py-1">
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
                    onMouseDown={() => setIsInteracting(true)}
                    onMouseUp={() => setIsInteracting(false)}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    aria-label="Ses seviyesi"
                    className="h-1 w-12 cursor-pointer accent-[#F4F2EC]"
                  />
                </div>

                <DevicePickerPopover
                  placement="top"
                  onOpenChange={setDevicePopoverOpen}
                />

                <SleepTimerPopover
                  compact
                  placement="top"
                  onOpenChange={setSleepPopoverOpen}
                />

                <button
                  type="button"
                  onClick={openNowPlaying}
                  title="Şarkı Sözleri & Sahne (L)"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--semruk-muted)] transition-colors hover:bg-white/10 hover:text-[var(--semruk-text)]"
                >
                  <Mic2 className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => toggleQueue()}
                  title="Sıradakiler (Q)"
                  className={cn(
                    "flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-colors",
                    isQueueOpen
                      ? "bg-white/12 text-[var(--semruk-text)]"
                      : "text-[var(--semruk-muted)] hover:bg-white/10 hover:text-[var(--semruk-text)]",
                  )}
                >
                  <ListMusic className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
};
