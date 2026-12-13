import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  Copy,
  Cpu,
  ExternalLink,
  Mic2,
  Palette,
  Play,
  RefreshCw,
  Shield,
  Sparkles,
} from "lucide-react";
import { mountButton } from "@/lib/mergencore/mergencore-auth.js";
import { SemrukLogo } from "@/components/ui/SemrukLogo";
import { isTauriRuntime } from "@/services/soloistBridge";
import { SPOTIFY_REDIRECT_URI } from "@/services/spotifyAuth";
import { usePlayerStore } from "@/store/usePlayerStore";
import type { ThemeId } from "@/types/music";
import { cn } from "@/lib/utils";

type WizardStep = 0 | 1 | 2 | 3;

const STEP_META: Array<{ id: WizardStep; label: string; title: string }> = [
  { id: 0, label: "Karşılama", title: "Semruk Player v1.5'e Hoş Geldin" },
  { id: 1, label: "Bağlantılar", title: "Spotify API & Soloist Anahtarları" },
  { id: 2, label: "Eşleştirme", title: "Canlı Connect & Şarkı Sözleri" },
  { id: 3, label: "Kimlik", title: "MergenCore Hesabı (İsteğe Bağlı)" },
];

const FEATURE_HIGHLIGHTS = [
  {
    icon: Cpu,
    title: "Soloist Native Motor",
    desc: "Tarayıcı yükü olmadan doğrudan masaüstünde akıcı Spotify Connect ses çıkışı.",
  },
  {
    icon: Mic2,
    title: "Canlı Sözler & Sahne",
    desc: "LRCLIB ile anahtarsız senkron sözler + isteğe bağlı Spicy Lyrics hece modu.",
  },
  {
    icon: Compass,
    title: "10-Kapak Hızlı Keşif",
    desc: "Anlık önbellekli kart destesi ve nakarat önizlemeleriyle yeni şarkılar keşfet.",
  },
  {
    icon: RefreshCw,
    title: "Otomatik Güncellemeler",
    desc: "Yeni sürümler GitHub Releases üzerinden doğrulanır ve tek tıkla kurulur.",
  },
];

async function openExternalUrl(url: string): Promise<void> {
  if (isTauriRuntime()) {
    try {
      const { openUrl } = await import("@tauri-apps/plugin-opener");
      await openUrl(url);
      return;
    } catch {
      // Fall back to window.open if opener fails
    }
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

export const OnboardingFlow: React.FC = () => {
  const {
    showOnboarding,
    settings,
    updateSettings,
    mergenUser,
    setMergenUser,
    logoutMergen,
    spotifyClientId,
    spotifyLoggedIn,
    spotifyUser,
    spotifyBusy,
    spotifyError,
    loginSpotifyOAuth,
    soloistConfig,
    soloistStatus,
    wsConnected,
    soloistLoggedIn,
    soloistBusy,
    soloistMessage,
    saveSoloistSettings,
    startSoloistEngine,
    completeOnboarding,
  } = usePlayerStore();

  const [step, setStep] = useState<WizardStep>(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [clientIdInput, setClientIdInput] = useState(spotifyClientId);
  const [soloistKeyInput, setSoloistKeyInput] = useState("");
  const [deviceNameInput, setDeviceNameInput] = useState(
    soloistConfig?.device_name || "Semruk Player",
  );
  const [copiedRedirect, setCopiedRedirect] = useState(false);

  const mergenMountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (spotifyClientId && !clientIdInput) {
      setClientIdInput(spotifyClientId);
    }
  }, [spotifyClientId, clientIdInput]);

  useEffect(() => {
    if (soloistConfig?.device_name) {
      setDeviceNameInput(soloistConfig.device_name);
    }
  }, [soloistConfig?.device_name]);

  // Mount official MergenCore B&W Swiss-Kinetic button on Step 3
  useEffect(() => {
    if (!showOnboarding || step !== 3 || mergenUser || !mergenMountRef.current) {
      return;
    }
    try {
      mountButton(mergenMountRef.current, {
        appId: "semruk_player",
        appName: "Semruk Player",
        maxDevices: 0,
        polarity: "obsidian",
        onSuccess: (user) => setMergenUser(user),
      });
    } catch {
      // ignore mount race
    }
  }, [showOnboarding, step, mergenUser, setMergenUser]);

  if (!showOnboarding) return null;

  const inDesktop = isTauriRuntime();
  const isEditorial = settings.theme === "editorial-luxury";

  const goToStep = (next: WizardStep) => {
    setDirection(next >= step ? 1 : -1);
    setStep(next);
  };

  const handleCopyRedirect = async () => {
    try {
      await navigator.clipboard.writeText(SPOTIFY_REDIRECT_URI);
      setCopiedRedirect(true);
      setTimeout(() => setCopiedRedirect(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleSaveSoloistStep = async () => {
    await saveSoloistSettings({
      apiKey: soloistKeyInput.trim() || undefined,
      deviceName: deviceNameInput.trim() || "Semruk Player",
      autoUpdate: true,
    });
    setSoloistKeyInput("");
  };

  const handleEnterStep2 = async () => {
    goToStep(2);
    if (inDesktop && soloistConfig?.has_api_key && !soloistStatus?.running) {
      await startSoloistEngine();
    }
  };

  return (
    <div className="fixed inset-x-0 bottom-0 top-10 z-[60] flex items-center justify-center overflow-y-auto bg-[var(--semruk-bg)]/92 px-5 py-6 backdrop-blur-xl">
      {/* Subtle Ambient Aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div
          className="absolute left-1/4 top-1/4 h-[380px] w-[380px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[120px]"
          style={{ background: "rgba(var(--album-c1), 0.25)" }}
        />
        <div
          className="absolute bottom-1/4 right-1/4 h-[340px] w-[340px] rounded-full blur-[120px]"
          style={{ background: "rgba(var(--album-c2), 0.2)" }}
        />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 280, damping: 28 }}
        className="semruk-card relative z-10 w-full max-w-2xl overflow-hidden p-6 sm:p-7"
      >
        {/* Top Progress Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--semruk-border)] pb-4">
          <div className="flex items-center gap-3.5">
            <SemrukLogo className="h-10 w-10 shrink-0" />
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex h-5 items-center rounded-full border border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--semruk-muted)]">
                  Adım {step + 1} / 4 • {STEP_META[step].label}
                </span>
                <span className="text-[11px] font-medium text-[var(--semruk-muted)]">
                  Semruk Player v1.5
                </span>
              </div>
              <h2 className="mt-1.5 text-xl font-bold tracking-[-0.025em] text-[var(--semruk-text)] sm:text-[22px]">
                {STEP_META[step].title}
              </h2>
            </div>
          </div>

          {/* Interactive Stepper Pills */}
          <div className="flex items-center gap-1.5">
            {STEP_META.map((s) => {
              const active = step === s.id;
              const passed = step > s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => goToStep(s.id)}
                  title={s.label}
                  className={cn(
                    "h-2 cursor-pointer rounded-full transition-all duration-300",
                    active
                      ? "w-8 bg-[#F4F2EC]"
                      : passed
                        ? "w-4 bg-[#1ED760]"
                        : "w-4 bg-white/15 hover:bg-white/25",
                  )}
                />
              );
            })}
          </div>
        </div>

        {/* Animated Step Body */}
        <AnimatePresence mode="wait" custom={direction}>
          <motion.div
            key={step}
            custom={direction}
            initial={{ opacity: 0, x: direction * 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction * -24 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="mt-5"
          >
            {/* STEP 0: Welcome + Feature Showcase + Theme Choice */}
            {step === 0 && (
              <div className="space-y-5">
                <p className="text-sm leading-relaxed text-[var(--semruk-muted)]">
                  Tarayıcı wrapper&apos;ı değil: kendi API anahtarınla çalışan,
                  canlı şarkı sözü sahnesine ve disk önbellekli keşif destesine
                  sahip kişisel masaüstü Spotify istemcin.
                </p>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {FEATURE_HIGHLIGHTS.map((item, idx) => {
                    const Icon = item.icon;
                    return (
                      <motion.div
                        key={item.title}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: idx * 0.05 }}
                        className="rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)]/70 p-3.5"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--semruk-border)] bg-white/[0.04] text-[var(--semruk-text)]">
                            <Icon className="h-3.5 w-3.5" />
                          </span>
                          <p className="text-[13px] font-semibold text-[var(--semruk-text)]">
                            {item.title}
                          </p>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-[var(--semruk-muted)]">
                          {item.desc}
                        </p>
                      </motion.div>
                    );
                  })}
                </div>

                {/* Theme Picker Inside Welcome */}
                <div className="space-y-2 rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)]/60 p-3.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--semruk-text)]">
                    <Palette className="h-3.5 w-3.5 text-[var(--semruk-muted)]" />
                    <span>Başlangıç Temanı Seç (Ayarlar&apos;dan her zaman değişir)</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(
                      [
                        {
                          id: "obsidian-glass" as ThemeId,
                          name: "Obsidian Glass",
                          desc: "Koyu buzlu cam & kapak atmosferi",
                        },
                        {
                          id: "editorial-luxury" as ThemeId,
                          name: "Editorial Luxury",
                          desc: "Keskin siyah-krem Tidal sadeliği",
                        },
                      ] as const
                    ).map((t) => {
                      const active = settings.theme === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => updateSettings({ theme: t.id })}
                          className={cn(
                            "flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-all",
                            active
                              ? "border-[#F4F2EC] bg-white/[0.08]"
                              : "border-[var(--semruk-border)] bg-white/[0.02] hover:border-[var(--semruk-border-hover)]",
                          )}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[var(--semruk-text)]">
                              {t.name}
                            </p>
                            <p className="truncate text-[11px] text-[var(--semruk-muted)]">
                              {t.desc}
                            </p>
                          </div>
                          {active && (
                            <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#F4F2EC] text-[#08080B]">
                              <Check className="h-2.5 w-2.5" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={completeOnboarding}
                    className="cursor-pointer text-xs font-medium text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
                  >
                    Demo ile Hemen Aç
                  </button>

                  <button
                    type="button"
                    onClick={() => goToStep(1)}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#F4F2EC] px-5 py-2.5 text-xs font-bold text-[#08080B] transition-transform hover:scale-[1.02]"
                  >
                    Kuruluma Başla (2 dk)
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 1: Guided Spotify Client ID + Soloist Key with Direct Links */}
            {step === 1 && (
              <div className="space-y-4">
                {!inDesktop && (
                  <div className="rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)] p-3 text-xs text-[var(--semruk-muted)]">
                    Tarayıcı önizlemesindesin. Canlı OAuth girişi ve Soloist
                    motoru için masaüstü uygulamasını kullan.
                  </div>
                )}

                {/* 1. Spotify Personal Web API Card */}
                <div className="space-y-3 rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)]/80 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--semruk-text)]">
                      1. Spotify Personal Web API (Liste &amp; Arama)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void openExternalUrl("https://developer.spotify.com/dashboard")
                      }
                      className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--semruk-border)] bg-white/[0.04] px-3 py-1 text-[11px] font-medium text-[var(--semruk-text)] transition-colors hover:border-[var(--semruk-border-hover)] hover:bg-white/[0.08]"
                    >
                      Spotify Dashboard&apos;u Aç
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  </div>

                  {/* Quick 3-step visual mini guide */}
                  <ol className="space-y-1 rounded-lg border border-[var(--semruk-border)] bg-black/30 px-3 py-2.5 text-[11.5px] leading-relaxed text-[var(--semruk-muted)]">
                    <li>
                      <strong className="text-[var(--semruk-text)]">1.</strong>{" "}
                      Dashboard&apos;da <strong>Create App</strong>&apos;e tıkla,
                      API olarak <strong>Web API</strong> seç.
                    </li>
                    <li>
                      <strong className="text-[var(--semruk-text)]">2.</strong>{" "}
                      Aşağıdaki Redirect URI&apos;yi kopyalayıp uygulamanın{" "}
                      <strong>Redirect URIs</strong> alanına yapıştır.
                    </li>
                    <li>
                      <strong className="text-[var(--semruk-text)]">3.</strong>{" "}
                      Oluşan <strong>Client ID</strong>&apos;yi buraya girip
                      giriş yap.
                    </li>
                  </ol>

                  <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--semruk-border)] bg-[var(--semruk-surface-solid)] px-3 py-2 text-[11px]">
                    <span className="truncate font-mono text-[var(--semruk-muted)]">
                      Redirect URI:{" "}
                      <strong className="text-[var(--semruk-text)]">
                        {SPOTIFY_REDIRECT_URI}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyRedirect}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-[var(--semruk-text)] hover:opacity-80"
                    >
                      {copiedRedirect ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#1ED760]" />
                          Kopyalandı
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Kopyala
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      value={clientIdInput}
                      onChange={(e) => setClientIdInput(e.target.value)}
                      placeholder="Spotify Client ID yapıştır..."
                      className="h-10 flex-1 rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-surface-solid)] px-3 text-xs text-[var(--semruk-text)] placeholder:text-[var(--semruk-muted)] focus:border-[var(--semruk-border-hover)] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={!inDesktop || spotifyBusy || !clientIdInput.trim()}
                      onClick={() => loginSpotifyOAuth(clientIdInput)}
                      className="h-10 cursor-pointer rounded-xl bg-[#F4F2EC] px-4 text-xs font-bold text-[#08080B] transition-opacity hover:opacity-90 disabled:opacity-45"
                    >
                      {spotifyBusy
                        ? "Tarayıcıda Onayla..."
                        : spotifyLoggedIn
                          ? `Bağlı (${spotifyUser?.displayName || "Yenile"})`
                          : "Spotify ile Giriş Yap"}
                    </button>
                  </div>

                  {spotifyError && (
                    <p className="text-xs text-rose-400">{spotifyError}</p>
                  )}
                </div>

                {/* 2. Soloist API Key Card */}
                <div className="space-y-3 rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)]/80 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--semruk-text)]">
                      2. Spotify Soloist API Key (Native Ses Motoru)
                    </span>
                    <div className="flex items-center gap-2">
                      {soloistConfig?.has_api_key && (
                        <span className="font-mono text-[11px] text-[#1ED760]">
                          Kayıtlı ({soloistConfig.api_key_preview})
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void openExternalUrl(
                            "https://developer.spotify.com/dashboard",
                          )
                        }
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--semruk-border)] bg-white/[0.04] px-2.5 py-1 text-[11px] text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
                      >
                        Soloist Key Al
                        <ExternalLink className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      type="password"
                      value={soloistKeyInput}
                      onChange={(e) => setSoloistKeyInput(e.target.value)}
                      placeholder={
                        soloistConfig?.has_api_key
                          ? "Kayıtlı anahtar korunuyor..."
                          : "Soloist API Key (spak...) yapıştır"
                      }
                      className="h-10 rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-surface-solid)] px-3 text-xs text-[var(--semruk-text)] placeholder:text-[var(--semruk-muted)] focus:border-[var(--semruk-border-hover)] focus:outline-none sm:col-span-2"
                    />
                    <button
                      type="button"
                      disabled={!inDesktop || soloistBusy}
                      onClick={handleSaveSoloistStep}
                      className="h-10 cursor-pointer rounded-xl border border-[var(--semruk-border)] bg-white/[0.06] px-3 text-xs font-semibold text-[var(--semruk-text)] hover:border-[var(--semruk-border-hover)] disabled:opacity-45"
                    >
                      Anahtarı Kaydet
                    </button>
                  </div>

                  {soloistMessage && (
                    <p className="text-xs text-[var(--semruk-muted)]">
                      {soloistMessage}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => goToStep(0)}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Geri
                  </button>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={completeOnboarding}
                      className="cursor-pointer text-xs text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
                    >
                      Şimdilik Atla
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleEnterStep2()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#F4F2EC] px-5 py-2.5 text-xs font-bold text-[#08080B] transition-opacity hover:opacity-90"
                    >
                      İleri
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: Soloist Connect Pairing Radar + Lyrics Guide */}
            {step === 2 && (
              <div className="space-y-4">
                <div className="rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)]/80 p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      {/* Animated Radar Dot */}
                      <div className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[var(--semruk-border)] bg-white/[0.04]">
                        {wsConnected && !soloistLoggedIn && (
                          <span className="absolute inset-0 animate-ping rounded-full bg-amber-400/25" />
                        )}
                        <span
                          className={cn(
                            "h-2.5 w-2.5 rounded-full",
                            wsConnected && soloistLoggedIn
                              ? "bg-[#1ED760]"
                              : wsConnected
                                ? "bg-amber-400"
                                : "bg-[#8E8C86]/45",
                          )}
                        />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-[var(--semruk-text)]">
                          Spotify Connect Eşleştirmesi
                        </p>
                        <p className="text-xs text-[var(--semruk-muted)]">
                          {wsConnected && soloistLoggedIn
                            ? "Eşleştirildi ve Çalmaya Hazır"
                            : wsConnected
                              ? "Spotify uygulamasından cihaz seçimi bekleniyor"
                              : soloistStatus?.running
                                ? "Soloist başlatılıyor..."
                                : "Soloist motoru kapalı"}
                        </p>
                      </div>
                    </div>
                  </div>

                  <p className="mt-4 text-xs leading-relaxed text-[var(--semruk-muted)]">
                    {wsConnected && soloistLoggedIn ? (
                      <>
                        Harika!{" "}
                        <strong className="text-[var(--semruk-text)]">
                          {soloistStatus?.device_name || "Semruk Player"}
                        </strong>{" "}
                        cihazı Spotify hesabınla kalıcı olarak eşleştirildi.
                        Artık tüm şarkıları doğrudan buradan çalabilirsin.
                      </>
                    ) : (
                      <>
                        İlk seferlik eşleştirme için{" "}
                        <strong className="text-[var(--semruk-text)]">
                          telefonundaki veya masaüstü Spotify uygulamasını
                        </strong>{" "}
                        aç (Web tarayıcı değil) → Cihazlar (Connect) menüsünden{" "}
                        <strong className="text-[var(--semruk-text)]">
                          {soloistStatus?.device_name || "Semruk Player"}
                        </strong>{" "}
                        cihazını bir kez seç.
                      </>
                    )}
                  </p>

                  {inDesktop && !soloistStatus?.running && (
                    <button
                      type="button"
                      disabled={soloistBusy}
                      onClick={() => startSoloistEngine()}
                      className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--semruk-border)] bg-white/[0.06] px-4 py-2 text-xs font-medium text-[var(--semruk-text)] hover:border-[var(--semruk-border-hover)]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Soloist Motorunu Başlat
                    </button>
                  )}
                </div>

                {/* Lyrics Info + Direct Link */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-bg)]/60 p-4">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--semruk-text)]">
                      <Sparkles className="h-3.5 w-3.5 text-[#1ED760]" />
                      <span>Canlı Şarkı Sözleri Hazır (LRCLIB)</span>
                    </div>
                    <p className="text-xs leading-relaxed text-[var(--semruk-muted)]">
                      Şarkı sözleri kurulum gerektirmeden LRCLIB üzerinden
                      ücretsiz çalışır. İstersen daha sonra Ayarlar&apos;dan{" "}
                      <strong className="text-[var(--semruk-text)]">
                        Spicy Lyrics
                      </strong>{" "}
                      anahtarı da ekleyebilirsin.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void openExternalUrl("https://developers.spicylyrics.org/")
                    }
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--semruk-border)] bg-white/[0.04] px-3 py-1.5 text-[11px] font-medium text-[var(--semruk-text)] hover:border-[var(--semruk-border-hover)]"
                  >
                    Spicy Lyrics Portalı
                    <ExternalLink className="h-3 w-3" />
                  </button>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => goToStep(1)}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Geri
                  </button>

                  <button
                    type="button"
                    onClick={() => goToStep(3)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#F4F2EC] px-5 py-2.5 text-xs font-bold text-[#08080B] transition-opacity hover:opacity-90"
                  >
                    Son Adıma Geç
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: Optional MergenCore (Strictly B&W Swiss-Kinetic) & Launch */}
            {step === 3 && (
              <div className="space-y-5">
                <p className="text-sm text-[var(--semruk-muted)]">
                  Her şey hazır! İstersen evrensel kimliğin için{" "}
                  <strong className="text-[var(--semruk-text)]">
                    MergenCore
                  </strong>{" "}
                  hesabını bağlayabilir veya doğrudan uygulamayı başlatabilirsin.
                </p>

                <div className="border border-white/30 bg-black p-5 text-white">
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Shield className="h-4 w-4 text-white/80" />
                      <span className="font-['Space_Grotesk'] text-sm font-bold tracking-tight">
                        MERGENCORE // KİMLİK
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          void openExternalUrl("https://mergen-core.web.app")
                        }
                        className="inline-flex cursor-pointer items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-white/70 underline hover:text-white"
                      >
                        PORTAL
                        <ExternalLink className="h-2.5 w-2.5" />
                      </button>
                      <span className="font-mono text-[10px] uppercase tracking-wider text-white/55">
                        İSTEĞE BAĞLI
                      </span>
                    </div>
                  </div>

                  {mergenUser ? (
                    <div className="flex items-center justify-between gap-3 border border-white/25 bg-[#0A0A0A] px-3.5 py-3">
                      <div>
                        <p className="font-mono text-xs font-semibold text-white">
                          @{mergenUser.username}
                        </p>
                        <p className="font-mono text-[11px] text-white/60">
                          {mergenUser.displayName ||
                            mergenUser.email ||
                            "Oturum açık"}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={logoutMergen}
                        className="cursor-pointer border border-white/40 px-3 py-1 font-mono text-[11px] uppercase text-white hover:bg-white hover:text-black"
                      >
                        Çıkış
                      </button>
                    </div>
                  ) : (
                    <div ref={mergenMountRef} />
                  )}
                </div>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => goToStep(2)}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Geri
                  </button>

                  <button
                    type="button"
                    onClick={completeOnboarding}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-2 bg-[#F4F2EC] px-6 py-2.5 text-xs font-bold text-[#08080B] transition-transform hover:scale-[1.02]",
                      isEditorial ? "rounded-lg" : "rounded-full",
                    )}
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Semruk Player&apos;ı Başlat
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </motion.div>
    </div>
  );
};
