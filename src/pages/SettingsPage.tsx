import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  LogOut,
  Mic2,
  Monitor,
  Palette,
  Play,
  RefreshCw,
  Shield,
  Square,
  Trash2,
} from "lucide-react";
import { SemrukLogo } from "@/components/ui/SemrukLogo";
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

type SettingsTab = "appearance" | "accounts" | "audio" | "lyrics" | "system";

const TABS: Array<{ id: SettingsTab; label: string; icon: React.ElementType }> = [
  { id: "appearance", label: "Görünüm", icon: Palette },
  { id: "accounts", label: "Hesaplar", icon: Shield },
  { id: "audio", label: "Ses Motoru", icon: Cpu },
  { id: "lyrics", label: "Sözler & Keşfet", icon: Mic2 },
  { id: "system", label: "Sistem", icon: Monitor },
];

const THEME_OPTIONS: Array<{ id: ThemeId; name: string; sub: string }> = [
  { id: "obsidian-glass", name: "Obsidian Glass", sub: "Koyu buzlu cam" },
  { id: "editorial-luxury", name: "Editorial Luxury", sub: "Net siyah-krem" },
];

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

const SettingRow: React.FC<{
  title: string;
  hint?: string;
  children: React.ReactNode;
}> = ({ title, hint, children }) => (
  <div className="flex flex-wrap items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0">
    <div className="min-w-0 flex-1">
      <p className="text-sm font-medium text-[var(--semruk-text)]">{title}</p>
      {hint && <p className="mt-0.5 text-xs text-[var(--semruk-muted)]">{hint}</p>}
    </div>
    <div className="shrink-0">{children}</div>
  </div>
);

const SegmentedButtons = <T extends string | number>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: ReadonlyArray<{ id: T; label: string }>;
  onChange: (id: T) => void;
}) => (
  <div className="inline-flex flex-wrap rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)] p-0.5">
    {options.map((opt) => (
      <button
        key={String(opt.id)}
        type="button"
        onClick={() => onChange(opt.id)}
        className={cn(
          "cursor-pointer rounded-lg px-3 py-1 text-xs font-medium transition-colors",
          value === opt.id
            ? "bg-[#F4F2EC] text-[#08080B]"
            : "text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]",
        )}
      >
        {opt.label}
      </button>
    ))}
  </div>
);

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
    floatingLyricsOpen,
    toggleFloatingLyrics,
    discordStatus,
    loadDiscordStatus,
    saveDiscordConfig,
  } = usePlayerStore();

  const [activeTab, setActiveTab] = useState<SettingsTab>("appearance");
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
  const [discordClientIdInput, setDiscordClientIdInput] = useState(
    discordStatus?.client_id || "",
  );
  const [discordMsg, setDiscordMsg] = useState<string | null>(null);
  const [appUpdateInfo, setAppUpdateInfo] = useState<AppUpdateInfo | null>(null);
  const [appUpdateStatus, setAppUpdateStatus] = useState<string | null>(null);
  const [appUpdateBusy, setAppUpdateBusy] = useState(false);
  const [appUpdatePct, setAppUpdatePct] = useState<number | null>(null);

  const mergenMountRef = useRef<HTMLDivElement>(null);
  const inDesktop = isTauriRuntime();
  const scratchVol = settings.scratchVolume ?? 75;

  useEffect(() => {
    refreshSoloistStatus();
    void loadLyricsConfig();
    void loadDiscordStatus();
    void coverCacheIpc.getStats().then(setCacheStats).catch(() => {});
  }, [refreshSoloistStatus, loadLyricsConfig, loadDiscordStatus]);

  useEffect(() => {
    if (discordStatus?.client_id && !discordClientIdInput) {
      setDiscordClientIdInput(discordStatus.client_id);
    }
  }, [discordStatus?.client_id, discordClientIdInput]);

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
    if (activeTab !== "accounts" || mergenUser || !mergenMountRef.current) return;
    const host = mergenMountRef.current;
    host.innerHTML = "";
    try {
      mountButton(host, {
        appId: "semruk_player",
        appName: "Semruk Player",
        maxDevices: 0,
        polarity: "obsidian",
        onSuccess: (user) => setMergenUser(user),
      });
    } catch {
      // ignore
    }
  }, [activeTab, mergenUser, setMergenUser]);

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
    setSpicyStatusMsg("Kaydedildi.");
    setTimeout(() => setSpicyStatusMsg(null), 2200);
  };

  const handleClearSpicyKey = async () => {
    await saveLyricsConfig({
      clearKey: true,
      preferSpicy: settings.preferSpicyLyrics,
    });
    setSpicyStatusMsg("Anahtar kaldırıldı.");
    setTimeout(() => setSpicyStatusMsg(null), 2200);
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
    <div className="mx-auto max-w-5xl space-y-6 pb-44 pt-6">
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <SemrukLogo className="h-8 w-8 shrink-0" />
          <div>
            <h1 className="text-[26px] font-bold leading-tight tracking-[-0.03em] text-[var(--semruk-text)]">
              Ayarlar
            </h1>
            <p className="text-xs text-[var(--semruk-muted)]">
              Semruk Player v{APP_VERSION}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openOnboarding}
          className="semruk-card semruk-card-hover cursor-pointer !rounded-full px-4 py-2 text-xs font-medium text-[var(--semruk-text)]"
        >
          Kurulum Sihirbazı
        </button>
      </div>

      {/* Responsive Sidebar + Panel Layout */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
        {/* Navigation Rail */}
        <nav className="flex flex-row gap-1.5 overflow-x-auto pb-1 md:col-span-3 md:flex-col md:overflow-visible md:pb-0">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "inline-flex shrink-0 cursor-pointer items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-medium transition-colors",
                  active
                    ? "bg-[#F4F2EC] font-semibold text-[#08080B]"
                    : "border border-transparent text-[var(--semruk-muted)] hover:bg-[var(--semruk-surface)] hover:text-[var(--semruk-text)]",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Main Content Column */}
        <div className="md:col-span-9">
          <AnimatePresence mode="wait">
            {activeTab === "appearance" && (
              <motion.div
                key="tab-appearance"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.14 }}
                className="space-y-4"
              >
                <div className="semruk-card p-5">
                  <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--semruk-muted)]">
                    Tema
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {THEME_OPTIONS.map((t) => {
                      const active = settings.theme === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => updateSettings({ theme: t.id })}
                          className={cn(
                            "flex cursor-pointer items-center justify-between rounded-xl border p-3.5 text-left transition-all",
                            active
                              ? "border-[#F4F2EC] bg-white/[0.06]"
                              : "border-[var(--semruk-border)] bg-[var(--semruk-bg)]/50 hover:border-[var(--semruk-border-hover)]",
                          )}
                        >
                          <div>
                            <p className="text-sm font-semibold text-[var(--semruk-text)]">
                              {t.name}
                            </p>
                            <p className="text-xs text-[var(--semruk-muted)]">
                              {t.sub}
                            </p>
                          </div>
                          {active && (
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#F4F2EC] text-[#08080B]">
                              <Check className="h-3 w-3" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="semruk-card divide-y divide-[var(--semruk-border)] p-5">
                  <SettingRow
                    title="Pencere Materyali"
                    hint="Windows 11 masaüstü saydamlığı"
                  >
                    <SegmentedButtons
                      value={settings.windowMaterial}
                      onChange={(windowMaterial) =>
                        updateSettings({ windowMaterial })
                      }
                      options={[
                        { id: "solid", label: "Mat" },
                        { id: "mica", label: "Mica" },
                        { id: "acrylic", label: "Acrylic" },
                      ]}
                    />
                  </SettingRow>

                  <SettingRow
                    title="Sanatçı Sayfası Hero"
                    hint="Sanatçı profil açılış düzeni"
                  >
                    <SegmentedButtons
                      value={settings.artistHeroStyle ?? "cinematic"}
                      onChange={(artistHeroStyle) =>
                        updateSettings({ artistHeroStyle })
                      }
                      options={[
                        { id: "cinematic", label: "Sinematik" },
                        { id: "editorial", label: "Editoryal" },
                      ]}
                    />
                  </SettingRow>

                  <SettingRow
                    title="Plak Görünümü"
                    hint="Pikap modu vinil baskı stili"
                  >
                    <SegmentedButtons
                      value={settings.vinylStyle}
                      onChange={(vinylStyle) => updateSettings({ vinylStyle })}
                      options={[
                        { id: "album-tinted", label: "Özel Baskı" },
                        { id: "classic-black", label: "Siyah LP" },
                      ]}
                    />
                  </SettingRow>

                  <SettingRow
                    title="Varsayılan Liste Modu"
                    hint="Playlist açılış görünümü"
                  >
                    <SegmentedButtons
                      value={settings.defaultPlaylistViewMode}
                      onChange={(defaultPlaylistViewMode) =>
                        updateSettings({ defaultPlaylistViewMode })
                      }
                      options={[
                        { id: "list", label: "Liste" },
                        { id: "cards", label: "Kartlar" },
                      ]}
                    />
                  </SettingRow>

                  <SettingRow
                    title="Canlı Kapak Atmosferi"
                    hint="Albüm renginden arka plan ışığı"
                  >
                    <ToggleSwitch
                      checked={settings.dynamicAmbientBackdrop}
                      onChange={(v) =>
                        updateSettings({ dynamicAmbientBackdrop: v })
                      }
                      label="Canlı Kapak Atmosferi"
                    />
                  </SettingRow>

                  <SettingRow
                    title="Sıvı Cam İlerleme Çubuğu"
                    hint="Üzerine gelince satır önizlemesi"
                  >
                    <ToggleSwitch
                      checked={settings.liquidSeekBar}
                      onChange={(v) => updateSettings({ liquidSeekBar: v })}
                      label="Sıvı Cam İlerleme Çubuğu"
                    />
                  </SettingRow>

                  <SettingRow
                    title="Hareket Efektlerini Azalt"
                    hint="Dock büyütme ve geçişleri sadeleştirir"
                  >
                    <ToggleSwitch
                      checked={settings.reducedMotion}
                      onChange={(v) => updateSettings({ reducedMotion: v })}
                      label="Hareket Efektlerini Azalt"
                    />
                  </SettingRow>
                </div>
              </motion.div>
            )}

            {activeTab === "accounts" && (
              <motion.div
                key="tab-accounts"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.14 }}
                className="grid grid-cols-1 gap-4 lg:grid-cols-2"
              >
                {/* Spotify Personal Web API */}
                <div className="semruk-card flex flex-col justify-between gap-4 p-5">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[var(--semruk-text)]">
                        Spotify Personal API
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-2.5 py-0.5 text-[10px] text-[var(--semruk-muted)]">
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full",
                            spotifyLoggedIn
                              ? "bg-[#1ED760]"
                              : "bg-[#8E8C86]/40",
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
                        title="Redirect URI kopyala"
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
                      placeholder="Spotify Client ID"
                      className="h-10 w-full rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3 text-xs text-[var(--semruk-text)] placeholder:text-[var(--semruk-muted)]/70 focus:border-[var(--semruk-border-hover)] focus:outline-none"
                    />

                    {spotifyError && (
                      <p className="text-xs text-rose-400">{spotifyError}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={
                        !inDesktop || spotifyBusy || !clientIdInput.trim()
                      }
                      onClick={() => loginSpotifyOAuth(clientIdInput)}
                      className="cursor-pointer rounded-full bg-[#F4F2EC] px-4 py-2 text-xs font-semibold text-[#08080B] transition-opacity hover:opacity-90 disabled:opacity-45"
                    >
                      {spotifyBusy
                        ? "Bağlanıyor..."
                        : spotifyLoggedIn
                          ? "Yeniden Bağla"
                          : "Giriş Yap"}
                    </button>

                    {spotifyLoggedIn && (
                      <>
                        <button
                          type="button"
                          disabled={spotifyBusy}
                          onClick={() => syncSpotifyLibrary()}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3.5 py-2 text-xs text-[var(--semruk-text)] hover:border-[var(--semruk-border-hover)]"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Yenile
                        </button>
                        <button
                          type="button"
                          disabled={spotifyBusy}
                          onClick={() => logoutSpotify()}
                          className="cursor-pointer rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3.5 py-2 text-xs text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
                        >
                          Çıkış
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* MergenCore ID (Black & White Swiss-Kinetic) */}
                <div className="flex flex-col justify-between rounded-2xl border border-white/20 bg-black p-5 text-white">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <svg
                          viewBox="0 0 64 64"
                          className="h-5 w-5"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path
                            d="M14 48V18L32 34L50 18V48"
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
                        {mergenUser ? "BAĞLI" : "OPSİYONEL"}
                      </span>
                    </div>
                    <p className="mt-2 font-mono text-xs text-white/70">
                      {mergenUser
                        ? `@${mergenUser.username}`
                        : "Kısayollar ve tercihler için isteğe bağlı hesap."}
                    </p>
                  </div>

                  {mergenUser ? (
                    <button
                      type="button"
                      onClick={logoutMergen}
                      className="mt-4 inline-flex w-full cursor-pointer items-center justify-center gap-2 border border-white bg-black px-3 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-white hover:bg-white hover:text-black"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Çıkış Yap
                    </button>
                  ) : (
                    <div ref={mergenMountRef} className="mt-4" />
                  )}
                </div>
              </motion.div>
            )}

            {activeTab === "audio" && (
              <motion.div
                key="tab-audio"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.14 }}
                className="space-y-4"
              >
                <div className="semruk-card space-y-4 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--semruk-text)]">
                      Spotify Soloist Motoru
                    </span>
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
                          ? "Soloist Active"
                          : wsConnected
                            ? "Connect Bekleniyor"
                            : soloistStatus?.running
                              ? "Çalışıyor"
                              : "Durduruldu"}
                      </span>
                    </div>
                  </div>

                  {!inDesktop ? (
                    <p className="text-xs text-[var(--semruk-muted)]">
                      Soloist motoru yalnızca masaüstü uygulamasında çalışır.
                    </p>
                  ) : (
                    <form onSubmit={handleSaveSoloist} className="space-y-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs text-[var(--semruk-muted)]">
                            Soloist API Key{" "}
                            {soloistConfig?.has_api_key &&
                              `(${soloistConfig.api_key_preview})`}
                          </label>
                          <input
                            type="password"
                            value={apiKeyInput}
                            onChange={(e) => setApiKeyInput(e.target.value)}
                            placeholder="Soloist API Key"
                            className="h-10 w-full rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3 text-xs text-[var(--semruk-text)] placeholder:text-[var(--semruk-muted)]/70 focus:border-[var(--semruk-border-hover)] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs text-[var(--semruk-muted)]">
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

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          disabled={soloistBusy}
                          className="cursor-pointer rounded-full bg-[#F4F2EC] px-4 py-2 text-xs font-semibold text-[#08080B] hover:opacity-90 disabled:opacity-50"
                        >
                          Kaydet
                        </button>
                        <button
                          type="button"
                          disabled={soloistBusy}
                          onClick={() => checkSoloistUpdate(false)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface-2)] px-4 py-2 text-xs font-medium text-[var(--semruk-text)] hover:border-[var(--semruk-border-hover)] disabled:opacity-50"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {soloistStatus?.installed ? "Güncelle" : "Soloist İndir"}
                        </button>
                        {soloistStatus?.running ? (
                          <button
                            type="button"
                            disabled={soloistBusy}
                            onClick={() => stopSoloistEngine()}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface-2)] px-4 py-2 text-xs font-medium text-[var(--semruk-text)] hover:border-[var(--semruk-border-hover)]"
                          >
                            <Square className="h-3 w-3 fill-current" />
                            Durdur
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={soloistBusy}
                            onClick={() => startSoloistEngine()}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border-hover)] bg-white/10 px-4 py-2 text-xs font-semibold text-[var(--semruk-text)] hover:bg-white/15"
                          >
                            <Play className="h-3 w-3 fill-current" />
                            Başlat
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-2 rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)] p-3 text-[11px] sm:grid-cols-3">
                        <div>
                          <span className="block text-[10px] uppercase text-[var(--semruk-muted)]">
                            Binary
                          </span>
                          <span className="font-mono text-[var(--semruk-text)]">
                            {soloistStatus?.installed
                              ? soloistStatus.version || "Kurulu"
                              : "Yok"}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] uppercase text-[var(--semruk-muted)]">
                            WebSocket
                          </span>
                          <span className="font-mono text-[var(--semruk-text)]">
                            {soloistStatus?.ws_url || "—"}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] uppercase text-[var(--semruk-muted)]">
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
                            Spotify uygulamandan{" "}
                            <strong>
                              {soloistStatus?.device_name || "Semruk Player"}
                            </strong>{" "}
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
                </div>

                <div className="semruk-card divide-y divide-[var(--semruk-border)] p-5">
                  <SettingRow
                    title="Otomatik 90 Gün Güncelleme"
                    hint="Açılışta yeni soloist.exe sürümünü denetler"
                  >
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
                      label="Otomatik 90 Gün Güncelleme"
                    />
                  </SettingRow>

                  <SettingRow
                    title="DJ Scratch Sesi"
                    hint="Plağı çevirirken çıkan sentezleyici seviyesi"
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={scratchVol}
                        onChange={(e) =>
                          updateSettings({ scratchVolume: Number(e.target.value) })
                        }
                        aria-label="DJ Scratch ses seviyesi"
                        className="h-1 w-24 cursor-pointer accent-[#F4F2EC]"
                      />
                      <span className="w-8 text-right text-xs tabular-nums text-[var(--semruk-muted)]">
                        {scratchVol}%
                      </span>
                    </div>
                  </SettingRow>
                </div>
              </motion.div>
            )}

            {activeTab === "lyrics" && (
              <motion.div
                key="tab-lyrics"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.14 }}
                className="space-y-4"
              >
                <div className="semruk-card space-y-4 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--semruk-text)]">
                      Spicy Lyrics &amp; Söz Motoru
                    </span>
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
                        ? `Aktif (${lyricsConfig.spicy_key_preview})`
                        : "LRCLIB Varsayılan"}
                    </span>
                  </div>

                  <form onSubmit={handleSaveSpicy} className="flex flex-wrap gap-2">
                    <input
                      type="password"
                      value={spicyKeyInput}
                      onChange={(e) => setSpicyKeyInput(e.target.value)}
                      placeholder="Spicy Lyrics API Key (İsteğe Bağlı)"
                      className="h-10 min-w-[220px] flex-1 rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3 text-xs text-[var(--semruk-text)] placeholder:text-[var(--semruk-muted)]/70 focus:border-[var(--semruk-border-hover)] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="cursor-pointer rounded-full bg-[#F4F2EC] px-4 py-2 text-xs font-semibold text-[#08080B] hover:opacity-90"
                    >
                      Kaydet
                    </button>
                    {lyricsConfig?.has_spicy_key && (
                      <button
                        type="button"
                        onClick={() => void handleClearSpicyKey()}
                        className="cursor-pointer rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3.5 py-2 text-xs text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
                      >
                        Sil
                      </button>
                    )}
                  </form>

                  {spicyStatusMsg && (
                    <p className="text-xs text-[#1ED760]">{spicyStatusMsg}</p>
                  )}

                  <div className="divide-y divide-[var(--semruk-border)] border-t border-[var(--semruk-border)] pt-2">
                    <SettingRow title="Spicy Lyrics Öncelikli">
                      <ToggleSwitch
                        checked={settings.preferSpicyLyrics}
                        onChange={(v) => {
                          updateSettings({ preferSpicyLyrics: v });
                          void saveLyricsConfig({ preferSpicy: v });
                        }}
                        label="Spicy Lyrics Öncelikli"
                      />
                    </SettingRow>

                    <SettingRow title="Yüzen Mini Söz Penceresi">
                      <button
                        type="button"
                        disabled={!inDesktop}
                        onClick={() => void toggleFloatingLyrics()}
                        className="cursor-pointer rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface-2)] px-3.5 py-1.5 text-xs font-medium text-[var(--semruk-text)] hover:border-[var(--semruk-border-hover)] disabled:opacity-50"
                      >
                        {floatingLyricsOpen ? "Kapat" : "Aç"}
                      </button>
                    </SettingRow>

                    <SettingRow title="Söz Önbelleği">
                      <button
                        type="button"
                        onClick={async () => {
                          const removed = await lyricsIpc.clearCache();
                          setSpicyStatusMsg(`${removed} dosya temizlendi.`);
                          setTimeout(() => setSpicyStatusMsg(null), 2200);
                        }}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3.5 py-1.5 text-xs text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Temizle
                      </button>
                    </SettingRow>
                  </div>
                </div>

                <div className="semruk-card divide-y divide-[var(--semruk-border)] p-5">
                  <SettingRow
                    title="Keşfet Otomatik Önizleme"
                    hint="Keşfi başlattıktan sonra kart değiştikçe önizler"
                  >
                    <ToggleSwitch
                      checked={settings.discoverAutoPreview}
                      onChange={(v) =>
                        updateSettings({ discoverAutoPreview: v })
                      }
                      label="Keşfet Otomatik Önizleme"
                    />
                  </SettingRow>

                  <SettingRow title="Önizleme Süresi">
                    <SegmentedButtons
                      value={settings.previewDurationSec}
                      onChange={(sec) =>
                        updateSettings({ previewDurationSec: sec })
                      }
                      options={[
                        { id: 12, label: "12s" },
                        { id: 18, label: "18s" },
                        { id: 25, label: "25s" },
                      ]}
                    />
                  </SettingRow>

                  <SettingRow
                    title="Keşfet Kapak Önbelleği"
                    hint={`${cacheStats.file_count} kapak • ${(cacheStats.total_bytes / (1024 * 1024)).toFixed(2)} MB`}
                  >
                    <button
                      type="button"
                      onClick={async () => {
                        const cleared = await coverCacheIpc.clear();
                        setCacheStats(cleared);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3.5 py-1.5 text-xs text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Temizle
                    </button>
                  </SettingRow>
                </div>
              </motion.div>
            )}

            {activeTab === "system" && (
              <motion.div
                key="tab-system"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.14 }}
                className="space-y-4"
              >
                <div className="semruk-card space-y-4 p-5">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-[var(--semruk-text)]">
                        Discord Rich Presence
                      </p>
                      <p className="text-xs text-[var(--semruk-muted)]">
                        Profilinde dinlediğin şarkıyı gösterir
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={Boolean(discordStatus?.enabled)}
                      onChange={(v) =>
                        void saveDiscordConfig(v, discordClientIdInput.trim())
                      }
                      label="Discord Rich Presence"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-[var(--semruk-border)] pt-3">
                    <input
                      type="text"
                      value={discordClientIdInput}
                      onChange={(e) => setDiscordClientIdInput(e.target.value)}
                      placeholder="Discord Application ID"
                      className="h-9 min-w-[200px] flex-1 rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3 font-mono text-xs text-[var(--semruk-text)] placeholder:text-[var(--semruk-muted)]/70 focus:border-[var(--semruk-border-hover)] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={!inDesktop}
                      onClick={async () => {
                        await saveDiscordConfig(
                          discordStatus?.enabled ?? true,
                          discordClientIdInput.trim(),
                        );
                        setDiscordMsg("Kaydedildi.");
                        setTimeout(() => setDiscordMsg(null), 2200);
                      }}
                      className="cursor-pointer rounded-full bg-[#F4F2EC] px-4 py-1.5 text-xs font-semibold text-[#08080B] disabled:opacity-45"
                    >
                      Kaydet
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const url = "https://discord.com/developers/applications";
                        if (inDesktop) {
                          const { openUrl } = await import("@tauri-apps/plugin-opener");
                          await openUrl(url);
                        } else {
                          window.open(url, "_blank", "noopener,noreferrer");
                        }
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--semruk-border)] px-3 py-1.5 text-xs text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
                    >
                      Portal
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  </div>
                  {discordMsg && (
                    <p className="text-xs text-[#1ED760]">{discordMsg}</p>
                  )}
                </div>

                <div className="semruk-card divide-y divide-[var(--semruk-border)] p-5">
                  <SettingRow
                    title="Sistem Tepsisine Küçült"
                    hint="Kapatınca arka planda çalmaya devam eder"
                  >
                    <ToggleSwitch
                      checked={settings.closeToTray}
                      onChange={(v) => updateSettings({ closeToTray: v })}
                      label="Sistem Tepsisine Küçült"
                    />
                  </SettingRow>

                  <SettingRow
                    title="Uygulama Güncellemeleri"
                    hint={appUpdateStatus || "GitHub Releases üzerinden kontrol et"}
                  >
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={!inDesktop || appUpdateBusy}
                        onClick={async () => {
                          setAppUpdateBusy(true);
                          setAppUpdateStatus("Kontrol ediliyor...");
                          const found = await checkAppUpdate();
                          setAppUpdateInfo(found);
                          setAppUpdateStatus(
                            found
                              ? `Yeni sürüm: v${found.version}`
                              : `Güncelsin (v${APP_VERSION})`,
                          );
                          setAppUpdateBusy(false);
                        }}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-surface-2)] px-3.5 py-1.5 text-xs font-medium text-[var(--semruk-text)] hover:border-[var(--semruk-border-hover)] disabled:opacity-50"
                      >
                        <RefreshCw
                          className={cn(
                            "h-3.5 w-3.5",
                            appUpdateBusy && "animate-spin",
                          )}
                        />
                        Denetle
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
                              setAppUpdateStatus("Güncelleme kurulumu başarısız.");
                              setAppUpdatePct(null);
                            }
                          }}
                          className="cursor-pointer rounded-full bg-[#F4F2EC] px-3.5 py-1.5 text-xs font-bold text-[#08080B] disabled:opacity-60"
                        >
                          {appUpdatePct !== null ? `%${appUpdatePct}` : "Kur"}
                        </button>
                      )}
                    </div>
                  </SettingRow>
                </div>

                {/* Keyboard Shortcuts */}
                <div className="semruk-card p-5">
                  <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--semruk-muted)]">
                    Klavye Kısayolları
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-xs text-[var(--semruk-muted)] sm:grid-cols-3">
                    {[
                      ["Oynat / Duraklat", "Space"],
                      ["Hızlı Arama", "Ctrl+K"],
                      ["Sahne & Sözler", "L"],
                      ["Sonraki / Önceki", "Ctrl+←/→"],
                      ["Sessize Al", "M"],
                      ["Sıra Çekmecesi", "Q"],
                    ].map(([label, keyLabel]) => (
                      <div
                        key={keyLabel}
                        className="flex items-center justify-between rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-3 py-2"
                      >
                        <span>{label}</span>
                        <kbd className="font-mono text-[var(--semruk-text)]">
                          {keyLabel}
                        </kbd>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};
