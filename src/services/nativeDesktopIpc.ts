import { isTauriRuntime } from "@/services/soloistBridge";
import type { DiscordStatusPublic, WindowMaterial } from "@/types/music";

async function invokeTauri<T>(
  cmd: string,
  args?: Record<string, unknown>,
): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

export const nativeDesktopIpc = {
  setWindowMaterial: async (material: WindowMaterial): Promise<void> => {
    if (!isTauriRuntime()) return;
    await invokeTauri<void>("set_window_material", { material });
  },

  updateSmtcMetadata: async (params: {
    title: string;
    artist: string;
    album: string;
    coverUrl: string;
    isPlaying: boolean;
  }): Promise<void> => {
    if (!isTauriRuntime()) return;
    await invokeTauri<void>("smtc_update_metadata", {
      title: params.title,
      artist: params.artist,
      album: params.album,
      coverUrl: params.coverUrl,
      isPlaying: params.isPlaying,
    });
  },

  getDiscordStatus: async (): Promise<DiscordStatusPublic> => {
    if (!isTauriRuntime()) {
      return {
        enabled: false,
        client_id: "",
        connected: false,
        status_text: "Tarayıcı önizlemesi",
      };
    }
    return invokeTauri<DiscordStatusPublic>("discord_get_status");
  },

  saveDiscordConfig: async (params: {
    enabled: boolean;
    clientId: string;
  }): Promise<DiscordStatusPublic> => {
    if (!isTauriRuntime()) {
      return {
        enabled: params.enabled,
        client_id: params.clientId,
        connected: false,
        status_text: "Tarayıcı önizlemesi",
      };
    }
    return invokeTauri<DiscordStatusPublic>("discord_save_config", {
      enabled: params.enabled,
      clientId: params.clientId,
    });
  },

  updateDiscordPresence: async (params: {
    title: string;
    artist: string;
    album: string;
    coverUrl: string;
    isPlaying: boolean;
    positionMs: number;
    durationMs: number;
  }): Promise<void> => {
    if (!isTauriRuntime()) return;
    await invokeTauri<void>("discord_update_presence", {
      title: params.title,
      artist: params.artist,
      album: params.album,
      coverUrl: params.coverUrl,
      isPlaying: params.isPlaying,
      positionMs: Math.max(0, Math.round(params.positionMs)),
      durationMs: Math.max(0, Math.round(params.durationMs)),
    });
  },
};
