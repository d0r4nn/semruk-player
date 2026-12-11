import type { RepeatMode, Track } from "@/types/music";

export interface PublicSoloistConfig {
  has_api_key: boolean;
  api_key_preview: string;
  device_name: string;
  auto_update: boolean;
}

export interface SoloistStatus {
  installed: boolean;
  running: boolean;
  expired: boolean;
  version: string | null;
  etag: string | null;
  ws_url: string | null;
  device_name: string;
  has_api_key: boolean;
  last_error: string | null;
}

export interface SoloistUpdateResult {
  updated: boolean;
  version: string | null;
  etag: string | null;
  message: string;
}

export interface SoloistCover {
  url: string;
  size?: string;
}

export interface SoloistEntity {
  uri: string;
  entity_type?: string;
  decorations?: {
    identity?: { name?: string };
    visual_identity?: { cover?: SoloistCover[] };
    parent?: {
      entity?: {
        uri?: string;
        entity_type?: string;
        decorations?: { identity?: { name?: string } };
      };
    };
    creators?: Array<{
      entity?: {
        uri?: string;
        entity_type?: string;
        decorations?: { identity?: { name?: string } };
      };
    }>;
    playback?: {
      duration_ms?: number;
      content_ratings?: string[];
    };
  };
}

export interface SoloistPosition {
  position_ms: number;
  timestamp_ms: number;
  speed: number;
}

export interface SoloistPlaybackOptions {
  shuffle?: boolean;
  repeat?: RepeatMode;
  playback_speed?: number;
}

export interface SoloistAuthStateEvent {
  type: "auth_state";
  logged_in: boolean;
  is_active: boolean;
  device_name: string;
}

export interface SoloistPlaybackStateEvent {
  type: "playback_state";
  status: "idle" | "playing" | "paused" | "buffering";
  item?: SoloistEntity;
  context?: SoloistEntity;
  position?: SoloistPosition;
  volume?: number;
  is_active?: boolean;
  options?: SoloistPlaybackOptions;
}

export interface SoloistQueueEntry {
  uid: string;
  source?: string;
  item: SoloistEntity;
}

export interface SoloistQueueChangedEvent {
  type: "queue_changed";
  previous?: SoloistQueueEntry[];
  upcoming?: SoloistQueueEntry[];
}

export type SoloistWsEvent =
  | SoloistAuthStateEvent
  | SoloistPlaybackStateEvent
  | { type: "track_changed"; item: SoloistEntity }
  | { type: "playback_changed"; status: "idle" | "playing" | "paused" | "buffering" }
  | { type: "volume_changed"; volume: number }
  | { type: "device_changed"; is_active: boolean; device_name: string }
  | { type: "options_changed"; options: SoloistPlaybackOptions }
  | { type: "position_sync"; position: SoloistPosition }
  | SoloistQueueChangedEvent
  | { type: "command_result"; command: string }
  | { type: "error"; message: string };

export function soloistEntityToTrack(entity?: SoloistEntity | null): Track | null {
  if (!entity || !entity.uri) return null;
  const title = entity.decorations?.identity?.name?.trim() || "Bilinmeyen Parça";
  const artists =
    entity.decorations?.creators
      ?.map((c) => c.entity?.decorations?.identity?.name?.trim())
      .filter((n): n is string => Boolean(n))
      .join(", ") || "Spotify Sanatçısı";
  const album =
    entity.decorations?.parent?.entity?.decorations?.identity?.name?.trim() ||
    "Spotify";
  const covers = entity.decorations?.visual_identity?.cover ?? [];
  const preferred =
    covers.find((c) => c.size === "large") ??
    covers.find((c) => c.size === "xlarge") ??
    covers.find((c) => c.size === "default") ??
    covers[0];

  const id = entity.uri.split(":").pop() || entity.uri;

  return {
    id,
    uri: entity.uri,
    title,
    artist: artists,
    album,
    durationMs: entity.decorations?.playback?.duration_ms ?? 200000,
    coverUrl: preferred?.url ?? "",
    accentColor: "#F2F0EA",
  };
}
