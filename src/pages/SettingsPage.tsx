import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  Layers,
  LogOut,
  Mic2,
  Monitor,
  Palette,
  Play,
  RefreshCw,
  Shield,
  Sparkles,
  Square,
  Trash2,
} from "lucide-react";
import { mountButton } from "@/lib/mergencore/mergencore-auth.js";
import {
  APP_VERSION,
  checkAppUpdate,
  downloadAndInstallUpdate,
  type AppUpdateInfo,
} from "@/services/appUpdater";
import { coverCacheIpc, type CoverCacheStats } from "@/services/coverCacheIpc";
import { lyricsIpc } from "@/services/lyricsIpc";
import { isTauriRuntime } from "@/services/soloistBridge";
import { SPOTIFY_REDIRECT_URI } from "@/services/spotifyAuth";
import { usePlayerStore } from "@/store/usePlayerStore";
import type { ThemeId } from "@/types/music";
import { cn } from "@/lib/utils";

const ToggleSwitch: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}> = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={cn(
      "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors",
      checked
        ? "border-[#F4F2EC] bg-[#F4F2EC]"
        : "border-[var(--semruk-border)] bg-[var(--semruk-bg)]",
    )}
  >
    <span
      className={cn(
        "inline-block h-4 w-4 transform rounded-full transition-transform",
        checked
          ? "translate-x-6 bg-[#08080B]"
          : "translate-x-1 bg-[var(--semruk-muted)]",
      )}
    />
  </button>
);

const THEME_OPTIONS: Array<{
  id: ThemeId;
  name: string;
  tagline: string;
  desc: string;
}> = [
  {
    id: "obsidian-glass",
    name: "Obsidian Glass",
    tagline: "Apple Music & Arc hissi",
    desc: "Derin koyu buzlu cam yüzeyler, kapak rengine göre değişen atmosfer ve ince ışık kenarlıklar.",
  },
  {
    id: "editorial-luxury",
    name: "Editorial Luxury",
    tagline: "Tidal Hi-Fi sadeliği",
    desc: "Ultra keskin siyah-krem kontrast, camsız net sınırlar, büyük kapaklar ve rafine tipografi.",
  },
];

export const SettingsPage: React.FC = () => {
  const {
    settings,
    updateSettings,
    soloistConfig,
    soloistStatus,
    wsConnected,
    soloistLoggedIn,
    soloistBusy,
    soloistMessage,
    refreshSoloistStatus,
    saveSoloistSettings,
    checkSoloistUpdate,
    startSoloistEngine,
    stopSoloistEngine,
    mergenUser,
    setMergenUser,
    logoutMergen,
    spotifyClientId,
    spotifyLoggedIn,
    spotifyUser,
    spotifyBusy,
    spotifyError,
    loginSpotifyOAuth,
    logoutSpotify,
    syncSpotifyLibrary,
    openOnboarding,
    lyricsConfig,
    loadLyricsConfig,
    saveLyricsConfig,
  } = usePlayerStore();

  const [apiKeyInput, setApiKeyInput] = useState("");
  const [deviceNameInput, setDeviceNameInput] = useState(
    soloistConfig?.device_name || "Semruk Player",
  );
  const [clientIdInput, setClientIdInput] = useState(spotifyClientId);
  const [copiedUri, setCopiedUri] = useState(false);
  const [cacheStats, setCacheStats] = useState<CoverCacheStats>({
    file_count: 0,
    total_bytes: 0,
  });

  const [spicyKeyInput, setSpicyKeyInput] = useState("");
  const [spicyStatusMsg, setSpicyStatusMsg] = useState<string | null>(null);
  const [appUpdateInfo, setAppUpdateInfo] = useState<AppUpdateInfo | null>(null);
  const [appUpdateStatus, setAppUpdateStatus] = useState<string | null>(null);
  const [appUpdateBusy, setAppUpdateBusy] = useState(false);
  const [appUpdatePct, setAppUpdatePct] = useState<number | null>(null);

  const mergenMountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    refreshSoloistStatus();
    void loadLyricsConfig();
    void coverCacheIpc.getStats().then(setCacheStats).catch(() => {});
  }, [refreshSoloistStatus, loadLyricsConfig]);

  useEffect(() => {
    if (soloistConfig?.device_name) {
      setDeviceNameInput(soloistConfig.device_name);
    }
  }, [soloistConfig?.device_name]);

  useEffect(() => {
    if (spotifyClientId && !clientIdInput) {
      setClientIdInput(spotifyClientId);
    }
  }, [spotifyClientId, clientIdInput]);

  useEffect(() => {
    if (mergenUser || !mergenMountRef.current) return;
    try {
      mountButton(mergenMountRef.current, {
        appId: "semruk_player",
        appName: "Semruk Player",
        maxDevices: 0,
        polarity: "obsidian",
        onSuccess: (user) => setMergenUser(user),
      });
    } catch {
      // ignore
    }
  }, [mergenUser, setMergenUser]);

  const inDesktop = isTauriRuntime();

  const handleSaveSoloist = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveSoloistSettings({
      apiKey: apiKeyInput.trim() || undefined,
      deviceName: deviceNameInput.trim() || "Semruk Player",
      autoUpdate: settings.soloistAutoUpdate,
    });
    setApiKeyInput("");
  };

  const handleSaveSpicy = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveLyricsConfig({
      spicyApiKey: spicyKeyInput.trim() || undefined,
      preferSpicy: settings.preferSpicyLyrics,
    });
    setSpicyKeyInput("");
    setSpicyStatusMsg("Spicy Lyrics ayarları kaydedildi.");
    setTimeout(() => setSpicyStatusMsg(null), 2500);
  };

  const handleClearSpicyKey = async () => {
    await saveLyricsConfig({
      clearKey: true,
      preferSpicy: settings.preferSpicyLyrics,
    });
    setSpicyStatusMsg("Spicy Lyrics anahtarı kaldırıldı.");
    setTimeout(() => setSpicyStatusMsg(null), 2500);
  };

  const handleCopyRedirect = async () => {
    try {
      await navigator.clipboard.writeText(SPOTIFY_REDIRECT_URI);
      setCopiedUri(true);
      setTimeout(() => setCopiedUri(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-44 pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] text-[var(--semruk-text)]">
            Ayarlar
          </h1>
          <p className="mt-0.5 text-[13px] text-[var(--semruk-muted)]">
            Temalar, Spicy Lyrics söz motoru, Soloist, hesap bağlantıları ve masaüstü tercihleri
          </p>
        </div>

        <button
          type="button"
          onClick={openOnboarding}
          className="semruk-card semruk-card-hover cursor-pointer !rounded-full px-4 py-2 text-xs font-medium text-[var(--semruk-text)]"
        >
          Kurulum Sihirbazını Aç
        </button>
      </div>

      {/* v1.5: Uygulama Güncellemeleri */}
      <section className="semruk-card space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--semruk-text)]">
            <Download className="h-4 w-4 text-[var(--semruk-muted)]" />
            <span>Uygulama Güncellemeleri</span>
          </div>
          <span className="rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--semruk-text)]">
            Semruk Player v{APP_VERSION}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[var(--semruk-muted)]">
            {appUpdateStatus ||
              "GitHub Releases üzerinden yeni sürümler otomatik kontrol edilir."}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!inDesktop || appUpdateBusy}
              onClick={async () => {
                setAppUpdateBusy(true);
                setAppUpdateStatus("GitHub Releases kontrol ediliyor...");
                const found = await checkAppUpdate();
                setAppUpdateInfo(found);
                setAppUpdateStatus(
                  found
                    ? `Yeni sürüm bulundu: v${found.version}`
                    : `Şu anda en güncel sürümü (v${APP_VERSION}) kullanıyorsun.`,
                );
                setAppUpdateBusy(false);
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface-2)] px-4 py-1.5 text-xs font-medium text-[var(--semruk-text)] transition-colors hover:border-[var(--semruk-border-hover)] disabled:opacity-50"
            >
              <RefreshCw
                className={cn("h-3.5 w-3.5", appUpdateBusy && "animate-spin")}
              />
              Güncelleme Kontrol Et
            </button>

            {appUpdateInfo && (
              <button
                type="button"
                disabled={appUpdatePct !== null}
                onClick={async () => {
                  setAppUpdatePct(0);
                  try {
                    await downloadAndInstallUpdate((pct) =>
                      setAppUpdatePct(pct),
                    );
                  } catch {
                    setAppUpdatePct(null);
                    setAppUpdateStatus(
                      "Güncelleme indirilemedi. Bağlantını kontrol et.",
                    );
                  }
                }}
                className="cursor-pointer rounded-full bg-[#F4F2EC] px-4 py-1.5 text-xs font-semibold text-[#08080B] transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {appUpdatePct !== null
                  ? `İndiriliyor %${appUpdatePct}`
                  : `v${appUpdateInfo.version} Kur & Yeniden Başlat`}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* v1.5: Temalar & Atmosfer */}
      <section className="semruk-card space-y-4 p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--semruk-text)]">
          <Palette className="h-4 w-4 text-[var(--semruk-muted)]" />
          <span>Temalar &amp; Atmosfer</span>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {THEME_OPTIONS.map((t) => {
            const active = settings.theme === t.id;
            const previewEditorial = t.id === "editorial-luxury";
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => updateSettings({ theme: t.id })}
                className={cn(
                  "cursor-pointer p-4 text-left transition-all",
                  previewEditorial ? "rounded-xl" : "rounded-2xl",
                  active
                    ? "border-2 border-[#F4F2EC] bg-white/[0.06]"
                    : "border border-[var(--semruk-border)] bg-white/[0.02] hover:border-[var(--semruk-border-hover)]",
                )}
              >
                {/* Live Mini Preview */}
                <div
                  className={cn(
                    "relative mb-3 h-20 overflow-hidden border p-2.5",
                    previewEditorial
                      ? "rounded-md border-[#F6F3EB]/25 bg-[#050506]"
                      : "rounded-xl border-white/15 bg-[#0A0A10]",
                  )}
                >
                  {!previewEditorial && (
                    <div
                      className="absolute -left-4 -top-4 h-16 w-24 rounded-full blur-xl"
                      style={{ background: "rgba(var(--album-c1), 0.55)" }}
                    />
                  )}
                  <div className="relative z-10 flex h-full items-center gap-2.5">
                    <div
                      className={cn(
                        "h-11 w-11 shrink-0 border border-white/15 bg-white/10",
                        previewEditorial ? "rounded" : "rounded-lg",
                      )}
                    />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-2.5 w-24 rounded-full bg-[#F4F2EC]/80" />
                      <div className="h-2 w-16 rounded-full bg-[#F4F2EC]/35" />
                    </div>
                    {active && (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#F4F2EC] text-[#08080B]">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[var(--semruk-text)]">
                    {t.name}
                  </span>
                  <span className="text-[11px] font-medium text-[var(--semruk-muted)]">
                    {t.tagline}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[var(--semruk-muted)]">
                  {t.desc}
                </p>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-[var(--semruk-border)] pt-4">
          <div>
            <p className="text-sm font-medium text-[var(--semruk-text)]">
              Canlı Kapak Atmosferi &amp; Hareketli Mesh Arka Plan
            </p>
            <p className="text-xs text-[var(--semruk-muted)]">
              Çalan şarkının albüm kapağından renk çıkarıp sahneye ve üst yüzeye yumuşak atmosfer uygular.
            </p>
          </div>
          <ToggleSwitch
            checked={settings.dynamicAmbientBackdrop}
            onChange={(v) => updateSettings({ dynamicAmbientBackdrop: v })}
            label="Canlı Kapak Atmosferi ve Hareketli Mesh Arka Plan"
          />
        </div>
      </section>

      {/* v1.5: Şarkı Sözleri & Spicy Lyrics */}
      <section className="semruk-card space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--semruk-text)]">
            <Mic2 className="h-4 w-4 text-[var(--semruk-muted)]" />
            <span>Şarkı Sözleri &amp; Spicy Lyrics</span>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-2.5 py-0.5 text-[11px] text-[var(--semruk-muted)]">
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                lyricsConfig?.has_spicy_key
                  ? "bg-[#1ED760]"
                  : "bg-[var(--semruk-muted)]/50",
              )}
            />
            {lyricsConfig?.has_spicy_key
              ? `Spicy Key Aktif (${lyricsConfig.spicy_key_preview})`
              : "LRCLIB Varsayılan (Anahtarsız)"}
          </span>
        </div>

        <form onSubmit={handleSaveSpicy} className="space-y-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--semruk-muted)]">
              Spicy Lyrics API Key (İsteğe Bağlı){" "}
              {lyricsConfig?.spicy_key_preview && (
                <span className="text-[var(--semruk-text)]">
                  ({lyricsConfig.spicy_key_preview})
                </span>
              )}
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                type="password"
                value={spicyKeyInput}
                onChange={(e) => setSpicyKeyInput(e.target.value)}
                placeholder={
                  lyricsConfig?.has_spicy_key
                    ? "Değiştirmek için yeni Spicy API anahtarı gir..."
                    : "Spicy Lyrics API Key (örn. sl_sk_...) yapıştır"
                }
                className="h-10 min-w-[240px] flex-1 rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3 text-xs text-[var(--semruk-text)] placeholder:text-[var(--semruk-muted)]/70 focus:border-[var(--semruk-border-hover)] focus:outline-none"
              />
              <button
                type="submit"
                className="cursor-pointer rounded-full bg-[#F4F2EC] px-4 py-2 text-xs font-semibold text-[#08080B] transition-opacity hover:opacity-90"
              >
                Kaydet
              </button>
              {lyricsConfig?.has_spicy_key && (
                <button
                  type="button"
                  onClick={() => void handleClearSpicyKey()}
                  className="cursor-pointer rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3.5 py-2 text-xs text-[var(--semruk-muted)] transition-colors hover:border-[var(--semruk-border-hover)] hover:text-[var(--semruk-text)]"
                >
                  Anahtarı Sil
                </button>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3.5 py-2.5 text-[11px] text-[var(--semruk-muted)]">
            <span className="font-semibold text-[var(--semruk-text)]">
              Kaynak Sıralaması:
            </span>{" "}
            1. Spicy Lyrics (Hece / Karaoke Senkronu) → 2. LRCLIB (Ücretsiz Satır Senkronu) → 3. lyrics.ovh (Düz Metin Yedek)
          </div>

          {spicyStatusMsg && (
            <p className="text-xs text-[#1ED760]">{spicyStatusMsg}</p>
          )}
        </form>

        <div className="flex items-center justify-between gap-4 border-t border-[var(--semruk-border)] pt-4">
          <div>
            <p className="text-sm font-medium text-[var(--semruk-text)]">
              Spicy Lyrics Öncelikli (Hece Senkronlu)
            </p>
            <p className="text-xs text-[var(--semruk-muted)]">
              Anahtar kayıtlıyken önce Spicy Lyrics sunucusundan kelime/hece zamanlamalı sözler istenir.
            </p>
          </div>
          <ToggleSwitch
            checked={settings.preferSpicyLyrics}
            onChange={(v) => {
              updateSettings({ preferSpicyLyrics: v });
              void saveLyricsConfig({ preferSpicy: v });
            }}
            label="Spicy Lyrics Öncelikli"
          />
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-[var(--semruk-border)] pt-4">
          <div>
            <p className="text-sm font-medium text-[var(--semruk-text)]">
              Şarkı Sözü Yerel Disk Önbelleği
            </p>
            <p className="text-xs text-[var(--semruk-muted)]">
              Açılan sözler çevrimdışı hız için yerel diske kaydedilir.
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              const removed = await lyricsIpc.clearCache();
              setSpicyStatusMsg(`${removed} önbellek dosyası temizlendi.`);
              setTimeout(() => setSpicyStatusMsg(null), 2500);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3.5 py-1.5 text-xs text-[var(--semruk-muted)] transition-colors hover:border-[var(--semruk-border-hover)] hover:text-[var(--semruk-text)]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Söz Önbelleğini Temizle
          </button>
        </div>
      </section>

      {/* Accounts Section (Faz 2 Live!) */}
      <section className="semruk-card space-y-3 p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--semruk-text)]">
          <Shield className="h-4 w-4 text-[var(--semruk-muted)]" />
          <span>Hesap Bağlantıları</span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {/* MergenCore Strictly B&W Swiss-Kinetic Card */}
          <div className="flex flex-col justify-between border border-white/30 bg-black p-4 text-white">
            <div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 64 64"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M7 19V7H19M45 7H57V19M57 45V57H45M19 57H7V45"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="square"
                    />
                    <path
                      d="M32 14L46 42L32 35L18 42L32 14Z"
                      stroke="currentColor"
                      strokeWidth="3"
                    />
                    <circle cx="32" cy="47" r="3.6" fill="currentColor" />
                  </svg>
                  <span className="text-sm font-bold tracking-tight">
                    MERGENCORE ID
                  </span>
                </div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-white/60">
                  {mergenUser ? "BAĞLI" : "İSTEĞE BAĞLI"}
                </span>
              </div>
              <p className="mt-2 font-mono text-xs text-white/70">
                {mergenUser
                  ? `Aktif oturum: @${mergenUser.username}`
                  : "Kısayollar ve tercihler için opsiyonel evrensel hesap bağlantısı."}
              </p>
            </div>

            {mergenUser ? (
              <button
                type="button"
                onClick={logoutMergen}
                className="mt-4 inline-flex w-full cursor-pointer items-center justify-center gap-2 border border-white bg-black px-3 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-white hover:bg-white hover:text-black"
              >
                <LogOut className="h-3.5 w-3.5" />
                MergenCore Çıkış Yap
              </button>
            ) : (
              <div ref={mergenMountRef} className="mt-4" />
            )}
          </div>

          {/* Spotify Personal Web API OAuth PKCE Card */}
          <div className="flex flex-col justify-between rounded-2xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)]/60 p-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[var(--semruk-text)]">
                  Spotify Personal Web API
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-2.5 py-0.5 text-[10px] text-[var(--semruk-muted)]">
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      spotifyLoggedIn ? "bg-[#1ED760]" : "bg-[#8E8C86]/40",
                    )}
                  />
                  {spotifyLoggedIn
                    ? spotifyUser?.displayName || "Bağlı"
                    : "Bağlı Değil"}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-2.5 py-1.5 text-[11px]">
                <span className="truncate font-mono text-[var(--semruk-muted)]">
                  {SPOTIFY_REDIRECT_URI}
                </span>
                <button
                  type="button"
                  onClick={handleCopyRedirect}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-[var(--semruk-text)] hover:opacity-80"
                >
                  {copiedUri ? (
                    <Check className="h-3 w-3" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                </button>
              </div>

              <input
                type="text"
                value={clientIdInput}
                onChange={(e) => setClientIdInput(e.target.value)}
                placeholder="Personal Web API Client ID"
                className="h-9 w-full rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3 text-xs text-[var(--semruk-text)] placeholder:text-[var(--semruk-muted)]/70 focus:border-[var(--semruk-border-hover)] focus:outline-none"
              />

              {spotifyError && (
                <p className="text-[11px] text-rose-400">{spotifyError}</p>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!inDesktop || spotifyBusy || !clientIdInput.trim()}
                onClick={() => loginSpotifyOAuth(clientIdInput)}
                className="cursor-pointer rounded-full bg-[#F4F2EC] px-3.5 py-1.5 text-xs font-semibold text-[#08080B] transition-opacity hover:opacity-90 disabled:opacity-45"
              >
                {spotifyBusy
                  ? "Bağlanıyor..."
                  : spotifyLoggedIn
                    ? "Yeniden Giriş"
                    : "Spotify ile Giriş Yap"}
              </button>

              {spotifyLoggedIn && (
                <>
                  <button
                    type="button"
                    disabled={spotifyBusy}
                    onClick={() => syncSpotifyLibrary()}
                    title="Kitaplığı Yenile"
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3 py-1.5 text-xs text-[var(--semruk-text)] hover:border-[var(--semruk-border-hover)]"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Yenile
                  </button>
                  <button
                    type="button"
                    disabled={spotifyBusy}
                    onClick={() => logoutSpotify()}
                    className="cursor-pointer rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3 py-1.5 text-xs text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
                  >
                    Çıkış
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Live Soloist Engine & Auto-Updater */}
      <section className="semruk-card space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--semruk-text)]">
            <Cpu className="h-4 w-4 text-[var(--semruk-muted)]" />
            <span>Spotify Soloist Motoru</span>
          </div>

          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3 py-1 text-[11px] text-[var(--semruk-muted)]">
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                wsConnected && soloistLoggedIn
                  ? "bg-[#1ED760]"
                  : wsConnected
                    ? "bg-amber-400"
                    : "bg-[#8E8C86]/40",
              )}
            />
            <span>
              {wsConnected && soloistLoggedIn
                ? "Bağlı & Aktif"
                : wsConnected
                  ? "Spotify Connect Bekleniyor"
                  : soloistStatus?.running
                    ? "Çalışıyor"
                    : "Durduruldu"}
            </span>
          </div>
        </div>

        {!inDesktop ? (
          <div className="rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)] p-3.5 text-xs text-[var(--semruk-muted)]">
            Tarayıcı önizleme modundasın. `soloist.exe` otomatik indirme ve ses
            motoru kontrolü için uygulamayı{" "}
            <code className="text-[var(--semruk-text)]">npm run tauri dev</code> ile aç.
          </div>
        ) : (
          <form onSubmit={handleSaveSoloist} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--semruk-muted)]">
                  Soloist API Key{" "}
                  {soloistConfig?.has_api_key && (
                    <span className="text-[var(--semruk-text)]">
                      ({soloistConfig.api_key_preview})
                    </span>
                  )}
                </label>
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder={
                    soloistConfig?.has_api_key
                      ? "Değiştirmek için yeni key gir..."
                      : "Dashboard Soloist API Key'ini yapıştır"
                  }
                  className="h-10 w-full rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3 text-xs text-[var(--semruk-text)] placeholder:text-[var(--semruk-muted)]/70 focus:border-[var(--semruk-border-hover)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--semruk-muted)]">
                  Connect Cihaz Adı
                </label>
                <input
                  type="text"
                  value={deviceNameInput}
                  onChange={(e) => setDeviceNameInput(e.target.value)}
                  placeholder="Semruk Player"
                  className="h-10 w-full rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3 text-xs text-[var(--semruk-text)] placeholder:text-[var(--semruk-muted)]/70 focus:border-[var(--semruk-border-hover)] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="submit"
                disabled={soloistBusy}
                className="cursor-pointer rounded-full bg-[#F4F2EC] px-4 py-2 text-xs font-semibold text-[#08080B] transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                Kaydet
              </button>

              <button
                type="button"
                disabled={soloistBusy}
                onClick={() => checkSoloistUpdate(false)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface-2)] px-4 py-2 text-xs font-medium text-[var(--semruk-text)] transition-colors hover:border-[var(--semruk-border-hover)] disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                {soloistStatus?.installed
                  ? "Güncelleme Kontrol Et"
                  : "Soloist İndir (~10 MB)"}
              </button>

              {soloistStatus?.running ? (
                <button
                  type="button"
                  disabled={soloistBusy}
                  onClick={() => stopSoloistEngine()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface-2)] px-4 py-2 text-xs font-medium text-[var(--semruk-text)] transition-colors hover:border-[var(--semruk-border-hover)] disabled:opacity-50"
                >
                  <Square className="h-3 w-3 fill-current" />
                  Motoru Durdur
                </button>
              ) : (
                <button
                  type="button"
                  disabled={soloistBusy}
                  onClick={() => startSoloistEngine()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border-hover)] bg-white/10 px-4 py-2 text-xs font-semibold text-[var(--semruk-text)] transition-colors hover:bg-white/15 disabled:opacity-50"
                >
                  <Play className="h-3 w-3 fill-current" />
                  Motoru Başlat
                </button>
              )}
            </div>

            {/* Telemetry Strip */}
            <div className="grid grid-cols-1 gap-2 rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)] p-3 text-[11px] text-[var(--semruk-muted)] sm:grid-cols-3">
              <div>
                <span className="block text-[10px] uppercase tracking-wider opacity-60">
                  Binary
                </span>
                <span className="font-mono text-[var(--semruk-text)]">
                  {soloistStatus?.installed
                    ? soloistStatus.version || "Kurulu"
                    : "Henüz indirilmedi"}
                </span>
              </div>
              <div>
                <span className="block text-[10px] uppercase tracking-wider opacity-60">
                  WebSocket
                </span>
                <span className="font-mono text-[var(--semruk-text)]">
                  {soloistStatus?.ws_url || "—"}
                </span>
              </div>
              <div>
                <span className="block text-[10px] uppercase tracking-wider opacity-60">
                  ETag
                </span>
                <span className="block truncate font-mono text-[var(--semruk-text)]">
                  {soloistStatus?.etag || "—"}
                </span>
              </div>
            </div>

            {wsConnected && !soloistLoggedIn && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  İlk eşleştirme için telefonundaki veya masaüstü Spotify
                  uygulamasından (tarayıcı/Web değil) Connect cihazı olarak{" "}
                  <strong>{soloistStatus?.device_name || "Semruk Player"}</strong>{" "}
                  cihazını seç.
                </span>
              </div>
            )}

            {(soloistMessage || soloistStatus?.last_error) && (
              <p className="text-xs text-[var(--semruk-muted)]">
                {soloistMessage || soloistStatus?.last_error}
              </p>
            )}
          </form>
        )}

        <div className="flex items-center justify-between gap-4 border-t border-[var(--semruk-border)] pt-4">
          <div>
            <p className="text-sm font-medium text-[var(--semruk-text)]">
              Açılışta Otomatik 90 Gün Güncelleme Kontrolü
            </p>
            <p className="text-xs text-[var(--semruk-muted)]">
              Uygulama açılırken Spotify CDN üzerinden ETag kontrolü yapıp yeni
              soloist.exe sürümünü otomatik indirir.
            </p>
          </div>
          <ToggleSwitch
            checked={settings.soloistAutoUpdate}
            onChange={(v) => {
              updateSettings({ soloistAutoUpdate: v });
              if (inDesktop) {
                saveSoloistSettings({
                  deviceName: deviceNameInput.trim() || "Semruk Player",
                  autoUpdate: v,
                });
              }
            }}
            label="Açılışta Otomatik 90 Gün Güncelleme Kontrolü"
          />
        </div>
      </section>

      {/* Discover & Preview */}
      <section className="semruk-card space-y-4 p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--semruk-text)]">
          <Sparkles className="h-4 w-4 text-[var(--semruk-muted)]" />
          <span>Şarkı Keşfet &amp; Önizleme</span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[var(--semruk-text)]">
              Keşfet Kartında Otomatik Önizleme
            </p>
            <p className="text-xs text-[var(--semruk-muted)]">
              Yeni kart öne geldiğinde şarkıyı otomatik olarak nakarat
              bölümünden oynatmaya başlar.
            </p>
          </div>
          <ToggleSwitch
            checked={settings.discoverAutoPreview}
            onChange={(v) => updateSettings({ discoverAutoPreview: v })}
            label="Keşfet Kartında Otomatik Önizleme"
          />
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-[var(--semruk-border)] pt-4">
          <div>
            <p className="text-sm font-medium text-[var(--semruk-text)]">
              Önizleme Süresi
            </p>
            <p className="text-xs text-[var(--semruk-muted)]">
              Soloist önizleme butonuna basıldığında çalınacak süre.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {[12, 18, 25].map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => updateSettings({ previewDurationSec: sec })}
                className={cn(
                  "cursor-pointer rounded-lg border px-3 py-1 text-xs tabular-nums transition-colors",
                  settings.previewDurationSec === sec
                    ? "border-[#F4F2EC] bg-[#F4F2EC] font-semibold text-[#08080B]"
                    : "border-[var(--semruk-border)] bg-[var(--semruk-bg)] text-[var(--semruk-muted)] hover:border-[var(--semruk-border-hover)] hover:text-[var(--semruk-text)]",
                )}
              >
                {sec}s
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-[var(--semruk-border)] pt-4">
          <div>
            <p className="text-sm font-medium text-[var(--semruk-text)]">
              Keşfet Kapak Disk Önbelleği
            </p>
            <p className="text-xs text-[var(--semruk-muted)]">
              {cacheStats.file_count} kapak yerel diskte (
              {(cacheStats.total_bytes / (1024 * 1024)).toFixed(2)} MB)
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              const cleared = await coverCacheIpc.clear();
              setCacheStats(cleared);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3.5 py-1.5 text-xs text-[var(--semruk-muted)] transition-colors hover:border-[var(--semruk-border-hover)] hover:text-[var(--semruk-text)]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Önbelleği Temizle
          </button>
        </div>
      </section>

      {/* Keyboard Shortcuts Reference */}
      <section className="semruk-card space-y-3 p-5">
        <p className="text-sm font-semibold text-[var(--semruk-text)]">
          Klavye Kısayolları
        </p>
        <div className="grid grid-cols-2 gap-2 text-xs text-[var(--semruk-muted)] sm:grid-cols-3">
          <div className="flex items-center justify-between rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3 py-2">
            <span>Oynat / Duraklat</span>
            <kbd className="font-mono text-[var(--semruk-text)]">Space</kbd>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3 py-2">
            <span>Sahne &amp; Sözler</span>
            <kbd className="font-mono text-[var(--semruk-text)]">L</kbd>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3 py-2">
            <span>Sonraki / Önceki</span>
            <kbd className="font-mono text-[var(--semruk-text)]">Ctrl+←/→</kbd>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3 py-2">
            <span>Sessize Al</span>
            <kbd className="font-mono text-[var(--semruk-text)]">M</kbd>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3 py-2">
            <span>Sıra Çekmecesi</span>
            <kbd className="font-mono text-[var(--semruk-text)]">Q</kbd>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3 py-2">
            <span>Sayfa Geçişi</span>
            <kbd className="font-mono text-[var(--semruk-text)]">1 – 5</kbd>
          </div>
        </div>
      </section>

      {/* Appearance & Behavior */}
      <section className="semruk-card space-y-4 p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--semruk-text)]">
          <Layers className="h-4 w-4 text-[var(--semruk-muted)]" />
          <span>Görünüm &amp; Animasyon</span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[var(--semruk-text)]">
              Varsayılan Çalma Listesi Modu
            </p>
            <p className="text-xs text-[var(--semruk-muted)]">
              Playlist veya albüm açıldığında kullanılacak başlangıç görünümü.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: "list", label: "Liste (Mod 1)" },
                { id: "cards", label: "Kartlar (Mod 2)" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  updateSettings({ defaultPlaylistViewMode: opt.id })
                }
                className={cn(
                  "cursor-pointer rounded-lg border px-3 py-1 text-xs font-medium transition-colors",
                  settings.defaultPlaylistViewMode === opt.id
                    ? "border-[#F4F2EC] bg-[#F4F2EC] text-[#08080B]"
                    : "border-[var(--semruk-border)] bg-[var(--semruk-bg)] text-[var(--semruk-muted)] hover:border-[var(--semruk-border-hover)] hover:text-[var(--semruk-text)]",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-[var(--semruk-border)] pt-4">
          <div>
            <p className="text-sm font-medium text-[var(--semruk-text)]">
              Dock Büyütme ve Hareket Efektlerini Azalt
            </p>
            <p className="text-xs text-[var(--semruk-muted)]">
              Floating navigasyon yakınlaştırmasını ve arka plan mesh hareketini kapatır.
            </p>
          </div>
          <ToggleSwitch
            checked={settings.reducedMotion}
            onChange={(v) => updateSettings({ reducedMotion: v })}
            label="Dock Büyütme ve Hareket Efektlerini Azalt"
          />
        </div>
      </section>

      {/* Desktop & System Tray */}
      <section className="semruk-card space-y-4 p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--semruk-text)]">
          <Monitor className="h-4 w-4 text-[var(--semruk-muted)]" />
          <span>Masaüstü &amp; Sistem Tepsisi</span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[var(--semruk-text)]">
              Pencereyi kapatınca Sistem Tepsisine küçült
            </p>
            <p className="text-xs text-[var(--semruk-muted)]">
              Kapat butonuna basıldığında müzik ve Soloist motoru arka planda
              çalmaya devam eder; tepsiden tekrar açabilirsin.
            </p>
          </div>
          <ToggleSwitch
            checked={settings.closeToTray}
            onChange={(v) => updateSettings({ closeToTray: v })}
            label="Pencereyi kapatınca Sistem Tepsisine küçült"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--semruk-border)] pt-4">
          <div>
            <p className="text-sm font-medium text-[var(--semruk-text)]">
              Global Donanım Medya Tuşları
            </p>
            <p className="text-xs text-[var(--semruk-muted)]">
              Klavyendeki Play/Pause, Sonraki ve Önceki medya tuşları pencere
              gizliyken bile Semruk Player&apos;ı kontrol eder.
            </p>
          </div>

          {inDesktop && (
            <button
              type="button"
              onClick={async () => {
                const { invoke } = await import("@tauri-apps/api/core");
                await invoke("quit_app");
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-4 py-1.5 text-xs font-medium text-[var(--semruk-muted)] transition-colors hover:border-[var(--semruk-border-hover)] hover:text-[var(--semruk-text)]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Uygulamadan Tamamen Çık
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
