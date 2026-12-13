import type { Track } from "../types/music";

const STORAGE_KEY = "semruk_listening_stats_v1";
const MAX_EVENTS = 1500;

export interface ListeningEvent {
  trackId: string;
  title: string;
  artist: string;
  album: string;
  coverUrl: string;
  durationMs: number;
  playedAt: number; // epoch ms
}

export type PulseRange = "today" | "week" | "all";

export interface PulseRankedItem {
  key: string;
  title: string;
  subtitle: string;
  coverUrl: string;
  count: number;
  minutes: number;
}

export interface PulseSummary {
  totalPlays: number;
  totalMinutes: number;
  uniqueTracks: number;
  uniqueArtists: number;
  topTracks: PulseRankedItem[];
  topArtists: PulseRankedItem[];
  hourlyCounts: number[]; // length 24
  peakHour: number | null;
}

function readRawEvents(): ListeningEvent[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ListeningEvent =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as ListeningEvent).trackId === "string" &&
        typeof (item as ListeningEvent).playedAt === "number",
    );
  } catch {
    return [];
  }
}

function writeRawEvents(events: ListeningEvent[]): void {
  try {
    const trimmed =
      events.length > MAX_EVENTS ? events.slice(events.length - MAX_EVENTS) : events;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // localStorage quota full or disabled; fail silently
  }
}

export function getListeningEvents(): ListeningEvent[] {
  return readRawEvents();
}

export function clearListeningEvents(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function recordListeningEvent(track: Track): void {
  if (!track?.id) return;
  const events = readRawEvents();
  const now = Date.now();
  const last = events[events.length - 1];
  // Guard against double-logging the same track within 12 seconds
  if (last && last.trackId === track.id && now - last.playedAt < 12_000) {
    return;
  }

  events.push({
    trackId: track.id,
    title: track.title,
    artist: track.artist,
    album: track.album,
    coverUrl: track.coverUrl,
    durationMs: track.durationMs || 180_000,
    playedAt: now,
  });

  writeRawEvents(events);
}

export function computePulseSummary(range: PulseRange): PulseSummary {
  const allEvents = readRawEvents();
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  const weekCutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;

  const filtered = allEvents.filter((ev) => {
    if (range === "today") return ev.playedAt >= startOfToday;
    if (range === "week") return ev.playedAt >= weekCutoff;
    return true;
  });

  const trackMap = new Map<string, PulseRankedItem>();
  const artistMap = new Map<string, PulseRankedItem>();
  const hourlyCounts = new Array<number>(24).fill(0);
  let totalMs = 0;

  for (const ev of filtered) {
    const ms = Math.max(30_000, ev.durationMs || 180_000);
    totalMs += ms;
    const mins = ms / 60_000;

    const hour = new Date(ev.playedAt).getHours();
    if (hour >= 0 && hour < 24) {
      hourlyCounts[hour] += 1;
    }

    const existingTrack = trackMap.get(ev.trackId);
    if (existingTrack) {
      existingTrack.count += 1;
      existingTrack.minutes += mins;
    } else {
      trackMap.set(ev.trackId, {
        key: ev.trackId,
        title: ev.title,
        subtitle: ev.artist,
        coverUrl: ev.coverUrl,
        count: 1,
        minutes: mins,
      });
    }

    const primaryArtist = ev.artist.split(",")[0]?.trim() || ev.artist;
    const existingArtist = artistMap.get(primaryArtist.toLowerCase());
    if (existingArtist) {
      existingArtist.count += 1;
      existingArtist.minutes += mins;
      if (!existingArtist.coverUrl && ev.coverUrl) {
        existingArtist.coverUrl = ev.coverUrl;
      }
    } else {
      artistMap.set(primaryArtist.toLowerCase(), {
        key: primaryArtist.toLowerCase(),
        title: primaryArtist,
        subtitle: ev.album || "Sanatçı",
        coverUrl: ev.coverUrl,
        count: 1,
        minutes: mins,
      });
    }
  }

  const topTracks = [...trackMap.values()]
    .sort((a, b) => b.count - a.count || b.minutes - a.minutes)
    .slice(0, 5)
    .map((item) => ({ ...item, minutes: Math.round(item.minutes) }));

  const topArtists = [...artistMap.values()]
    .sort((a, b) => b.count - a.count || b.minutes - a.minutes)
    .slice(0, 5)
    .map((item) => ({ ...item, minutes: Math.round(item.minutes) }));

  let peakHour: number | null = null;
  let peakCount = 0;
  for (let h = 0; h < 24; h += 1) {
    if (hourlyCounts[h] > peakCount) {
      peakCount = hourlyCounts[h];
      peakHour = h;
    }
  }

  return {
    totalPlays: filtered.length,
    totalMinutes: Math.round(totalMs / 60_000),
    uniqueTracks: trackMap.size,
    uniqueArtists: artistMap.size,
    topTracks,
    topArtists,
    hourlyCounts,
    peakHour,
  };
}
