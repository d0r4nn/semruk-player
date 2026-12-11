import { isTauriRuntime } from "@/services/soloistBridge";
import type {
  LyricsConfigPublic,
  LyricsLine,
  LyricsPayload,
} from "@/types/music";

async function invokeTauri<T>(
  cmd: string,
  args?: Record<string, unknown>,
): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

function parseLrcBrowser(lrc: string): LyricsLine[] {
  const parsed: Array<{ startMs: number; text: string }> = [];
  for (const raw of lrc.split(/\r?\n/)) {
    let cursor = raw.trim();
    const times: number[] = [];
    while (cursor.startsWith("[")) {
      const closeIdx = cursor.indexOf("]");
      if (closeIdx === -1) break;
      const tag = cursor.slice(1, closeIdx);
      const colonIdx = tag.indexOf(":");
      if (colonIdx === -1) {
        cursor = "";
        break;
      }
      const mins = Number(tag.slice(0, colonIdx));
      const secs = Number(tag.slice(colonIdx + 1));
      if (!Number.isFinite(mins) || !Number.isFinite(secs)) {
        cursor = "";
        break;
      }
      times.push(Math.round((mins * 60 + secs) * 1000));
      cursor = cursor.slice(closeIdx + 1).trimStart();
    }
    if (times.length > 0) {
      for (const ts of times) {
        parsed.push({ startMs: ts, text: cursor.trim() });
      }
    }
  }
  parsed.sort((a, b) => a.startMs - b.startMs);
  return parsed.map((item, idx) => {
    const nextStart =
      idx + 1 < parsed.length ? parsed[idx + 1].startMs : item.startMs + 5000;
    const isInst = item.text.length === 0;
    return {
      startMs: item.startMs,
      endMs: Math.max(nextStart, item.startMs + 300),
      text: isInst ? "•••" : item.text,
      isInstrumental: isInst || undefined,
    };
  });
}

async function fetchBrowserLyricsFallback(params: {
  trackId: string;
  title: string;
  artist: string;
  album: string;
  durationMs: number;
}): Promise<LyricsPayload> {
  try {
    const url = new URL("https://lrclib.net/api/get");
    url.searchParams.set("track_name", params.title);
    url.searchParams.set(
      "artist_name",
      params.artist.split(",")[0]?.trim() || params.artist,
    );
    if (params.album) url.searchParams.set("album_name", params.album);
    url.searchParams.set(
      "duration",
      String(Math.max(1, Math.round(params.durationMs / 1000))),
    );

    const resp = await fetch(url.toString());
    if (!resp.ok) {
      return {
        trackId: params.trackId,
        provider: "none",
        syncType: "none",
        lines: [],
        cached: false,
      };
    }
    const data = (await resp.json()) as {
      instrumental?: boolean;
      syncedLyrics?: string;
      plainLyrics?: string;
    };
    if (data.instrumental) {
      return {
        trackId: params.trackId,
        provider: "lrclib",
        syncType: "instrumental",
        lines: [],
        cached: false,
      };
    }
    if (data.syncedLyrics?.trim()) {
      const lines = parseLrcBrowser(data.syncedLyrics);
      if (lines.length > 0) {
        return {
          trackId: params.trackId,
          provider: "lrclib",
          syncType: "line",
          lines,
          plainText: data.plainLyrics,
          cached: false,
        };
      }
    }
    if (data.plainLyrics?.trim()) {
      const lines: LyricsLine[] = data.plainLyrics
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((text) => ({ startMs: 0, endMs: 0, text }));
      return {
        trackId: params.trackId,
        provider: "lrclib",
        syncType: "unsynced",
        lines,
        plainText: data.plainLyrics,
        cached: false,
      };
    }
  } catch {
    // ignore browser preview network error
  }

  return {
    trackId: params.trackId,
    provider: "none",
    syncType: "none",
    lines: [],
    cached: false,
  };
}

export const lyricsIpc = {
  getConfig: async (): Promise<LyricsConfigPublic> => {
    if (!isTauriRuntime()) {
      return {
        has_spicy_key: false,
        spicy_key_preview: null,
        prefer_spicy: true,
      };
    }
    return invokeTauri<LyricsConfigPublic>("lyrics_get_config");
  },

  saveConfig: async (params: {
    spicyApiKey?: string;
    clearKey?: boolean;
    preferSpicy: boolean;
  }): Promise<LyricsConfigPublic> => {
    if (!isTauriRuntime()) {
      return {
        has_spicy_key: Boolean(params.spicyApiKey && !params.clearKey),
        spicy_key_preview: params.spicyApiKey ? "sk_••••" : null,
        prefer_spicy: params.preferSpicy,
      };
    }
    return invokeTauri<LyricsConfigPublic>("lyrics_save_config", {
      spicyApiKey: params.spicyApiKey ?? null,
      clearKey: params.clearKey ?? null,
      preferSpicy: params.preferSpicy,
    });
  },

  clearCache: async (): Promise<number> => {
    if (!isTauriRuntime()) return 0;
    return invokeTauri<number>("lyrics_clear_cache");
  },

  fetchLyrics: async (params: {
    trackId: string;
    title: string;
    artist: string;
    album: string;
    durationMs: number;
    forceRefresh?: boolean;
  }): Promise<LyricsPayload> => {
    if (!isTauriRuntime()) {
      return fetchBrowserLyricsFallback(params);
    }
    return invokeTauri<LyricsPayload>("lyrics_fetch", {
      trackId: params.trackId,
      title: params.title,
      artist: params.artist,
      album: params.album,
      durationMs: Math.max(1000, Math.round(params.durationMs)),
      forceRefresh: params.forceRefresh ?? false,
    });
  },
};
