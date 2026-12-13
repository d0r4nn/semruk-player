import React, { useMemo, useState } from "react";
import { Clock3, Disc3, Flame, Trash2, Users, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import {
  clearListeningEvents,
  computePulseSummary,
  type PulseRange,
} from "@/services/listeningStats";
import { usePlayerStore } from "@/store/usePlayerStore";

const RANGE_OPTIONS: Array<{ id: PulseRange; label: string }> = [
  { id: "today", label: "Bugün" },
  { id: "week", label: "Son 7 Gün" },
  { id: "all", label: "Tüm Zamanlar" },
];

export const PulseStatsModal: React.FC = () => {
  const { isPulseOpen, togglePulseModal, openArtistByName, showToast } =
    usePlayerStore();
  const [range, setRange] = useState<PulseRange>("week");
  const [confirmClear, setConfirmClear] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const summary = useMemo(
    () => computePulseSummary(range),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [range, isPulseOpen, refreshTick],
  );

  const maxHourCount = useMemo(
    () => Math.max(1, ...summary.hourlyCounts),
    [summary.hourlyCounts],
  );

  const handleClear = () => {
    clearListeningEvents();
    setConfirmClear(false);
    setRefreshTick((t) => t + 1);
    showToast("Dinleme geçmişi temizlendi.");
  };

  return (
    <AnimatePresence>
      {isPulseOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => togglePulseModal(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)] shadow-2xl"
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--semruk-border)] px-6 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--semruk-surface)] text-[#1ED760]">
                  <Clock3 className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="font-display text-lg font-semibold text-[var(--semruk-text)]">
                    Stats
                  </h2>
                  <p className="text-xs text-[var(--semruk-muted)]">
                    Kişisel dinleme istatistiklerin
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface)] p-0.5">
                  {RANGE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRange(opt.id)}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                        range === opt.id
                          ? "bg-[var(--semruk-text)] text-[var(--semruk-bg)]"
                          : "text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => togglePulseModal(false)}
                  aria-label="Kapat"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--semruk-border)] text-[var(--semruk-muted)] transition-colors hover:text-[var(--semruk-text)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-6 overflow-y-auto p-6">
              {/* KPI Grid */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-surface)] p-4">
                  <div className="mb-1 flex items-center gap-1.5 text-xs text-[var(--semruk-muted)]">
                    <Flame className="h-3.5 w-3.5" />
                    Toplam Çalma
                  </div>
                  <p className="font-display text-2xl font-bold text-[var(--semruk-text)]">
                    {summary.totalPlays}
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-surface)] p-4">
                  <div className="mb-1 flex items-center gap-1.5 text-xs text-[var(--semruk-muted)]">
                    <Clock3 className="h-3.5 w-3.5" />
                    Dinleme Süresi
                  </div>
                  <p className="font-display text-2xl font-bold text-[var(--semruk-text)]">
                    {summary.totalMinutes}{" "}
                    <span className="text-xs font-normal text-[var(--semruk-muted)]">
                      dk
                    </span>
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-surface)] p-4">
                  <div className="mb-1 flex items-center gap-1.5 text-xs text-[var(--semruk-muted)]">
                    <Disc3 className="h-3.5 w-3.5" />
                    Farklı Parça
                  </div>
                  <p className="font-display text-2xl font-bold text-[var(--semruk-text)]">
                    {summary.uniqueTracks}
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-surface)] p-4">
                  <div className="mb-1 flex items-center gap-1.5 text-xs text-[var(--semruk-muted)]">
                    <Users className="h-3.5 w-3.5" />
                    Farklı Sanatçı
                  </div>
                  <p className="font-display text-2xl font-bold text-[var(--semruk-text)]">
                    {summary.uniqueArtists}
                  </p>
                </div>
              </div>

              {summary.totalPlays === 0 ? (
                <div className="rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-surface)] px-6 py-10 text-center text-sm text-[var(--semruk-muted)]">
                  Bu dönem için henüz dinleme kaydı yok. Parçaları en az 15
                  saniye dinledikçe Semruk Nabız otomatik olarak grafiklerini
                  doldurur.
                </div>
              ) : (
                <>
                  {/* Top Lists */}
                  <div className="grid gap-5 md:grid-cols-2">
                    <div className="rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-surface)] p-4">
                      <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--semruk-muted)]">
                        En Çok Dinlenen Parçalar
                      </h3>
                      <div className="space-y-2.5">
                        {summary.topTracks.map((item, idx) => (
                          <div
                            key={item.key}
                            className="flex items-center gap-3"
                          >
                            <span className="w-4 text-right text-xs tabular-nums text-[var(--semruk-muted)]">
                              {idx + 1}
                            </span>
                            {item.coverUrl ? (
                              <img
                                src={item.coverUrl}
                                alt=""
                                className="h-9 w-9 shrink-0 rounded-md object-cover"
                              />
                            ) : (
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[var(--semruk-surface-2)] text-xs font-semibold text-[var(--semruk-muted)]">
                                {item.title.charAt(0)}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-[var(--semruk-text)]">
                                {item.title}
                              </p>
                              <p className="truncate text-xs text-[var(--semruk-muted)]">
                                {item.subtitle}
                              </p>
                            </div>
                            <span className="shrink-0 text-xs tabular-nums text-[var(--semruk-muted)]">
                              {item.count}x
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-surface)] p-4">
                      <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--semruk-muted)]">
                        En Çok Dinlenen Sanatçılar
                      </h3>
                      <div className="space-y-2.5">
                        {summary.topArtists.map((item, idx) => (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => {
                              togglePulseModal(false);
                              void openArtistByName(item.title);
                            }}
                            className="flex w-full items-center gap-3 rounded-lg p-1 text-left transition-colors hover:bg-[var(--semruk-surface-2)]"
                          >
                            <span className="w-4 text-right text-xs tabular-nums text-[var(--semruk-muted)]">
                              {idx + 1}
                            </span>
                            {item.coverUrl ? (
                              <img
                                src={item.coverUrl}
                                alt=""
                                className="h-9 w-9 shrink-0 rounded-full object-cover"
                              />
                            ) : (
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--semruk-surface-2)] text-xs font-semibold text-[var(--semruk-muted)]">
                                {item.title.charAt(0)}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-[var(--semruk-text)]">
                                {item.title}
                              </p>
                              <p className="text-xs text-[var(--semruk-muted)]">
                                ~{item.minutes} dk
                              </p>
                            </div>
                            <span className="shrink-0 text-xs tabular-nums text-[var(--semruk-muted)]">
                              {item.count}x
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* 24h Distribution Chart */}
                  <div className="rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-surface)] p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--semruk-muted)]">
                        24 Saatlik Dinleme Dağılımı
                      </h3>
                      {summary.peakHour !== null ? (
                        <span className="text-xs text-[var(--semruk-muted)]">
                          Zirve saati:{" "}
                          <strong className="text-[var(--semruk-text)]">
                            {summary.peakHour.toString().padStart(2, "0")}:00
                          </strong>
                        </span>
                      ) : null}
                    </div>
                    <div className="flex h-24 items-end gap-1">
                      {summary.hourlyCounts.map((count, hour) => {
                        const pct = Math.max(
                          count > 0 ? 12 : 4,
                          Math.round((count / maxHourCount) * 100),
                        );
                        const isPeak =
                          summary.peakHour === hour && count > 0;
                        return (
                          <div
                            key={hour}
                            title={`${hour.toString().padStart(2, "0")}:00 — ${count} çalma`}
                            className="group flex flex-1 flex-col items-center justify-end gap-1"
                          >
                            <div className="flex h-16 w-full items-end">
                              <div
                                style={{ height: `${pct}%` }}
                                className={`w-full rounded-sm transition-all ${
                                  isPeak
                                    ? "bg-[#1ED760]"
                                    : count > 0
                                      ? "bg-[var(--semruk-text)]/60 group-hover:bg-[var(--semruk-text)]"
                                      : "bg-[var(--semruk-surface-2)]"
                                }`}
                              />
                            </div>
                            <span className="text-[9px] tabular-nums text-[var(--semruk-muted)]">
                              {hour % 4 === 0
                                ? hour.toString().padStart(2, "0")
                                : ""}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between border-t border-[var(--semruk-border)] px-6 py-3">
              <span className="text-xs text-[var(--semruk-muted)]">
                Tüm veriler yalnızca bu cihazda saklanır.
              </span>

              {confirmClear ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="rounded-lg border border-[var(--semruk-border)] px-3 py-1 text-xs text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="button"
                    onClick={handleClear}
                    className="rounded-lg bg-red-500/90 px-3 py-1 text-xs font-medium text-white hover:bg-red-500"
                  >
                    Evet, Sıfırla
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  disabled={summary.totalPlays === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--semruk-border)] px-3 py-1 text-xs text-[var(--semruk-muted)] transition-colors hover:text-[var(--semruk-text)] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Geçmişi Sıfırla
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
