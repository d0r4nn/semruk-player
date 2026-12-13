export type PageId = "home" | "library" | "discover" | "now-playing" | "settings";

export type ThemeId = "obsidian-glass" | "editorial-luxury";

export type PlaylistViewMode = "list" | "cards";

export type RepeatMode = "off" | "context" | "track";

export interface Track {
  id: string;
  uri: string;
  title: string;
  artist: string;
  album: string;
  durationMs: number;
  coverUrl: string;
  accentColor: string;
  genre?: string;
  bpm?: number;
}

export interface ArtistItem {
  id: string;
  uri: string;
  name: string;
  imageUrl: string;
  genres: string[];
  followers?: number;
}

export interface LyricsSyllable {
  text: string;
  startMs: number;
  endMs: number;
  isPartOfWord?: boolean;
}

export interface LyricsLine {
  startMs: number;
  endMs: number;
  text: string;
  words?: LyricsSyllable[];
  isOppositeAligned?: boolean;
  isInstrumental?: boolean;
}

export type LyricsProvider = "spicy" | "karalyr" | "lrclib" | "lyrics_ovh" | "none";
export type VinylStyle = "classic-black" | "album-tinted";
export type WindowMaterial = "solid" | "mica" | "acrylic";
export type ArtistHeroStyle = "cinematic" | "editorial";

export interface ArtistLink {
  label: string;
  url: string;
}

export interface ArtistDossier {
  artistName: string;
  bio?: string;
  description?: string;
  wikiUrl?: string;
  wikiImageUrl?: string;
  origin?: string;
  activeYears?: string;
  artistType?: string;
  links: ArtistLink[];
  cached: boolean;
}

export interface ReleaseRadarItem {
  id: string;
  uri: string;
  name: string;
  artistName: string;
  artistId?: string;
  coverUrl: string;
  releaseDate: string;
  albumType: string;
}

export type SleepTimerMode = "off" | "track_end" | "minutes";

export interface SpotifyDevice {
  id: string;
  name: string;
  type: string;
  isActive: boolean;
  volumePercent: number | null;
  isRestricted: boolean;
}

export interface DiscordStatusPublic {
  enabled: boolean;
  client_id: string;
  connected: boolean;
  status_text: string;
}

export interface TrackCredits {
  title: string;
  artist: string;
  album: string;
  releaseDate?: string;
  label?: string;
  producers: string[];
  writers: string[];
  country?: string;
  artistBio?: string;
  artistSummaryUrl?: string;
  cached: boolean;
}
export type LyricsSyncType =
  | "syllable"
  | "line"
  | "unsynced"
  | "instrumental"
  | "none";

export interface LyricsPayload {
  trackId: string;
  provider: LyricsProvider;
  syncType: LyricsSyncType;
  lines: LyricsLine[];
  plainText?: string;
  cached: boolean;
  errorNote?: string;
}

export interface LyricsConfigPublic {
  has_spicy_key: boolean;
  spicy_key_preview: string | null;
  prefer_spicy: boolean;
}

export interface Playlist {
  id: string;
  uri: string;
  title: string;
  description: string;
  owner: string;
  coverUrl: string;
  accentColor: string;
  type: "playlist" | "album";
  trackIds: string[];
  releaseDate?: string;
  albumType?: string;
  totalTracks?: number;
}

export interface ShortcutItem {
  id: string;
  kind: "playlist" | "track";
  targetId: string;
  title: string;
  subtitle: string;
  coverUrl: string;
  accentColor: string;
}

export interface AppSettings {
  discoverAutoPreview: boolean;
  defaultPlaylistViewMode: PlaylistViewMode;
  soloistAutoUpdate: boolean;
  reducedMotion: boolean;
  previewDurationSec: number;
  closeToTray: boolean;
  theme: ThemeId;
  dynamicAmbientBackdrop: boolean;
  preferSpicyLyrics: boolean;
  liquidSeekBar: boolean;
  vinylStyle: VinylStyle;
  windowMaterial: WindowMaterial;
  artistHeroStyle: ArtistHeroStyle;
  scratchVolume: number;
}

export interface PreviewSnapshot {
  previousTrackId: string | null;
  previousPositionMs: number;
  wasPlaying: boolean;
}
