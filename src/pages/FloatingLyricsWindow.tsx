import React, { useEffect, useState } from "react";
import { Lock, Music2, X } from "lucide-react";
import { LiquidMorphText } from "@/components/ui/morphing-text";
import {
  floatingLyricsIpc,
  type FloatingLyricsSyncPayload,
} from "@/services/floatingLyricsIpc";

export const FloatingLyricsWindow: React.FC = () => {
  const [data, setData] = useState<FloatingLyricsSyncPayload>({
    title: "Semruk Mini Sözler",
    artist: "Şarkı çalındığında sözler burada akar",
    currentLine: "♪  Semruk Player",
    nextLine: "Her şeyin üstünde yüzen söz penceresi",
    isPlaying: false,
    accentRgb: "120, 128, 160",
  });
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    let unlisten: (() => void) | null = null;
    let cancelled = false;

    void import("@tauri-apps/api/event").then(({ listen }) =>
      listen<FloatingLyricsSyncPayload>("semruk://lyrics-overlay-sync", (ev) => {
        if (ev.payload) setData(ev.payload);
      }).then((fn) => {
        if (cancelled) fn();
        else unlisten = fn;
      }),
    );

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  const handleLock = async () => {
    setLocked(true);
    await floatingLyricsIpc.setClickThrough(true);
  };

  const handleClose = async () => {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().close();
  };

  return (
    <div className="flex h-screen w-screen items-center justify-center p-2 select-none">
      <div
        data-tauri-drag-region
        style={{
          boxShadow: `inset 0 1px 0 rgba(255,255,255,0.14), 0 18px 40px rgba(0,0,0,0.6), 0 0 28px rgba(${data.accentRgb}, 0.22)`,
        }}
        className="group relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-[#09090D]/78 px-6 py-3 backdrop-blur-2xl"
      >
        {/* Top Track Whisper & Controls */}
        <div
          data-tauri-drag-region
          className="mb-1 flex w-full items-center justify-between gap-2 text-[10.5px] text-white/55"
        >
          <div
            data-tauri-drag-region
            className="flex min-w-0 items-center gap-1.5"
          >
            <Music2 className="h-3 w-3 shrink-0 text-[#1ED760]" />
            <span data-tauri-drag-region className="truncate font-medium">
              {data.title} — {data.artist}
            </span>
          </div>

          {!locked && (
            <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
              <button
                type="button"
                onClick={() => void handleLock()}
                title="Tıklama Geçirgen Kilitle (Ana pencereden tekrar kapatıp açabilirsin)"
                className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white/75 hover:bg-white/20 hover:text-white"
              >
                <Lock className="h-2.5 w-2.5" />
              </button>
              <button
                type="button"
                onClick={() => void handleClose()}
                title="Kapat"
                className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white/75 hover:bg-rose-500/80 hover:text-white"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </div>
          )}
        </div>

        {/* Liquid Morphing Current Lyric */}
        <LiquidMorphText
          text={data.currentLine || "♪"}
          align="center"
          durationMs={520}
          className="text-lg font-bold leading-snug tracking-[-0.02em] text-white sm:text-xl"
        />

        {/* Next Line Preview */}
        {data.nextLine && (
          <p className="mt-1 w-full truncate text-center text-xs font-medium text-white/45">
            {data.nextLine}
          </p>
        )}
      </div>
    </div>
  );
};
