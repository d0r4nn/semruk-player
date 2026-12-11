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

export type LyricsProvider = "spicy" | "lrclib" | "lyrics_ovh" | "none";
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
}

export interface PreviewSnapshot {
  previousTrackId: string | null;
  previousPositionMs: number;
  wasPlaying: boolean;
}
