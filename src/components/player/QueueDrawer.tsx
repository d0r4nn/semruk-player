import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Play, Trash2, X } from "lucide-react";
import { CoverSquare } from "@/components/ui/CoverSquare";
import { formatDuration, usePlayerStore } from "@/store/usePlayerStore";

export const QueueDrawer: React.FC = () => {
  const {
    isQueueOpen,
    toggleQueue,
    tracks,
    currentTrackId,
    liveTrack,
    liveQueue,
    wsConnected,
    soloistLoggedIn,
    isPlaying,
    queueIds,
    playTrack,
  } = usePlayerStore();

  const isSoloistMode = wsConnected && soloistLoggedIn;
  const currentTrack =
    (isSoloistMode && liveTrack) || tracks.find((t) => t.id === currentTrackId);

  const queuedTracks = isSoloistMode
    ? liveQueue
    : queueIds
        .map((id) => tracks.find((t) => t.id === id))
        .filter((t): t is NonNullable<typeof t> => Boolean(t));

  return (
    <AnimatePresence>
      {isQueueOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => toggleQueue(false)}
            className="fixed inset-0 z-40 bg-black/45"
          />
          <motion.aside
            initial={{ x: 350, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 350, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 30 }}
            className="semruk-card fixed bottom-4 right-4 top-12 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-[var(--semruk-border)] px-4 py-3.5">
              <div>
                <h3 className="text-sm font-bold text-[var(--semruk-text)]">
                  Çalma Sırası
                </h3>
                <p className="text-[11px] text-[var(--semruk-muted)]">
                  {isSoloistMode ? "Soloist canlı kuyruk" : "Yerel kuyruk önizlemesi"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => toggleQueue(false)}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--semruk-muted)] transition-colors hover:bg-white/10 hover:text-[var(--semruk-text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-3">
              {currentTrack && (
                <div>
                  <p className="mb-2 px-1 text-[11px] font-medium text-[#8E8C86]">
                    Şu An Çalıyor
                  </p>
                  <div className="flex items-center gap-2.5 rounded-xl border border-[#26262C] bg-[#1B1B21] p-2">
                    <CoverSquare
                      src={currentTrack.coverUrl}
                      alt={currentTrack.title}
                      size={40}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {isPlaying && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-[#1ED760]" />
                        )}
                        <p className="truncate text-xs font-semibold text-[#F4F2EC]">
                          {currentTrack.title}
                        </p>
                      </div>
                      <p className="truncate text-[11px] text-[#8E8C86]">
                        {currentTrack.artist}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <p className="mb-2 px-1 text-[11px] font-medium text-[#8E8C86]">
                  Sıradaki Parçalar ({queuedTracks.length})
                </p>
                <div className="space-y-1">
                  {queuedTracks.map((track, idx) => (
                    <div
                      key={`${track.id}-${idx}`}
                      onClick={() => playTrack(track.id)}
                      className="group flex cursor-pointer items-center gap-2.5 rounded-xl p-2 transition-colors hover:bg-[#1D1D23]"
                    >
                      <div className="relative h-9 w-9 shrink-0">
                        <CoverSquare
                          src={track.coverUrl}
                          alt={track.title}
                          size={36}
                        />
                        <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/60 opacity-0 transition group-hover:opacity-100">
                          <Play className="h-3.5 w-3.5 fill-white text-white" />
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-[#F4F2EC]">
                          {track.title}
                        </p>
                        <p className="truncate text-[11px] text-[#8E8C86]">
                          {track.artist}
                        </p>
                      </div>
                      <span className="text-[11px] tabular-nums text-[#8E8C86]">
                        {formatDuration(track.durationMs)}
                      </span>
                    </div>
                  ))}
                  {queuedTracks.length === 0 && (
                    <div className="flex flex-col items-center justify-center py-8 text-center text-xs text-[#8E8C86]">
                      <Trash2 className="mb-2 h-5 w-5 opacity-40" />
                      Sıra boş
                    </div>
                  )}
                </div>
              </div>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};
