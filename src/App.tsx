import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Download, X } from "lucide-react";
import { TitleBar } from "@/components/layout/TitleBar";
import { FloatingNavBar } from "@/components/layout/FloatingNavBar";
import { NowPlayingPill } from "@/components/player/NowPlayingPill";
import { QueueDrawer } from "@/components/player/QueueDrawer";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";
import { HomePage } from "@/pages/HomePage";
import { LibraryPage } from "@/pages/LibraryPage";
import { DiscoverPage } from "@/pages/DiscoverPage";
import { NowPlayingPage } from "@/pages/NowPlayingPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { useAlbumPalette } from "@/lib/coverColor";
import { cn } from "@/lib/utils";
import {
  checkAppUpdate,
  downloadAndInstallUpdate,
  type AppUpdateInfo,
} from "@/services/appUpdater";
import { isTauriRuntime } from "@/services/soloistBridge";
import { usePlayerStore } from "@/store/usePlayerStore";

export function App() {
  const {
    activePage,
    showOnboarding,
    isPlaying,
    wsConnected,
    soloistLoggedIn,
    tracks,
    currentTrackId,
    liveTrack,
    previewTrackId,
    settings,
    tickPlayback,
    syncPositionFrame,
    initSoloistOnBoot,
    initAuthOnBoot,
    togglePlayPause,
    skipNext,
    skipPrev,
    toggleMute,
    toggleQueue,
    setActivePage,
    openNowPlaying,
    closeNowPlaying,
  } = usePlayerStore();

  const activeTrack = useMemo(() => {
    if (wsConnected && soloistLoggedIn && liveTrack && !previewTrackId) {
      return liveTrack;
    }
    return tracks.find((t) => t.id === currentTrackId) ?? tracks[0];
  }, [
    wsConnected,
    soloistLoggedIn,
    liveTrack,
    previewTrackId,
    tracks,
    currentTrackId,
  ]);

  const palette = useAlbumPalette(activeTrack?.coverUrl);
  const [availableUpdate, setAvailableUpdate] = useState<AppUpdateInfo | null>(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const [updatingPct, setUpdatingPct] = useState<number | null>(null);

  // Silent background app update check via GitHub Releases
  useEffect(() => {
    if (!isTauriRuntime()) return;
    const timer = setTimeout(() => {
      void checkAppUpdate().then((info) => {
        if (info) setAvailableUpdate(info);
      });
    }, 3500);
    return () => clearTimeout(timer);
  }, []);

  const handleInstallAppUpdate = async () => {
    if (updatingPct !== null) return;
    setUpdatingPct(0);
    try {
      await downloadAndInstallUpdate((pct) => setUpdatingPct(pct));
    } catch {
      setUpdatingPct(null);
    }
  };

  // Apply selected theme attribute cleanly on documentElement
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", settings.theme);
  }, [settings.theme]);

  // Initialize Soloist engine & Auth (MergenCore + Spotify PKCE) on boot
  useEffect(() => {
    void initAuthOnBoot();
    void initSoloistOnBoot();
  }, [initAuthOnBoot, initSoloistOnBoot]);

  // Listen to System Tray & Global Hardware Media Key events from Rust
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let unlisten: (() => void) | null = null;
    let cancelled = false;

    void import("@tauri-apps/api/event").then(({ listen }) =>
      listen<string>("semruk://media-action", (event) => {
        const store = usePlayerStore.getState();
        if (event.payload === "toggle_play") store.togglePlayPause();
        else if (event.payload === "skip_next") store.skipNext();
        else if (event.payload === "skip_prev") store.skipPrev();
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

  // Global keyboard shortcuts (ignored inside inputs/modals)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showOnboarding) return;
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        el?.isContentEditable
      ) {
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        togglePlayPause();
      } else if (e.ctrlKey && e.key === "ArrowRight") {
        e.preventDefault();
        skipNext();
      } else if (e.ctrlKey && e.key === "ArrowLeft") {
        e.preventDefault();
        skipPrev();
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key === "m" || e.key === "M") {
          e.preventDefault();
          toggleMute();
        } else if (e.key === "q" || e.key === "Q") {
          e.preventDefault();
          toggleQueue();
        } else if (e.key === "l" || e.key === "L") {
          e.preventDefault();
          if (activePage === "now-playing") closeNowPlaying();
          else openNowPlaying();
        } else if (e.key === "Escape" && activePage === "now-playing") {
          e.preventDefault();
          closeNowPlaying();
        } else if (e.key === "1") {
          setActivePage("home");
        } else if (e.key === "2") {
          setActivePage("library");
        } else if (e.key === "3") {
          setActivePage("discover");
        } else if (e.key === "4") {
          openNowPlaying();
        } else if (e.key === "5") {
          setActivePage("settings");
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    showOnboarding,
    activePage,
    togglePlayPause,
    skipNext,
    skipPrev,
    toggleMute,
    toggleQueue,
    setActivePage,
    openNowPlaying,
    closeNowPlaying,
  ]);

  // Smooth playback clock: 60fps position_sync interpolation in Soloist mode, 250ms tick in Demo mode
  useEffect(() => {
    if (!isPlaying) return;

    if (wsConnected && soloistLoggedIn) {
      let rafId = 0;
      const loop = () => {
        syncPositionFrame();
        rafId = requestAnimationFrame(loop);
      };
      rafId = requestAnimationFrame(loop);
      return () => cancelAnimationFrame(rafId);
    }

    const id = setInterval(() => {
      tickPlayback(250);
    }, 250);
    return () => clearInterval(id);
  }, [isPlaying, wsConnected, soloistLoggedIn, tickPlayback, syncPositionFrame]);

  const themeVars = {
    "--album-c1": palette.primary,
    "--album-c2": palette.secondary,
    "--album-c3": palette.tertiary,
  } as CSSProperties;

  const isEditorial = settings.theme === "editorial-luxury";

  return (
    <div
      style={themeVars}
      className={cn(
        "relative flex h-screen w-screen flex-col overflow-hidden bg-[var(--semruk-bg)] text-[var(--semruk-text)] transition-colors duration-300",
        settings.reducedMotion && "reduced-motion",
      )}
    >
      {/* Subtle Top Album-Art Ambient Glow across non-stage pages */}
      {settings.dynamicAmbientBackdrop && activePage !== "now-playing" && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-10 z-0 h-[420px] transition-all duration-1000"
          style={{
            background: isEditorial
              ? `radial-gradient(ellipse 65% 55% at 50% -10%, rgba(${palette.primary}, 0.14), transparent 72%)`
              : `radial-gradient(ellipse 75% 65% at 25% -5%, rgba(${palette.primary}, 0.24), transparent 70%), radial-gradient(ellipse 65% 55% at 80% 0%, rgba(${palette.secondary}, 0.18), transparent 72%)`,
          }}
        />
      )}

      {/* Minimal Flat TitleBar */}
      <TitleBar />

      {/* App Update Banner (GitHub Releases via tauri-plugin-updater) */}
      <AnimatePresence>
        {availableUpdate && !updateDismissed && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="semruk-pill-glass fixed right-4 top-13 z-50 flex items-center gap-3 rounded-full px-3.5 py-2 text-xs"
          >
            <Download className="h-3.5 w-3.5 text-[#1ED760]" />
            <span className="font-medium text-[var(--semruk-text)]">
              Yeni sürüm hazır: <strong>v{availableUpdate.version}</strong>
            </span>
            <button
              type="button"
              disabled={updatingPct !== null}
              onClick={() => void handleInstallAppUpdate()}
              className="cursor-pointer rounded-full bg-[#F4F2EC] px-3 py-1 text-[11px] font-bold text-[#08080B] transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {updatingPct !== null
                ? `İndiriliyor %${updatingPct}`
                : "Güncelle & Yeniden Başlat"}
            </button>
            <button
              type="button"
              onClick={() => setUpdateDismissed(true)}
              aria-label="Bildirimi kapat"
              className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-[var(--semruk-muted)] hover:text-[var(--semruk-text)]"
            >
              <X className="h-3 w-3" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Guided 4-Step Onboarding Overlay (shown on first run) */}
      <OnboardingFlow />

      {/* Scrollable Page Content */}
      <main
        className={cn(
          "relative z-10 flex-1 overflow-x-hidden",
          activePage === "now-playing"
            ? "overflow-hidden px-0"
            : "overflow-y-auto px-6",
        )}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={activePage}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className={activePage === "now-playing" ? "h-full" : undefined}
          >
            {activePage === "home" && <HomePage />}
            {activePage === "library" && <LibraryPage />}
            {activePage === "discover" && <DiscoverPage />}
            {activePage === "now-playing" && <NowPlayingPage />}
            {activePage === "settings" && <SettingsPage />}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Queue Drawer */}
      <QueueDrawer />

      {/* Hover-Expandable Now Playing Pill above Dock (hidden on dedicated Now Playing Stage) */}
      {activePage !== "now-playing" && <NowPlayingPill />}

      {/* Floating Dock Navigation Bar (@magicui/dock) */}
      <FloatingNavBar />
    </div>
  );
}

export default App;
