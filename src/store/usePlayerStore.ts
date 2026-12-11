import { create } from "zustand";
import {
  DEMO_ARTISTS,
  DEMO_DISCOVER_TRACKS,
  DEMO_PLAYLISTS,
  DEMO_TRACKS,
  INITIAL_SHORTCUTS,
} from "@/data/demoData";
import { lyricsIpc } from "@/services/lyricsIpc";
import {
  restoreMergenSession,
  type MergenSession,
} from "@/lib/mergencore/mergencore-auth.js";
import {
  isTauriRuntime,
  soloistIpc,
  SoloistWsClient,
} from "@/services/soloistBridge";
import { spotifyAuthIpc } from "@/services/spotifyAuth";
import {
  addTrackToSpotifyPlaylist,
  createSpotifyPlaylist,
  fetchAlbumTracks,
  fetchArtistTopTracks,
  fetchCurrentUserProfile,
  fetchHybridDiscoverBatch,
  fetchPlaylistTracks,
  fetchRecentlyPlayed,
  fetchSavedAlbums,
  fetchSavedTracks,
  fetchTopArtists,
  fetchTopTracks,
  fetchUserPlaylists,
  removeTrackFromLibrary,
  saveTrackToLibrary,
  searchSpotifyCatalog,
  type SpotifyUserProfile,
} from "@/services/spotifyApi";
import {
  soloistEntityToTrack,
  type PublicSoloistConfig,
  type SoloistPosition,
  type SoloistStatus,
} from "@/types/soloist";
import type {
  AppSettings,
  ArtistItem,
  LyricsConfigPublic,
  LyricsPayload,
  PageId,
  Playlist,
  PlaylistViewMode,
  PreviewSnapshot,
  RepeatMode,
  ShortcutItem,
  Track,
} from "@/types/music";

export const LIKED_PLAYLIST_ID = "__liked_songs__";

export interface DiscoverCardEntry {
  deckUid: string;
  track: Track;
}

let deckCounter = 1;
const makeDeckEntry = (track: Track): DiscoverCardEntry => ({
  deckUid: `${track.id}-${deckCounter++}`,
  track,
});

const ONBOARDING_STORAGE_KEY = "semruk_onboarding_done";
const SETTINGS_STORAGE_KEY = "semruk_app_settings_v1";
const MERGEN_APP_ID = "semruk_player";

const DEFAULT_APP_SETTINGS: AppSettings = {
  discoverAutoPreview: true,
  defaultPlaylistViewMode: "list",
  soloistAutoUpdate: true,
  reducedMotion: false,
  previewDurationSec: 18,
  closeToTray: false,
  theme: "obsidian-glass",
  dynamicAmbientBackdrop: true,
  preferSpicyLyrics: true,
};

function getErrorMessage(err: unknown, fallback: string): string {
  if (typeof err === "string" && err.trim()) return err;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function readStoredSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_APP_SETTINGS;
    return { ...DEFAULT_APP_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) };
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

function writeStoredSettings(next: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

async function syncCloseToTray(enabled: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("set_close_to_tray", { enabled });
  } catch {
    // ignore
  }
}

function shortcutsKey(userId?: string | null): string {
  return userId ? `semruk_shortcuts_${userId}` : "semruk_shortcuts_demo";
}

function readStoredShortcuts(
  userId?: string | null,
  fallback: ShortcutItem[] = INITIAL_SHORTCUTS,
): ShortcutItem[] {
  try {
    const raw = localStorage.getItem(shortcutsKey(userId));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as ShortcutItem[];
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeStoredShortcuts(
  items: ShortcutItem[],
  userId?: string | null,
): void {
  try {
    localStorage.setItem(shortcutsKey(userId), JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

function readOnboardingDone(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function mergeTracksUnique(existing: Track[], incoming: Track[]): Track[] {
  const map = new Map<string, Track>();
  for (const t of incoming) map.set(t.id, t);
  for (const t of existing) {
    if (!map.has(t.id)) map.set(t.id, t);
  }
  return Array.from(map.values());
}

let previewCountdownTimer: ReturnType<typeof setInterval> | null = null;
function clearPreviewTimer() {
  if (previewCountdownTimer) {
    clearInterval(previewCountdownTimer);
    previewCountdownTimer = null;
  }
}

interface PlayerStore {
  // Navigation & Views
  activePage: PageId;
  previousPage: PageId;
  selectedPlaylistId: string | null;
  playlistViewMode: PlaylistViewMode;
  isQueueOpen: boolean;

  // Onboarding & Auth (Faz 2)
  onboardingCompleted: boolean;
  showOnboarding: boolean;
  mergenUser: MergenSession | null;
  spotifyClientId: string;
  spotifyLoggedIn: boolean;
  spotifyUser: SpotifyUserProfile | null;
  spotifyBusy: boolean;
  spotifyError: string | null;
  spotifyDataLoaded: boolean;
  savedTracks: Track[];
  topTracks: Track[];
  topArtists: ArtistItem[];
  recentTracks: Track[];
  savedAlbums: Playlist[];
  playlistTracksCache: Record<string, Track[]>;
  playlistLoadingId: string | null;
  searchResults: { tracks: Track[]; playlists: Playlist[] } | null;
  searchLoading: boolean;

  // Lyrics Engine (v1.5)
  lyricsConfig: LyricsConfigPublic | null;
  activeLyrics: LyricsPayload | null;
  lyricsLoading: boolean;

  // Catalog & Playback State
  tracks: Track[];
  playlists: Playlist[];
  currentTrackId: string;
  liveTrack: Track | null;
  liveQueue: Track[];
  isPlaying: boolean;
  positionMs: number;
  positionAnchor: SoloistPosition | null;
  volume: number;
  isMuted: boolean;
  preMuteVolume: number;
  shuffle: boolean;
  repeat: RepeatMode;
  queueIds: string[];

  // Soloist Engine State (Faz 1)
  soloistConfig: PublicSoloistConfig | null;
  soloistStatus: SoloistStatus | null;
  wsConnected: boolean;
  soloistLoggedIn: boolean;
  soloistDeviceActive: boolean;
  soloistBusy: boolean;
  soloistMessage: string | null;

  // Timed Preview Engine (Faz 3)
  previewTrackId: string | null;
  previewSnapshot: PreviewSnapshot | null;
  previewRemainingSec: number | null;

  // Library, Shortcuts & Infinite Hybrid Discover (Faz 3)
  shortcuts: ShortcutItem[];
  likedTrackIds: string[];
  discoverDeck: DiscoverCardEntry[];
  discoverPoolCursor: number;
  dismissedDiscoverIds: string[];
  discoverLoading: boolean;
  discoverSourceLabel: string;

  // Settings
  settings: AppSettings;

  // Navigation Actions
  setActivePage: (page: PageId) => void;
  openNowPlaying: () => void;
  closeNowPlaying: () => void;
  openPlaylist: (playlistId: string) => void;
  closePlaylist: () => void;
  setPlaylistViewMode: (mode: PlaylistViewMode) => void;
  toggleQueue: (open?: boolean) => void;

  // Lyrics Actions (v1.5)
  loadLyricsConfig: () => Promise<void>;
  saveLyricsConfig: (params: {
    spicyApiKey?: string;
    clearKey?: boolean;
    preferSpicy: boolean;
  }) => Promise<void>;
  fetchLyricsForTrack: (track: Track, forceRefresh?: boolean) => Promise<void>;
  playArtistTopTracks: (artist: ArtistItem) => Promise<void>;

  // Onboarding & Auth Actions
  initAuthOnBoot: () => Promise<void>;
  setMergenUser: (user: MergenSession | null) => void;
  logoutMergen: () => void;
  setSpotifyClientId: (clientId: string) => void;
  loginSpotifyOAuth: (clientId: string) => Promise<void>;
  logoutSpotify: () => Promise<void>;
  syncSpotifyLibrary: () => Promise<void>;
  loadPlaylistTracks: (playlistId: string) => Promise<void>;
  createPlaylist: (name: string, description?: string) => Promise<Playlist | null>;
  addTrackToPlaylist: (playlistId: string, trackId: string) => Promise<boolean>;
  searchCatalog: (query: string) => Promise<void>;
  clearSearch: () => void;
  completeOnboarding: () => void;
  openOnboarding: () => void;

  // Playback Actions
  playTrack: (trackId: string, newQueueIds?: string[]) => void;
  playPlaylist: (playlistId: string) => void;
  togglePlayPause: () => void;
  skipNext: () => void;
  skipPrev: () => void;
  seekTo: (ms: number) => void;
  tickPlayback: (deltaMs: number) => void;
  syncPositionFrame: () => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  addToQueue: (trackId: string) => void;

  togglePreviewTrack: (trackId: string, forceStart?: boolean) => void;
  stopPreview: () => void;

  // Library & Infinite Discover Actions
  toggleShortcut: (item: {
    kind: "playlist" | "track";
    targetId: string;
  }) => void;
  moveShortcut: (shortcutId: string, direction: "prev" | "next") => void;
  removeShortcut: (shortcutId: string) => void;
  toggleLikeTrack: (trackId: string) => void;
  consumeDiscoverCard: (direction: "like" | "pass") => void;
  fetchMoreDiscoverTracks: (replaceDeck?: boolean) => Promise<void>;
  resetDiscoverDeck: () => void;

  // Soloist Engine Actions
  initSoloistOnBoot: () => Promise<void>;
  refreshSoloistStatus: () => Promise<void>;
  saveSoloistSettings: (params: {
    apiKey?: string;
    deviceName: string;
    autoUpdate: boolean;
  }) => Promise<void>;
  checkSoloistUpdate: (force?: boolean) => Promise<void>;
  startSoloistEngine: () => Promise<void>;
  stopSoloistEngine: () => Promise<void>;
  connectSoloistWs: (wsUrl: string) => void;
  disconnectSoloistWs: () => void;

  updateSettings: (patch: Partial<AppSettings>) => void;
}

let wsClientSingleton: SoloistWsClient | null = null;
let soloistBootDone = false;
let authBootDone = false;

function getWsClient(
  _get: () => PlayerStore,
  set: (
    partial: Partial<PlayerStore> | ((s: PlayerStore) => Partial<PlayerStore>),
  ) => void,
): SoloistWsClient {
  if (wsClientSingleton) return wsClientSingleton;

  wsClientSingleton = new SoloistWsClient({
    onOpen: () => {
      set({ wsConnected: true, soloistMessage: "Soloist WebSocket bağlandı." });
    },
    onClose: () => {
      set({
        wsConnected: false,
        soloistLoggedIn: false,
        soloistDeviceActive: false,
      });
    },
    onEvent: (ev) => {
      switch (ev.type) {
        case "auth_state": {
          set({
            soloistLoggedIn: ev.logged_in,
            soloistDeviceActive: ev.is_active,
            soloistMessage: ev.logged_in
              ? `Spotify Connect bağlı (${ev.device_name})`
              : `Spotify Connect eşleştirme bekleniyor (${ev.device_name})`,
          });
          if (ev.logged_in) {
            wsClientSingleton?.sendCommand("get_state");
            wsClientSingleton?.requestQueue(20);
          }
          break;
        }
        case "playback_state": {
          const mapped = soloistEntityToTrack(ev.item);
          set((state) => ({
            liveTrack: mapped ?? state.liveTrack,
            isPlaying: ev.status === "playing",
            volume: typeof ev.volume === "number" ? ev.volume : state.volume,
            isMuted:
              typeof ev.volume === "number" ? ev.volume === 0 : state.isMuted,
            soloistDeviceActive:
              typeof ev.is_active === "boolean"
                ? ev.is_active
                : state.soloistDeviceActive,
            shuffle:
              typeof ev.options?.shuffle === "boolean"
                ? ev.options.shuffle
                : state.shuffle,
            repeat: ev.options?.repeat ?? state.repeat,
            positionAnchor: ev.position ?? state.positionAnchor,
            positionMs: ev.position?.position_ms ?? state.positionMs,
          }));
          break;
        }
        case "track_changed": {
          const mapped = soloistEntityToTrack(ev.item);
          if (mapped) {
            set({ liveTrack: mapped, positionMs: 0 });
          }
          break;
        }
        case "playback_changed": {
          set({ isPlaying: ev.status === "playing" });
          break;
        }
        case "volume_changed": {
          set({ volume: ev.volume, isMuted: ev.volume === 0 });
          break;
        }
        case "device_changed": {
          set({ soloistDeviceActive: ev.is_active });
          break;
        }
        case "options_changed": {
          set((state) => ({
            shuffle:
              typeof ev.options.shuffle === "boolean"
                ? ev.options.shuffle
                : state.shuffle,
            repeat: ev.options.repeat ?? state.repeat,
          }));
          break;
        }
        case "position_sync": {
          set({
            positionAnchor: ev.position,
            positionMs: ev.position.position_ms,
          });
          break;
        }
        case "queue_changed": {
          const upcoming = (ev.upcoming ?? [])
            .map((q) => soloistEntityToTrack(q.item))
            .filter((t): t is Track => Boolean(t));
          set({ liveQueue: upcoming });
          break;
        }
        case "error": {
          set({ soloistMessage: `Soloist uyarısı: ${ev.message}` });
          break;
        }
        default:
          break;
      }
    },
  });

  return wsClientSingleton;
}

export const usePlayerStore = create<PlayerStore>((set, get) => ({
  activePage: "home",
  previousPage: "home",
  selectedPlaylistId: null,
  playlistViewMode: "list",
  isQueueOpen: false,

  onboardingCompleted: readOnboardingDone(),
  showOnboarding: !readOnboardingDone(),
  mergenUser: null,
  spotifyClientId: "",
  spotifyLoggedIn: false,
  spotifyUser: null,
  spotifyBusy: false,
  spotifyError: null,
  spotifyDataLoaded: false,
  savedTracks: [],
  topTracks: DEMO_TRACKS.slice(0, 8),
  topArtists: DEMO_ARTISTS,
  recentTracks: DEMO_TRACKS,
  savedAlbums: DEMO_PLAYLISTS.filter((p) => p.type === "album"),
  playlistTracksCache: {},
  playlistLoadingId: null,
  searchResults: null,
  searchLoading: false,

  lyricsConfig: null,
  activeLyrics: null,
  lyricsLoading: false,

  tracks: DEMO_TRACKS,
  playlists: DEMO_PLAYLISTS,
  currentTrackId: DEMO_TRACKS[0].id,
  liveTrack: null,
  liveQueue: [],
  isPlaying: false,
  positionMs: 42000,
  positionAnchor: null,
  volume: 74,
  isMuted: false,
  preMuteVolume: 74,
  shuffle: false,
  repeat: "off",
  queueIds: DEMO_TRACKS.slice(1, 6).map((t) => t.id),

  soloistConfig: null,
  soloistStatus: null,
  wsConnected: false,
  soloistLoggedIn: false,
  soloistDeviceActive: false,
  soloistBusy: false,
  soloistMessage: null,

  previewTrackId: null,
  previewSnapshot: null,
  previewRemainingSec: null,

  shortcuts: readStoredShortcuts(null, INITIAL_SHORTCUTS),
  likedTrackIds: ["trk-01", "trk-03", "trk-06"],
  discoverDeck: DEMO_DISCOVER_TRACKS.map(makeDeckEntry),
  discoverPoolCursor: 0,
  dismissedDiscoverIds: [],
  discoverLoading: false,
  discoverSourceLabel: "Demo Deste",

  settings: readStoredSettings(),

  setActivePage: (page) =>
    set((state) => ({
      previousPage:
        page === "now-playing" && state.activePage !== "now-playing"
          ? state.activePage
          : state.previousPage,
      activePage: page,
      selectedPlaylistId: page === "library" ? state.selectedPlaylistId : null,
    })),

  openNowPlaying: () =>
    set((state) => ({
      previousPage:
        state.activePage !== "now-playing"
          ? state.activePage
          : state.previousPage,
      activePage: "now-playing",
    })),

  closeNowPlaying: () =>
    set((state) => ({
      activePage:
        state.previousPage && state.previousPage !== "now-playing"
          ? state.previousPage
          : "home",
    })),

  openPlaylist: (playlistId) =>
    set((state) => ({
      activePage: "library",
      selectedPlaylistId: playlistId,
      playlistViewMode: state.settings.defaultPlaylistViewMode,
    })),

  closePlaylist: () => set({ selectedPlaylistId: null }),

  setPlaylistViewMode: (mode) => set({ playlistViewMode: mode }),

  toggleQueue: (open) =>
    set((state) => ({
      isQueueOpen: open !== undefined ? open : !state.isQueueOpen,
    })),

  initAuthOnBoot: async () => {
    if (authBootDone) return;
    authBootDone = true;

    void get().loadLyricsConfig();

    try {
      const mergen = await restoreMergenSession({ appId: MERGEN_APP_ID });
      if (mergen) {
        set({ mergenUser: mergen });
      }
    } catch {
      // Optional MergenCore restore failure is non-blocking
    }

    if (!isTauriRuntime()) return;

    try {
      const session = await spotifyAuthIpc.getSession();
      if (session) {
        set((state) => ({
          spotifyClientId: session.client_id || "",
          spotifyLoggedIn: session.logged_in,
          showOnboarding: session.logged_in ? false : state.showOnboarding,
        }));
        if (session.logged_in) {
          await get().syncSpotifyLibrary();
        }
      }
    } catch (err) {
      set({
        spotifyError: getErrorMessage(err, "Spotify oturumu okunamadı."),
      });
    }
  },

  setMergenUser: (user) => set({ mergenUser: user }),

  logoutMergen: () => {
    try {
      localStorage.removeItem(`mergencore_session_${MERGEN_APP_ID}`);
    } catch {
      // ignore
    }
    set({ mergenUser: null });
  },

  setSpotifyClientId: (clientId) => set({ spotifyClientId: clientId }),

  loginSpotifyOAuth: async (clientId) => {
    if (!isTauriRuntime()) {
      set({
        spotifyError:
          "Spotify OAuth girişi yalnızca Tauri masaüstü uygulamasında çalışır.",
      });
      return;
    }
    set({ spotifyBusy: true, spotifyError: null });
    try {
      const session = await spotifyAuthIpc.loginWithOAuth(clientId);
      set({
        spotifyClientId: session.client_id,
        spotifyLoggedIn: session.logged_in,
      });
      if (session.logged_in) {
        await get().syncSpotifyLibrary();
      }
    } catch (err) {
      set({
        spotifyError: getErrorMessage(err, "Spotify girişi başarısız."),
      });
    } finally {
      set({ spotifyBusy: false });
    }
  },

  logoutSpotify: async () => {
    if (isTauriRuntime()) {
      try {
        await spotifyAuthIpc.logout();
      } catch {
        // ignore
      }
    }
    set({
      spotifyLoggedIn: false,
      spotifyUser: null,
      spotifyDataLoaded: false,
      savedTracks: [],
      topTracks: DEMO_TRACKS.slice(0, 8),
      topArtists: DEMO_ARTISTS,
      recentTracks: DEMO_TRACKS,
      savedAlbums: DEMO_PLAYLISTS.filter((p) => p.type === "album"),
      playlistTracksCache: {},
      searchResults: null,
      tracks: DEMO_TRACKS,
      playlists: DEMO_PLAYLISTS,
      shortcuts: readStoredShortcuts(null, INITIAL_SHORTCUTS),
      likedTrackIds: ["trk-01", "trk-03", "trk-06"],
      discoverDeck: DEMO_DISCOVER_TRACKS.map(makeDeckEntry),
      discoverPoolCursor: 0,
      discoverSourceLabel: "Demo Deste",
    });
  },

  syncSpotifyLibrary: async () => {
    set({ spotifyBusy: true, spotifyError: null });
    try {
      const [
        profileRes,
        playlistsRes,
        albumsRes,
        recentRes,
        savedRes,
        topRes,
        topArtistsRes,
      ] = await Promise.allSettled([
        fetchCurrentUserProfile(),
        fetchUserPlaylists(30),
        fetchSavedAlbums(20),
        fetchRecentlyPlayed(20),
        fetchSavedTracks(40),
        fetchTopTracks(20),
        fetchTopArtists(12),
      ]);

      const profile =
        profileRes.status === "fulfilled" ? profileRes.value : null;
      const userPlaylists =
        playlistsRes.status === "fulfilled" ? playlistsRes.value : [];
      const savedAlbums =
        albumsRes.status === "fulfilled" ? albumsRes.value : [];
      const recent = recentRes.status === "fulfilled" ? recentRes.value : [];
      const saved = savedRes.status === "fulfilled" ? savedRes.value : [];
      const top = topRes.status === "fulfilled" ? topRes.value : [];
      const topArtists =
        topArtistsRes.status === "fulfilled" && topArtistsRes.value.length > 0
          ? topArtistsRes.value
          : DEMO_ARTISTS;

      const combinedPlaylists = [...userPlaylists, ...savedAlbums];
      const combinedTracks = mergeTracksUnique(
        recent,
        mergeTracksUnique(top, saved),
      );

      const finalTracks =
        combinedTracks.length > 0 ? combinedTracks : DEMO_TRACKS;
      const finalPlaylists =
        combinedPlaylists.length > 0 ? combinedPlaylists : DEMO_PLAYLISTS;
      const likedIds = saved.map((t) => t.id);

      // Load user-scoped shortcuts (never leaking demo shortcuts into real account)
      const defaultUserShortcuts: ShortcutItem[] = userPlaylists
        .slice(0, 2)
        .map((pl) => ({
          id: `sc-${pl.id}`,
          kind: "playlist",
          targetId: pl.id,
          title: pl.title,
          subtitle: pl.description,
          coverUrl: pl.coverUrl,
          accentColor: pl.accentColor,
        }));
      const userShortcuts = readStoredShortcuts(
        profile?.id,
        defaultUserShortcuts,
      );

      const discoverSeedPool =
        top.length > 0 ? mergeTracksUnique(top, recent) : finalTracks;

      set((state) => ({
        spotifyUser: profile ?? state.spotifyUser,
        spotifyLoggedIn: true,
        spotifyDataLoaded: true,
        savedTracks: saved,
        topTracks: top.length > 0 ? top : finalTracks.slice(0, 8),
        topArtists,
        recentTracks: recent.length > 0 ? recent : finalTracks,
        savedAlbums,
        tracks: finalTracks,
        playlists: finalPlaylists,
        shortcuts: userShortcuts,
        likedTrackIds: likedIds.length > 0 ? likedIds : state.likedTrackIds,
        currentTrackId: finalTracks.some((t) => t.id === state.currentTrackId)
          ? state.currentTrackId
          : finalTracks[0].id,
        discoverDeck: discoverSeedPool.slice(0, 10).map(makeDeckEntry),
        discoverPoolCursor: 0,
        discoverSourceLabel: "Spotify Hibrit",
      }));

      // Immediately prefetch a fresh 10-track discovery batch in background
      void get().fetchMoreDiscoverTracks(true);
    } catch (err) {
      set({
        spotifyError: getErrorMessage(err, "Spotify verileri alınamadı."),
      });
    } finally {
      set({ spotifyBusy: false });
    }
  },

  loadPlaylistTracks: async (playlistId) => {
    const state = get();
    if (playlistId === LIKED_PLAYLIST_ID || !state.spotifyLoggedIn) return;
    if (state.playlistTracksCache[playlistId]?.length) return;

    const playlist =
      state.playlists.find((p) => p.id === playlistId) ??
      state.searchResults?.playlists.find((p) => p.id === playlistId);

    set({ playlistLoadingId: playlistId });
    try {
      const loaded =
        playlist?.type === "album"
          ? await fetchAlbumTracks(playlistId, {
              title: playlist.title,
              coverUrl: playlist.coverUrl,
            })
          : await fetchPlaylistTracks(playlistId);

      set((s) => ({
        playlistTracksCache: {
          ...s.playlistTracksCache,
          [playlistId]: loaded,
        },
        tracks: mergeTracksUnique(s.tracks, loaded),
        playlists: s.playlists.map((pl) =>
          pl.id === playlistId
            ? { ...pl, trackIds: loaded.map((t) => t.id) }
            : pl,
        ),
      }));
    } catch (err) {
      set({
        spotifyError: getErrorMessage(err, "Liste şarkıları alınamadı."),
      });
    } finally {
      set({ playlistLoadingId: null });
    }
  },

  createPlaylist: async (name, description = "") => {
    const trimmed = name.trim();
    if (!trimmed) return null;

    const state = get();
    if (state.spotifyLoggedIn && state.spotifyUser?.id) {
      try {
        const created = await createSpotifyPlaylist(
          state.spotifyUser.id,
          trimmed,
          description,
        );
        set((s) => ({
          playlists: [created, ...s.playlists],
        }));
        return created;
      } catch (err) {
        set({
          spotifyError: getErrorMessage(err, "Çalma listesi oluşturulamadı."),
        });
        return null;
      }
    }

    const demoCreated: Playlist = {
      id: `pl-local-${Date.now()}`,
      uri: `spotify:playlist:local${Date.now()}`,
      title: trimmed,
      description: description.trim() || "Yerel çalma listesi",
      owner: "Semruk",
      coverUrl: DEMO_PLAYLISTS[0].coverUrl,
      accentColor: "#F4F2EC",
      type: "playlist",
      trackIds: [],
    };
    set((s) => ({
      playlists: [demoCreated, ...s.playlists],
    }));
    return demoCreated;
  },

  addTrackToPlaylist: async (playlistId, trackId) => {
    const state = get();
    const targetTrack =
      state.tracks.find((t) => t.id === trackId) ??
      state.discoverDeck.find((d) => d.track.id === trackId)?.track;
    if (!targetTrack) return false;

    if (
      state.spotifyLoggedIn &&
      !playlistId.startsWith("pl-local-") &&
      !targetTrack.id.startsWith("trk-")
    ) {
      try {
        await addTrackToSpotifyPlaylist(playlistId, targetTrack.uri);
      } catch (err) {
        set({
          spotifyError: getErrorMessage(err, "Şarkı listeye eklenemedi."),
        });
        return false;
      }
    }

    set((s) => {
      const existingCached = s.playlistTracksCache[playlistId] ?? [];
      const alreadyInCache = existingCached.some((t) => t.id === trackId);
      return {
        playlistTracksCache: {
          ...s.playlistTracksCache,
          [playlistId]: alreadyInCache
            ? existingCached
            : [...existingCached, targetTrack],
        },
        playlists: s.playlists.map((pl) =>
          pl.id === playlistId && !pl.trackIds.includes(trackId)
            ? { ...pl, trackIds: [...pl.trackIds, trackId] }
            : pl,
        ),
      };
    });
    return true;
  },

  searchCatalog: async (query) => {
    const q = query.trim();
    if (!q) {
      set({ searchResults: null, searchLoading: false });
      return;
    }
    if (!get().spotifyLoggedIn) return;

    set({ searchLoading: true });
    try {
      const res = await searchSpotifyCatalog(q);
      set((state) => ({
        searchResults: res,
        tracks: mergeTracksUnique(state.tracks, res.tracks),
      }));
    } catch {
      // Ignore transient search errors while typing
    } finally {
      set({ searchLoading: false });
    }
  },

  clearSearch: () => set({ searchResults: null, searchLoading: false }),

  completeOnboarding: () => {
    try {
      localStorage.setItem(ONBOARDING_STORAGE_KEY, "1");
    } catch {
      // ignore
    }
    set({ onboardingCompleted: true, showOnboarding: false });
  },

  openOnboarding: () => set({ showOnboarding: true }),

  playTrack: (trackId, newQueueIds) => {
    clearPreviewTimer();
    const state = get();
    const target =
      state.tracks.find((t) => t.id === trackId) ??
      state.savedTracks.find((t) => t.id === trackId) ??
      state.discoverDeck.find((d) => d.track.id === trackId)?.track ??
      state.searchResults?.tracks.find((t) => t.id === trackId) ??
      state.liveQueue.find((t) => t.id === trackId);

    if (state.wsConnected && state.soloistLoggedIn && target?.uri) {
      getWsClient(get, set).play(target.uri);
    }

    set({
      currentTrackId: trackId,
      isPlaying: true,
      positionMs: 0,
      previewTrackId: null,
      previewSnapshot: null,
      previewRemainingSec: null,
      queueIds:
        newQueueIds ??
        (state.queueIds.length > 0
          ? state.queueIds
          : state.tracks.filter((t) => t.id !== trackId).map((t) => t.id)),
    });
  },

  playPlaylist: (playlistId) => {
    clearPreviewTimer();
    const state = get();
    if (playlistId === LIKED_PLAYLIST_ID) {
      const list =
        state.savedTracks.length > 0
          ? state.savedTracks
          : state.tracks.filter((t) => state.likedTrackIds.includes(t.id));
      if (list[0]) {
        state.playTrack(
          list[0].id,
          list.slice(1).map((t) => t.id),
        );
      }
      return;
    }

    const playlist =
      state.playlists.find((p) => p.id === playlistId) ??
      state.searchResults?.playlists.find((p) => p.id === playlistId);
    if (!playlist) return;

    if (state.wsConnected && state.soloistLoggedIn && playlist.uri) {
      getWsClient(get, set).play(playlist.uri);
      set({
        isPlaying: true,
        previewTrackId: null,
        previewSnapshot: null,
        previewRemainingSec: null,
      });
      return;
    }

    const firstId =
      state.playlistTracksCache[playlistId]?.[0]?.id ?? playlist.trackIds[0];
    if (firstId) {
      const rest = (
        state.playlistTracksCache[playlistId]?.map((t) => t.id) ??
        playlist.trackIds
      ).slice(1);
      state.playTrack(firstId, rest);
    }
  },

  togglePlayPause: () => {
    const state = get();
    if (state.wsConnected && state.soloistLoggedIn) {
      const client = getWsClient(get, set);
      if (state.isPlaying) {
        client.pause();
      } else {
        client.play();
      }
    }
    set({ isPlaying: !state.isPlaying });
  },

  skipNext: () => {
    clearPreviewTimer();
    const state = get();
    if (state.wsConnected && state.soloistLoggedIn) {
      getWsClient(get, set).skipNext();
      set({
        previewTrackId: null,
        previewSnapshot: null,
        previewRemainingSec: null,
      });
      return;
    }
    if (state.queueIds.length > 0) {
      const [nextId, ...rest] = state.queueIds;
      set({
        currentTrackId: nextId,
        positionMs: 0,
        isPlaying: true,
        previewTrackId: null,
        previewSnapshot: null,
        previewRemainingSec: null,
        queueIds: [...rest, state.currentTrackId],
      });
      return;
    }
    const idx = state.tracks.findIndex((t) => t.id === state.currentTrackId);
    const next = state.tracks[(idx + 1) % state.tracks.length];
    if (next) {
      set({
        currentTrackId: next.id,
        positionMs: 0,
        isPlaying: true,
        previewTrackId: null,
        previewSnapshot: null,
        previewRemainingSec: null,
      });
    }
  },

  skipPrev: () => {
    clearPreviewTimer();
    const state = get();
    if (state.wsConnected && state.soloistLoggedIn) {
      getWsClient(get, set).skipPrev();
      set({
        previewTrackId: null,
        previewSnapshot: null,
        previewRemainingSec: null,
      });
      return;
    }
    if (state.positionMs > 4000) {
      set({ positionMs: 0 });
      return;
    }
    const idx = state.tracks.findIndex((t) => t.id === state.currentTrackId);
    const prev =
      state.tracks[(idx - 1 + state.tracks.length) % state.tracks.length];
    if (prev) {
      set({
        currentTrackId: prev.id,
        positionMs: 0,
        isPlaying: true,
        previewTrackId: null,
        previewSnapshot: null,
        previewRemainingSec: null,
      });
    }
  },

  seekTo: (ms) => {
    const state = get();
    const active =
      state.wsConnected && state.soloistLoggedIn && state.liveTrack
        ? state.liveTrack
        : state.tracks.find((t) => t.id === state.currentTrackId);
    const maxMs = active?.durationMs ?? 200000;
    const clamped = Math.max(0, Math.min(ms, maxMs));
    if (state.wsConnected && state.soloistLoggedIn) {
      getWsClient(get, set).seek(clamped);
    }
    set({ positionMs: clamped });
  },

  tickPlayback: (deltaMs) => {
    const state = get();
    if (!state.isPlaying || (state.wsConnected && state.soloistLoggedIn)) return;
    const track = state.tracks.find((t) => t.id === state.currentTrackId);
    const duration = track?.durationMs ?? 200000;
    const nextPos = state.positionMs + deltaMs;
    if (nextPos >= duration) {
      if (state.repeat === "track") {
        set({ positionMs: 0 });
      } else {
        state.skipNext();
      }
    } else {
      set({ positionMs: nextPos });
    }
  },

  syncPositionFrame: () => {
    const state = get();
    if (!state.wsConnected || !state.soloistLoggedIn || !state.positionAnchor) {
      return;
    }
    const { position_ms, timestamp_ms, speed } = state.positionAnchor;
    if (speed === 0 || !state.isPlaying) {
      if (state.positionMs !== position_ms) set({ positionMs: position_ms });
      return;
    }
    const elapsed = Math.max(0, Date.now() - timestamp_ms) * speed;
    const duration = state.liveTrack?.durationMs ?? 300000;
    set({ positionMs: Math.min(duration, Math.round(position_ms + elapsed)) });
  },

  setVolume: (volume) => {
    const clamped = Math.max(0, Math.min(100, volume));
    const state = get();
    if (state.wsConnected && state.soloistLoggedIn) {
      getWsClient(get, set).setVolume(clamped);
    }
    set({
      volume: clamped,
      isMuted: clamped === 0,
      ...(clamped > 0 ? { preMuteVolume: clamped } : {}),
    });
  },

  toggleMute: () => {
    const state = get();
    const nextMuted = !state.isMuted;
    const targetVol = nextMuted ? 0 : Math.max(20, state.preMuteVolume);
    if (state.wsConnected && state.soloistLoggedIn) {
      getWsClient(get, set).setVolume(targetVol);
    }
    set({
      isMuted: nextMuted,
      volume: targetVol,
    });
  },

  toggleShuffle: () => {
    const state = get();
    const next = !state.shuffle;
    if (state.wsConnected && state.soloistLoggedIn) {
      getWsClient(get, set).setShuffle(next);
    }
    set({ shuffle: next });
  },

  cycleRepeat: () => {
    const state = get();
    const next: RepeatMode =
      state.repeat === "off"
        ? "context"
        : state.repeat === "context"
          ? "track"
          : "off";
    if (state.wsConnected && state.soloistLoggedIn) {
      getWsClient(get, set).setRepeat(next);
    }
    set({ repeat: next });
  },

  addToQueue: (trackId) => {
    const state = get();
    const target =
      state.tracks.find((t) => t.id === trackId) ??
      state.savedTracks.find((t) => t.id === trackId) ??
      state.discoverDeck.find((d) => d.track.id === trackId)?.track;
    if (state.wsConnected && state.soloistLoggedIn && target?.uri) {
      getWsClient(get, set).addToQueue(target.uri);
      getWsClient(get, set).requestQueue(20);
      return;
    }
    set({
      queueIds: [trackId, ...state.queueIds.filter((id) => id !== trackId)],
    });
  },

  togglePreviewTrack: (trackId, forceStart = false) => {
    const state = get();
    if (state.previewTrackId === trackId && !forceStart) {
      state.stopPreview();
      return;
    }

    const targetTrack =
      state.tracks.find((t) => t.id === trackId) ??
      state.savedTracks.find((t) => t.id === trackId) ??
      state.discoverDeck.find((d) => d.track.id === trackId)?.track;
    if (!targetTrack) return;

    clearPreviewTimer();

    const snapshot: PreviewSnapshot = state.previewSnapshot ?? {
      previousTrackId: state.currentTrackId,
      previousPositionMs: state.positionMs,
      wasPlaying: state.isPlaying,
    };

    const chorusStartMs = Math.round(targetTrack.durationMs * 0.3);
    const durationSec = state.settings.previewDurationSec || 18;

    if (state.wsConnected && state.soloistLoggedIn && targetTrack.uri) {
      const client = getWsClient(get, set);
      client.play(targetTrack.uri);
      setTimeout(() => {
        client.seek(chorusStartMs);
      }, 280);
    }

    set({
      previewTrackId: trackId,
      previewSnapshot: snapshot,
      previewRemainingSec: durationSec,
      currentTrackId: trackId,
      positionMs: chorusStartMs,
      isPlaying: true,
    });

    previewCountdownTimer = setInterval(() => {
      const curr = get();
      if (!curr.previewTrackId) {
        clearPreviewTimer();
        return;
      }
      const nextRem = (curr.previewRemainingSec ?? 1) - 1;
      if (nextRem <= 0) {
        clearPreviewTimer();
        curr.stopPreview();
      } else {
        set({ previewRemainingSec: nextRem });
      }
    }, 1000);
  },

  stopPreview: () => {
    clearPreviewTimer();
    const state = get();
    if (!state.previewTrackId) return;
    const snap = state.previewSnapshot;
    const prevTrack = snap?.previousTrackId
      ? state.tracks.find((t) => t.id === snap.previousTrackId)
      : null;

    if (state.wsConnected && state.soloistLoggedIn) {
      const client = getWsClient(get, set);
      if (snap?.wasPlaying && prevTrack?.uri) {
        client.play(prevTrack.uri);
        setTimeout(() => client.seek(snap.previousPositionMs), 280);
      } else {
        client.pause();
      }
    }

    if (snap && snap.previousTrackId) {
      set({
        previewTrackId: null,
        previewSnapshot: null,
        previewRemainingSec: null,
        currentTrackId: snap.previousTrackId,
        positionMs: snap.previousPositionMs,
        isPlaying: snap.wasPlaying,
      });
    } else {
      set({
        previewTrackId: null,
        previewSnapshot: null,
        previewRemainingSec: null,
        isPlaying: false,
      });
    }
  },

  toggleShortcut: ({ kind, targetId }) =>
    set((state) => {
      const userId = state.spotifyLoggedIn ? state.spotifyUser?.id : null;
      const existing = state.shortcuts.find(
        (s) => s.kind === kind && s.targetId === targetId,
      );
      let nextShortcuts: ShortcutItem[];

      if (existing) {
        nextShortcuts = state.shortcuts.filter((s) => s.id !== existing.id);
      } else if (kind === "playlist") {
        const pl = state.playlists.find((p) => p.id === targetId);
        if (!pl) return state;
        nextShortcuts = [
          {
            id: `sc-${Date.now()}`,
            kind: "playlist",
            targetId: pl.id,
            title: pl.title,
            subtitle:
              pl.trackIds.length > 0
                ? `${pl.trackIds.length} parça • ${pl.type === "album" ? "Albüm" : "Liste"}`
                : pl.description,
            coverUrl: pl.coverUrl,
            accentColor: pl.accentColor,
          },
          ...state.shortcuts,
        ];
      } else {
        const trk =
          state.tracks.find((t) => t.id === targetId) ??
          state.savedTracks.find((t) => t.id === targetId);
        if (!trk) return state;
        nextShortcuts = [
          {
            id: `sc-${Date.now()}`,
            kind: "track",
            targetId: trk.id,
            title: trk.title,
            subtitle: `${trk.artist} • Sabit Parça`,
            coverUrl: trk.coverUrl,
            accentColor: trk.accentColor,
          },
          ...state.shortcuts,
        ];
      }

      writeStoredShortcuts(nextShortcuts, userId);
      return { shortcuts: nextShortcuts };
    }),

  moveShortcut: (shortcutId, direction) =>
    set((state) => {
      const idx = state.shortcuts.findIndex((s) => s.id === shortcutId);
      if (idx === -1) return state;
      const targetIdx = direction === "prev" ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= state.shortcuts.length) return state;

      const copy = [...state.shortcuts];
      const [moved] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, moved);

      const userId = state.spotifyLoggedIn ? state.spotifyUser?.id : null;
      writeStoredShortcuts(copy, userId);
      return { shortcuts: copy };
    }),

  removeShortcut: (shortcutId) =>
    set((state) => {
      const next = state.shortcuts.filter((s) => s.id !== shortcutId);
      const userId = state.spotifyLoggedIn ? state.spotifyUser?.id : null;
      writeStoredShortcuts(next, userId);
      return { shortcuts: next };
    }),

  toggleLikeTrack: (trackId) => {
    const state = get();
    const exists = state.likedTrackIds.includes(trackId);
    const targetTrack =
      state.tracks.find((t) => t.id === trackId) ??
      state.savedTracks.find((t) => t.id === trackId) ??
      state.discoverDeck.find((d) => d.track.id === trackId)?.track;

    if (state.spotifyLoggedIn && !trackId.startsWith("trk-")) {
      void (exists
        ? removeTrackFromLibrary(trackId)
        : saveTrackToLibrary(trackId)
      ).catch(() => {});
    }
    set({
      likedTrackIds: exists
        ? state.likedTrackIds.filter((id) => id !== trackId)
        : [trackId, ...state.likedTrackIds],
      savedTracks: exists
        ? state.savedTracks.filter((t) => t.id !== trackId)
        : targetTrack && !state.savedTracks.some((t) => t.id === trackId)
          ? [targetTrack, ...state.savedTracks]
          : state.savedTracks,
    });
  },

  consumeDiscoverCard: (direction) => {
    const state = get();
    const [topCard, ...restDeck] = state.discoverDeck;
    if (!topCard) return;

    const liveExtras = state.liveQueue.filter(
      (lt) => !state.tracks.some((dt) => dt.id === lt.id),
    );
    const pool = [...state.tracks, ...liveExtras];
    const nextTrack =
      pool[state.discoverPoolCursor % pool.length] ?? topCard.track;

    const updatedDeck =
      restDeck.length < 10
        ? [...restDeck, makeDeckEntry(nextTrack)]
        : restDeck;

    if (direction === "like") {
      if (state.spotifyLoggedIn && !topCard.track.id.startsWith("trk-")) {
        void saveTrackToLibrary(topCard.track.id).catch(() => {});
      }
      set({
        discoverDeck: updatedDeck,
        discoverPoolCursor: state.discoverPoolCursor + 1,
        likedTrackIds: state.likedTrackIds.includes(topCard.track.id)
          ? state.likedTrackIds
          : [topCard.track.id, ...state.likedTrackIds],
        savedTracks: state.savedTracks.some((t) => t.id === topCard.track.id)
          ? state.savedTracks
          : [topCard.track, ...state.savedTracks],
      });
    } else {
      set({
        discoverDeck: updatedDeck,
        discoverPoolCursor: state.discoverPoolCursor + 1,
        dismissedDiscoverIds: state.dismissedDiscoverIds.includes(
          topCard.track.id,
        )
          ? state.dismissedDiscoverIds
          : [...state.dismissedDiscoverIds, topCard.track.id],
      });
    }

    // Trigger background hybrid discovery fetch when user is logged in and deck gets stale
    if (
      get().spotifyLoggedIn &&
      get().discoverPoolCursor % 6 === 4 &&
      !get().discoverLoading
    ) {
      void get().fetchMoreDiscoverTracks(false);
    }
  },

  fetchMoreDiscoverTracks: async (replaceDeck = false) => {
    const state = get();
    if (!state.spotifyLoggedIn || state.discoverLoading) return;

    set({ discoverLoading: true });
    try {
      const exclude = new Set<string>([
        ...state.likedTrackIds,
        ...state.dismissedDiscoverIds,
        ...(replaceDeck ? [] : state.discoverDeck.map((d) => d.track.id)),
      ]);

      const batch = await fetchHybridDiscoverBatch(exclude, 10);
      const liveExtras = get().liveQueue.filter((t) => !exclude.has(t.id));
      const combined = mergeTracksUnique(liveExtras, batch).slice(0, 10);

      if (combined.length > 0) {
        set((s) => ({
          tracks: mergeTracksUnique(s.tracks, combined),
          discoverDeck: replaceDeck
            ? combined.map(makeDeckEntry)
            : [...s.discoverDeck.slice(0, 4), ...combined.map(makeDeckEntry)],
          discoverSourceLabel:
            liveExtras.length > 0
              ? "Autoplay + Web API Hibrit"
              : "Spotify Algoritma Keşfi",
        }));
      }
    } catch {
      // Keep existing deck silently
    } finally {
      set({ discoverLoading: false });
    }
  },

  resetDiscoverDeck: () => {
    const state = get();
    if (state.spotifyLoggedIn) {
      void state.fetchMoreDiscoverTracks(true);
      return;
    }
    set({
      discoverDeck: DEMO_DISCOVER_TRACKS.map(makeDeckEntry),
      discoverPoolCursor: 0,
      dismissedDiscoverIds: [],
      discoverSourceLabel: "Demo Deste",
    });
  },

  initSoloistOnBoot: async () => {
    if (soloistBootDone || !isTauriRuntime()) return;
    soloistBootDone = true;
    void syncCloseToTray(get().settings.closeToTray);
    try {
      const [cfg, status] = await Promise.all([
        soloistIpc.getConfig(),
        soloistIpc.getStatus(),
      ]);
      set((state) => ({
        soloistConfig: cfg,
        soloistStatus: status,
        settings: { ...state.settings, soloistAutoUpdate: cfg.auto_update },
      }));

      if (status.running && status.ws_url) {
        get().connectSoloistWs(status.ws_url);
      } else if (cfg.has_api_key) {
        await get().startSoloistEngine();
      }
    } catch (err) {
      set({
        soloistMessage: getErrorMessage(
          err,
          "Soloist başlatma kontrolü başarısız.",
        ),
      });
    }
  },

  refreshSoloistStatus: async () => {
    if (!isTauriRuntime()) return;
    try {
      const [cfg, status] = await Promise.all([
        soloistIpc.getConfig(),
        soloistIpc.getStatus(),
      ]);
      set({ soloistConfig: cfg, soloistStatus: status });
      if (status.running && status.ws_url && !get().wsConnected) {
        get().connectSoloistWs(status.ws_url);
      }
    } catch (err) {
      set({
        soloistMessage: getErrorMessage(err, "Durum bilgisi alınamadı."),
      });
    }
  },

  saveSoloistSettings: async ({ apiKey, deviceName, autoUpdate }) => {
    if (!isTauriRuntime()) return;
    set({ soloistBusy: true, soloistMessage: null });
    try {
      const cfg = await soloistIpc.saveConfig({
        apiKey,
        deviceName,
        autoUpdate,
      });
      set((state) => ({
        soloistConfig: cfg,
        soloistMessage: "Soloist ayarları kaydedildi.",
        settings: { ...state.settings, soloistAutoUpdate: cfg.auto_update },
      }));
      await get().refreshSoloistStatus();
    } catch (err) {
      set({
        soloistMessage: getErrorMessage(err, "Ayarlar kaydedilemedi."),
      });
    } finally {
      set({ soloistBusy: false });
    }
  },

  checkSoloistUpdate: async (force = false) => {
    if (!isTauriRuntime()) return;
    set({
      soloistBusy: true,
      soloistMessage: "Spotify CDN üzerinden güncelleme kontrol ediliyor...",
    });
    try {
      const res = await soloistIpc.checkAndUpdate(force);
      set({ soloistMessage: res.message });
      await get().refreshSoloistStatus();
    } catch (err) {
      set({
        soloistMessage: getErrorMessage(err, "Güncelleme başarısız."),
      });
    } finally {
      set({ soloistBusy: false });
    }
  },

  startSoloistEngine: async () => {
    if (!isTauriRuntime()) return;
    set({
      soloistBusy: true,
      soloistMessage: "Soloist motoru hazırlanıyor ve başlatılıyor...",
    });
    try {
      const status = await soloistIpc.start();
      set({
        soloistStatus: status,
        soloistMessage: status.ws_url
          ? "Soloist çalışıyor, WebSocket bağlanıyor..."
          : "Soloist başlatıldı.",
      });
      if (status.ws_url) {
        get().connectSoloistWs(status.ws_url);
      }
    } catch (err) {
      set({
        soloistMessage: getErrorMessage(err, "Soloist başlatılamadı."),
      });
    } finally {
      set({ soloistBusy: false });
    }
  },

  stopSoloistEngine: async () => {
    if (!isTauriRuntime()) return;
    set({ soloistBusy: true });
    try {
      get().disconnectSoloistWs();
      const status = await soloistIpc.stop();
      set({
        soloistStatus: status,
        soloistMessage: "Soloist motoru durduruldu.",
      });
    } catch (err) {
      set({
        soloistMessage: getErrorMessage(err, "Soloist durdurulamadı."),
      });
    } finally {
      set({ soloistBusy: false });
    }
  },

  connectSoloistWs: (wsUrl) => {
    getWsClient(get, set).connect(wsUrl);
  },

  disconnectSoloistWs: () => {
    wsClientSingleton?.disconnect();
    set({
      wsConnected: false,
      soloistLoggedIn: false,
      soloistDeviceActive: false,
      positionAnchor: null,
    });
  },

  loadLyricsConfig: async () => {
    try {
      const cfg = await lyricsIpc.getConfig();
      set((state) => ({
        lyricsConfig: cfg,
        settings: { ...state.settings, preferSpicyLyrics: cfg.prefer_spicy },
      }));
    } catch {
      // ignore
    }
  },

  saveLyricsConfig: async ({ spicyApiKey, clearKey, preferSpicy }) => {
    try {
      const cfg = await lyricsIpc.saveConfig({
        spicyApiKey,
        clearKey,
        preferSpicy,
      });
      set((state) => {
        const nextSettings = { ...state.settings, preferSpicyLyrics: cfg.prefer_spicy };
        writeStoredSettings(nextSettings);
        return {
          lyricsConfig: cfg,
          settings: nextSettings,
        };
      });
      const st = get();
      const activeTrack =
        (st.wsConnected && st.soloistLoggedIn && st.liveTrack && !st.previewTrackId
          ? st.liveTrack
          : st.tracks.find((t) => t.id === st.currentTrackId)) ?? null;
      if (activeTrack) {
        void st.fetchLyricsForTrack(activeTrack, true);
      }
    } catch {
      // ignore
    }
  },

  fetchLyricsForTrack: async (track, forceRefresh = false) => {
    set({ lyricsLoading: true });
    try {
      const payload = await lyricsIpc.fetchLyrics({
        trackId: track.id,
        title: track.title,
        artist: track.artist,
        album: track.album,
        durationMs: track.durationMs,
        forceRefresh,
      });
      const latest = get();
      const currentActive =
        latest.wsConnected &&
        latest.soloistLoggedIn &&
        latest.liveTrack &&
        !latest.previewTrackId
          ? latest.liveTrack.id
          : latest.currentTrackId;
      if (currentActive === track.id) {
        set({ activeLyrics: payload });
      }
    } catch {
      // ignore transient error
    } finally {
      set({ lyricsLoading: false });
    }
  },

  playArtistTopTracks: async (artist) => {
    const state = get();
    if (!state.spotifyLoggedIn) {
      const matching = state.tracks.filter((t) =>
        t.artist.toLowerCase().includes(artist.name.toLowerCase()),
      );
      const list = matching.length > 0 ? matching : state.tracks;
      if (list[0]) {
        state.playTrack(
          list[0].id,
          list.slice(1).map((t) => t.id),
        );
      }
      return;
    }

    try {
      const artistTracks = await fetchArtistTopTracks(artist.id, artist.name);
      if (artistTracks.length > 0) {
        set((s) => ({
          tracks: mergeTracksUnique(s.tracks, artistTracks),
        }));
        get().playTrack(
          artistTracks[0].id,
          artistTracks.slice(1).map((t) => t.id),
        );
      }
    } catch {
      // ignore
    }
  },

  updateSettings: (patch) => {
    set((state) => {
      const next = { ...state.settings, ...patch };
      writeStoredSettings(next);
      return { settings: next };
    });
    if (patch.closeToTray !== undefined) {
      void syncCloseToTray(patch.closeToTray);
    }
  },
}));

export function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec.toString().padStart(2, "0")}`;
}
