import React, { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useSpring,
  type PanInfo,
} from "framer-motion";
import {
  ExternalLink,
  Pause,
  Play,
  RotateCw,
} from "lucide-react";
import { LiquidMorphText } from "@/components/ui/morphing-text";
import { isTauriRuntime } from "@/services/soloistBridge";
import { vinylScratchAudio } from "@/services/vinylScratchAudio";
import { usePlayerStore } from "@/store/usePlayerStore";
import { cn } from "@/lib/utils";
import type { LyricsPayload, Track, VinylStyle } from "@/types/music";

interface VinylTurntableProps {
  track: Track;
  isPlaying: boolean;
  positionMs: number;
  palette: { primary: string; secondary: string; tertiary: string };
  vinylStyle: VinylStyle;
  sleeveState: "unboxed" | "dismissed";
  onChangeSleeveState: (state: "unboxed" | "dismissed") => void;
  isBookletOpen: boolean;
  onChangeBookletOpen: (open: boolean) => void;
  onTogglePlay: () => void;
  activeLyrics: LyricsPayload | null;
  activeLineIdx: number;
  onSeek: (ms: number) => void;
  reducedMotion: boolean;
  layoutId?: string;
}

async function openExternalUrl(url: string): Promise<void> {
  if (isTauriRuntime()) {
    try {
      const { openUrl } = await import("@tauri-apps/plugin-opener");
      await openUrl(url);
      return;
    } catch {
      // ignore and fall back
    }
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

const MS_PER_DEGREE = 55; // ~19.8s per full 360° platter rotation

export const VinylTurntable: React.FC<VinylTurntableProps> = ({
  track,
  isPlaying,
  positionMs,
  palette,
  vinylStyle,
  sleeveState,
  onChangeSleeveState,
  isBookletOpen,
  onChangeBookletOpen,
  onTogglePlay,
  activeLyrics,
  activeLineIdx,
  onSeek,
  reducedMotion,
  layoutId,
}) => {
  const { creditsCache, creditsLoading, fetchCreditsForTrack, settings } =
    usePlayerStore();
  const [sheenAngle, setSheenAngle] = useState(32);
  const [isScratching, setIsScratching] = useState(false);
  const [tonearmJitterDeg, setTonearmJitterDeg] = useState(0);

  const scratchVolume = settings.scratchVolume ?? 75;

  const platterRef = useRef<HTMLDivElement>(null);
  const discRotation = useMotionValue(0);
  const motorSpeedRef = useRef(isPlaying ? 72 : 0);

  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    cx: number;
    cy: number;
    lastAngleDeg: number;
    lastMoveTime: number;
    accumulatedDeltaDeg: number;
    totalAbsTravelDeg: number;
    scratchEngaged: boolean;
    preScratchPosMs: number;
  }>({
    active: false,
    pointerId: -1,
    cx: 0,
    cy: 0,
    lastAngleDeg: 0,
    lastMoveTime: 0,
    accumulatedDeltaDeg: 0,
    totalAbsTravelDeg: 0,
    scratchEngaged: false,
    preScratchPosMs: 0,
  });

  // Subtle interactive 3D tilt springs for the turntable platter
  const rawTiltX = useMotionValue(0);
  const rawTiltY = useMotionValue(0);
  const tiltX = useSpring(rawTiltX, { stiffness: 180, damping: 22 });
  const tiltY = useSpring(rawTiltY, { stiffness: 180, damping: 22 });

  const credits = creditsCache[track.id];

  useEffect(() => {
    onChangeBookletOpen(false);
  }, [track.id, onChangeBookletOpen]);

  useEffect(() => {
    if (isBookletOpen && !credits) {
      void fetchCreditsForTrack(track);
    }
  }, [isBookletOpen, credits, track, fetchCreditsForTrack]);

  // Keep latest callbacks/props in refs for clean unmount & rAF loop
  const latestRef = useRef({
    isPlaying,
    reducedMotion,
    scratchVolume,
  });
  latestRef.current = {
    isPlaying,
    reducedMotion,
    scratchVolume,
  };

  // 60fps JS turntable motor spin + idle cue silence detector during scratching
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dtSec = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const drag = dragRef.current;
      const {
        isPlaying: playing,
        reducedMotion: reduced,
        scratchVolume: scratchVol,
      } = latestRef.current;

      if (drag.scratchEngaged) {
        if (now - drag.lastMoveTime > 55) {
          if (scratchVol > 0) {
            vinylScratchAudio.updateScratch(0, 0, scratchVol / 100);
          }
          setTonearmJitterDeg(0);
        }
      } else {
        const targetSpeed = playing && !reduced ? 72 : 0;
        const accel = playing ? 5.5 : 8.5;
        motorSpeedRef.current +=
          (targetSpeed - motorSpeedRef.current) * Math.min(1, accel * dtSec);
        if (Math.abs(motorSpeedRef.current) > 0.25) {
          discRotation.set(
            discRotation.get() + motorSpeedRef.current * dtSec,
          );
        }
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [discRotation]);

  // Safety cleanup on unmount: stop scratch synth if mid-drag
  useEffect(() => {
    return () => {
      const drag = dragRef.current;
      if (drag.scratchEngaged) {
        vinylScratchAudio.stopScratch();
        drag.scratchEngaged = false;
        drag.active = false;
      }
    };
  }, []);

  const isSynced =
    activeLyrics?.syncType === "syllable" || activeLyrics?.syncType === "line";

  const prevLine =
    isSynced && activeLineIdx > 0 ? activeLyrics?.lines[activeLineIdx - 1] : null;
  const currLine =
    isSynced && activeLineIdx >= 0
      ? activeLyrics?.lines[activeLineIdx]
      : activeLyrics?.lines[0] ?? null;
  const nextLine =
    isSynced &&
    activeLyrics &&
    activeLineIdx >= 0 &&
    activeLineIdx + 1 < activeLyrics.lines.length
      ? activeLyrics.lines[activeLineIdx + 1]
      : null;

  const isTinted = vinylStyle === "album-tinted";
  const isDismissed = sleeveState === "dismissed";

  const handleSleeveDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    if (info.offset.x < -75 || info.velocity.x < -260) {
      onChangeBookletOpen(false);
      onChangeSleeveState("dismissed");
    }
  };

  const getPointerAngleDeg = (
    clientX: number,
    clientY: number,
    cx: number,
    cy: number,
  ): number => (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI;

  const handlePlatterPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const el = platterRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const startAngle = getPointerAngleDeg(e.clientX, e.clientY, cx, cy);

    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture fails
    }

    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      cx,
      cy,
      lastAngleDeg: startAngle,
      lastMoveTime: performance.now(),
      accumulatedDeltaDeg: 0,
      totalAbsTravelDeg: 0,
      scratchEngaged: false,
      preScratchPosMs: positionMs,
    };
  };

  const handlePlatterPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;

    const now = performance.now();
    const angle = getPointerAngleDeg(e.clientX, e.clientY, drag.cx, drag.cy);
    let deltaDeg = angle - drag.lastAngleDeg;
    if (deltaDeg > 180) deltaDeg -= 360;
    if (deltaDeg < -180) deltaDeg += 360;

    const dtSec = Math.max(0.004, (now - drag.lastMoveTime) / 1000);
    const angularVel = deltaDeg / dtSec;

    drag.lastAngleDeg = angle;
    drag.lastMoveTime = now;
    drag.accumulatedDeltaDeg += deltaDeg;
    drag.totalAbsTravelDeg += Math.abs(deltaDeg);

    // 1:1 tactile rotation immediately
    discRotation.set(discRotation.get() + deltaDeg);

    if (!drag.scratchEngaged && drag.totalAbsTravelDeg >= 5) {
      drag.scratchEngaged = true;
      setIsScratching(true);

      if (scratchVolume > 0) {
        vinylScratchAudio.startScratch(scratchVolume / 100);
      }
    }

    if (drag.scratchEngaged) {
      setTonearmJitterDeg(
        Math.max(-3.5, Math.min(3.5, -angularVel * 0.0045)),
      );

      if (scratchVolume > 0) {
        vinylScratchAudio.updateScratch(
          deltaDeg,
          angularVel,
          scratchVolume / 100,
        );
      }
    }
  };

  const finishPlatterGesture = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;

    const el = platterRef.current;
    if (el) {
      try {
        if (el.hasPointerCapture(e.pointerId)) {
          el.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
    }

    const wasScratch = drag.scratchEngaged;
    const accumulated = drag.accumulatedDeltaDeg;
    const prePos = drag.preScratchPosMs;

    drag.active = false;
    drag.scratchEngaged = false;

    if (!wasScratch) {
      onTogglePlay();
      return;
    }

    vinylScratchAudio.stopScratch();
    setTonearmJitterDeg(0);
    setIsScratching(false);

    const duration = Math.max(1000, track.durationMs || 240_000);
    const targetMs = Math.max(
      0,
      Math.min(duration, Math.round(prePos + accumulated * MS_PER_DEGREE)),
    );

    // Let motor smoothly recover after flick/scratch
    motorSpeedRef.current = isPlaying ? 26 : 0;

    onSeek(targetMs);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-between gap-2 overflow-hidden py-1">
      {/* Center Stage: Giant 3D Vinyl Turntable + Draggable/Tossable Sleeve */}
      <div
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
          const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
          setSheenAngle(Math.round(40 + nx * 90));
          if (!reducedMotion) {
            rawTiltY.set(nx * 10);
            rawTiltX.set(-ny * 8);
          }
        }}
        onMouseLeave={() => {
          rawTiltX.set(0);
          rawTiltY.set(0);
        }}
        style={{ perspective: 1400 }}
        className="relative flex min-h-0 flex-1 w-full items-center justify-center py-2"
      >
        {/* Spatial Underglow Floor Reflection */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-1 left-1/2 h-20 w-[440px] -translate-x-1/2 rounded-full blur-3xl transition-colors duration-1000"
          style={{
            background: `radial-gradient(ellipse at center, rgba(${palette.primary}, 0.52), transparent 72%)`,
          }}
        />

        {/* 1. Draggable & Tossable Album Sleeve / 3D Booklet */}
        <AnimatePresence>
          {!isDismissed && (
            <motion.div
              key="vinyl-sleeve"
              drag={!isBookletOpen ? "x" : false}
              dragConstraints={{ left: -240, right: 20 }}
              dragElastic={0.28}
              onDragEnd={handleSleeveDragEnd}
              initial={{ x: -180, opacity: 0, rotate: -10 }}
              animate={{
                x: isBookletOpen ? -24 : -78,
                opacity: 1,
                rotate: isBookletOpen ? 0 : -2,
              }}
              exit={{
                x: -540,
                opacity: 0,
                rotate: -24,
                scale: 0.86,
                transition: { duration: 0.34, ease: "easeIn" },
              }}
              transition={{ type: "spring", stiffness: 210, damping: 24 }}
              whileDrag={{ cursor: "grabbing", scale: 0.98, rotate: -6 }}
              style={{ perspective: 1200 }}
              className="relative z-20 -mr-[112px] h-[220px] w-[220px] shrink-0 cursor-grab sm:-mr-[136px] sm:h-[258px] sm:w-[258px]"
            >
              <motion.div
                animate={{ rotateY: isBookletOpen ? 180 : 0 }}
                transition={{ type: "spring", stiffness: 180, damping: 22 }}
                style={{ transformStyle: "preserve-3d" }}
                className="relative h-full w-full"
              >
                {/* FRONT FACE: Sleeve Cover + Drag Hint */}
                <div
                  style={{ backfaceVisibility: "hidden" }}
                  className="group absolute inset-0 overflow-hidden rounded-2xl border border-white/18 bg-[#111115] shadow-[0_28px_64px_rgba(0,0,0,0.78)]"
                >
                  <motion.img
                    layoutId={layoutId}
                    src={track.coverUrl}
                    alt={track.title}
                    draggable={false}
                    className="h-full w-full object-cover select-none"
                  />
                  {/* Tactile sleeve edge wear + sheen */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-r from-white/[0.08] via-transparent to-black/35"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-3 rounded-full border border-white/[0.06]"
                  />

                  <span className="pointer-events-none absolute top-2.5 left-2.5 rounded-full bg-black/60 px-2.5 py-0.5 text-[10px] font-medium text-white/80 opacity-0 backdrop-blur-md transition-opacity group-hover:opacity-100">
                    ← Çıkarıp atmak için sola sürükle
                  </span>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onChangeBookletOpen(true);
                    }}
                    className="semruk-pill-glass absolute bottom-3 left-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-medium text-white opacity-90 transition-transform hover:scale-105"
                  >
                    <RotateCw className="h-3 w-3" />
                    Künye
                  </button>
                </div>

                {/* BACK FACE: Liner Notes Booklet */}
                <div
                  style={{
                    backfaceVisibility: "hidden",
                    transform: "rotateY(180deg)",
                  }}
                  className="semruk-card absolute inset-0 flex flex-col justify-between overflow-y-auto no-scrollbar rounded-2xl bg-[#101015]/96 p-4 text-left shadow-[0_28px_64px_rgba(0,0,0,0.82)]"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2 border-b border-[var(--semruk-border)] pb-2">
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--semruk-muted)]">
                          Plak Kitapçığı
                        </p>
                        <p className="truncate text-sm font-bold text-[var(--semruk-text)]">
                          {track.title}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onChangeBookletOpen(false)}
                        className="shrink-0 cursor-pointer rounded-full border border-[var(--semruk-border)] p-1 text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
                        title="Kapağa Dön"
                      >
                        <RotateCw className="h-3 w-3" />
                      </button>
                    </div>

                    {creditsLoading && !credits ? (
                      <p className="py-6 text-center text-xs text-[var(--semruk-muted)]">
                        MusicBrainz &amp; künye bilgileri getiriliyor...
                      </p>
                    ) : (
                      <div className="space-y-2 text-[11.5px] leading-relaxed">
                        <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-[var(--semruk-border)] bg-black/30 p-2">
                          <div>
                            <span className="block text-[9.5px] uppercase text-[var(--semruk-muted)]">
                              Yayın
                            </span>
                            <span className="font-medium text-[var(--semruk-text)]">
                              {credits?.releaseDate || "—"}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[9.5px] uppercase text-[var(--semruk-muted)]">
                              Şirket
                            </span>
                            <span className="block truncate font-medium text-[var(--semruk-text)]">
                              {credits?.label || "Bağımsız / Spotify"}
                            </span>
                          </div>
                        </div>

                        {credits?.producers && credits.producers.length > 0 && (
                          <div>
                            <span className="text-[10px] font-semibold uppercase text-[var(--semruk-muted)]">
                              Prodüksiyon:{" "}
                            </span>
                            <span className="text-[var(--semruk-text)]">
                              {credits.producers.slice(0, 4).join(", ")}
                            </span>
                          </div>
                        )}

                        {credits?.writers && credits.writers.length > 0 && (
                          <div>
                            <span className="text-[10px] font-semibold uppercase text-[var(--semruk-muted)]">
                              Söz &amp; Müzik:{" "}
                            </span>
                            <span className="text-[var(--semruk-text)]">
                              {credits.writers.slice(0, 4).join(", ")}
                            </span>
                          </div>
                        )}

                        {credits?.artistBio ? (
                          <p className="line-clamp-4 text-[11px] leading-relaxed text-[var(--semruk-muted)]">
                            {credits.artistBio}
                          </p>
                        ) : (
                          <p className="text-[11px] text-[var(--semruk-muted)]">
                            {track.artist} — {track.album}
                          </p>
                        )}

                        {credits?.artistSummaryUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              void openExternalUrl(credits.artistSummaryUrl!)
                            }
                            className="inline-flex cursor-pointer items-center gap-1 text-[10.5px] font-medium text-[var(--semruk-text)] underline"
                          >
                            Sanatçı Biyografisi (Wikipedia)
                            <ExternalLink className="h-2.5 w-2.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 2. Giant 3D Turntable Platter + Vinyl + S-Tonearm (Hero Centerpiece) */}
        <motion.div
          animate={{
            x: isDismissed ? 0 : isBookletOpen ? 24 : 58,
            scale: isDismissed ? 1.07 : 1,
          }}
          transition={{ type: "spring", stiffness: 170, damping: 22 }}
          style={{
            rotateX: tiltX,
            rotateY: tiltY,
            transformStyle: "preserve-3d",
          }}
          className="relative z-10 flex items-center justify-center"
        >
          {/* Multi-layered 3D Metallic Platter Rim & Base Depth (Interactive Scratch Target) */}
          <div
            ref={platterRef}
            onPointerDown={handlePlatterPointerDown}
            onPointerMove={handlePlatterPointerMove}
            onPointerUp={finishPlatterGesture}
            onPointerCancel={finishPlatterGesture}
            style={{ touchAction: "none" }}
            className="group relative flex h-[284px] w-[284px] cursor-grab select-none items-center justify-center rounded-full border border-white/15 bg-gradient-to-b from-[#2A2A32] via-[#121217] to-[#08080B] p-2.5 shadow-[0_32px_70px_rgba(0,0,0,0.85),inset_0_2px_4px_rgba(255,255,255,0.22)] active:cursor-grabbing sm:h-[328px] sm:w-[328px]"
          >
            {/* Subtle Strobe Dotted Platter Rim */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-1 rounded-full border border-dashed border-white/15"
            />

            {/* Spinning & Scratchable 3D Vinyl Record */}
            <motion.div
              className={cn(
                "relative flex h-full w-full items-center justify-center rounded-full border shadow-[0_14px_34px_rgba(0,0,0,0.9),inset_0_1px_2px_rgba(255,255,255,0.28)]",
                isTinted ? "border-white/25" : "border-white/10",
              )}
              style={{
                rotate: discRotation,
                background: isTinted
                  ? `radial-gradient(circle at center, rgba(${palette.primary}, 0.88) 0%, rgba(${palette.secondary}, 0.74) 46%, rgba(${palette.tertiary}, 0.90) 84%, rgba(16,16,22,0.98) 100%)`
                  : "radial-gradient(circle at center, #1C1C22 0%, #09090C 56%, #16161B 76%, #060608 100%)",
              }}
            >
              {/* Dense Concentric Micro Grooves */}
              {[95, 90, 84, 78, 72, 66, 60, 54, 48].map((pct) => (
                <div
                  key={pct}
                  aria-hidden="true"
                  style={{ width: `${pct}%`, height: `${pct}%` }}
                  className={cn(
                    "pointer-events-none absolute rounded-full border",
                    isTinted ? "border-white/[0.13]" : "border-white/[0.06]",
                  )}
                />
              ))}

              {/* Dual-Cone Anisotropic Specular Groove Sheen */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full opacity-65 mix-blend-screen transition-[background] duration-150"
                style={{
                  background: `conic-gradient(from ${sheenAngle}deg, transparent 0deg, rgba(255,255,255,0.26) 24deg, transparent 58deg, transparent 180deg, rgba(255,255,255,0.18) 204deg, transparent 238deg)`,
                }}
              />

              {/* Center Paper Record Label */}
              <div className="pointer-events-none relative h-[108px] w-[108px] overflow-hidden rounded-full border-2 border-black/60 shadow-[0_4px_18px_rgba(0,0,0,0.6)] sm:h-[124px] sm:w-[124px]">
                <img
                  src={track.coverUrl}
                  alt={track.title}
                  draggable={false}
                  className="h-full w-full select-none object-cover"
                />
                {/* Machined Metallic Spindle Pin */}
                <div className="absolute left-1/2 top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/55 bg-gradient-to-b from-[#E8E6DF] to-[#4A4843] shadow-md">
                  <div className="absolute inset-1 rounded-full bg-[#09090C]" />
                </div>
              </div>
            </motion.div>

            {/* Subtle Center Hover Play/Pause Cue */}
            {!isScratching && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-full bg-black/25 opacity-0 transition-opacity group-hover:opacity-100">
                <span className="semruk-pill-glass flex h-11 w-11 items-center justify-center rounded-full text-white shadow-xl">
                  {isPlaying ? (
                    <Pause className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="h-4 w-4 translate-x-[0.5px] fill-current" />
                  )}
                </span>
              </div>
            )}
          </div>

          {/* Sculpted 3D Metallic S-Tonearm Assembly */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-5 top-2 z-30 sm:-right-7 sm:top-3"
          >
            {/* Gimbal Base Mount */}
            <div className="relative h-11 w-11 rounded-full border border-white/25 bg-gradient-to-b from-[#2E2E36] to-[#121216] shadow-[0_10px_24px_rgba(0,0,0,0.75)]">
              <div className="absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/20 bg-gradient-to-b from-[#E5E3DC] to-[#7D7B74]" />

              {/* Rotating S-Tonearm */}
              <motion.div
                animate={{
                  rotate: (isPlaying || isScratching ? 24 : 1) + tonearmJitterDeg,
                }}
                transition={
                  isScratching
                    ? { type: "spring", stiffness: 420, damping: 22 }
                    : { type: "spring", stiffness: 115, damping: 17 }
                }
                style={{ transformOrigin: "50% 10px" }}
                className="absolute left-1/2 top-2.5 -translate-x-1/2"
              >
                {/* Rear Counterweight Cylinder */}
                <div className="-mt-6 mx-auto h-5 w-4 rounded-sm border border-white/25 bg-gradient-to-r from-[#585651] via-[#C9C6BE] to-[#585651] shadow-md" />
                {/* Brushed Arm Tube */}
                <div className="mx-auto h-[142px] w-[5px] rounded-full bg-gradient-to-r from-[#85827C] via-[#F2F0EA] to-[#686660] shadow-[2px_4px_12px_rgba(0,0,0,0.6)] sm:h-[164px]" />
                {/* Angled Headshell Cartridge + Active Stylus LED */}
                <div className="-ml-[5px] -mt-1 h-7 w-3.5 rotate-[20deg] rounded-sm border border-white/35 bg-[#16161B] shadow-lg">
                  <span
                    className={cn(
                      "mx-auto mt-4 block h-1.5 w-1.5 rounded-full transition-colors",
                      isPlaying ? "bg-[#1ED760] shadow-[0_0_8px_#1ED760]" : "bg-white/30",
                    )}
                  />
                </div>
              </motion.div>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Plak Altı MorphingText Şarkı Sözü Şeridi */}
      <div className="semruk-card mx-auto flex w-full max-w-2xl shrink-0 flex-col items-center justify-center gap-1 px-6 py-3 text-center">
        <p className="min-h-[15px] w-full truncate text-[11px] text-[var(--semruk-muted)] opacity-55">
          {prevLine?.text || "\u00A0"}
        </p>

        {currLine ? (
          <button
            type="button"
            onClick={() => isSynced && onSeek(currLine.startMs)}
            className="w-full cursor-pointer focus:outline-none"
          >
            <LiquidMorphText
              text={currLine.text}
              align="center"
              durationMs={540}
              disabled={reducedMotion}
              className="text-lg font-bold leading-snug tracking-[-0.02em] text-white sm:text-2xl"
            />
          </button>
        ) : (
          <p className="text-sm font-medium text-[var(--semruk-muted)]">
            {activeLyrics?.syncType === "instrumental"
              ? "Enstrümantal Parça"
              : "♪  Şarkı sözü bulunamadı"}
          </p>
        )}

        {nextLine ? (
          <button
            type="button"
            onClick={() => onSeek(nextLine.startMs)}
            className="min-h-[16px] w-full cursor-pointer truncate text-xs text-[var(--semruk-muted)] opacity-75 transition-opacity hover:opacity-100"
          >
            {nextLine.text}
          </button>
        ) : (
          <p className="min-h-[16px] text-xs opacity-0">.</p>
        )}
      </div>
    </div>
  );
};
