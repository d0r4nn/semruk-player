import { isTauriRuntime } from "@/services/soloistBridge";

export interface FloatingLyricsSyncPayload {
  title: string;
  artist: string;
  currentLine: string;
  nextLine: string;
  isPlaying: boolean;
  accentRgb: string;
}

async function invokeTauri<T>(
  cmd: string,
  args?: Record<string, unknown>,
): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

export const floatingLyricsIpc = {
  toggle: async (): Promise<boolean> => {
    if (!isTauriRuntime()) return false;
    return invokeTauri<boolean>("toggle_floating_lyrics");
  },

  setClickThrough: async (ignore: boolean): Promise<void> => {
    if (!isTauriRuntime()) return;
    await invokeTauri<void>("set_floating_lyrics_click_through", { ignore });
  },

  isOpen: async (): Promise<boolean> => {
    if (!isTauriRuntime()) return false;
    return invokeTauri<boolean>("is_floating_lyrics_open");
  },

  broadcastSync: async (payload: FloatingLyricsSyncPayload): Promise<void> => {
    if (!isTauriRuntime()) return;
    try {
      const { emit } = await import("@tauri-apps/api/event");
      await emit("semruk://lyrics-overlay-sync", payload);
    } catch {
      // ignore if window is not ready
    }
  },
};
