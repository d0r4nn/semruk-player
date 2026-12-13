import { isTauriRuntime } from "@/services/soloistBridge";
import type { ArtistDossier, TrackCredits } from "@/types/music";

async function invokeTauri<T>(
  cmd: string,
  args?: Record<string, unknown>,
): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

export const creditsIpc = {
  fetchCredits: async (params: {
    title: string;
    artist: string;
    album: string;
  }): Promise<TrackCredits> => {
    if (!isTauriRuntime()) {
      return {
        title: params.title,
        artist: params.artist,
        album: params.album,
        producers: [],
        writers: [],
        cached: false,
      };
    }
    return invokeTauri<TrackCredits>("fetch_track_credits", {
      title: params.title,
      artist: params.artist,
      album: params.album,
    });
  },

  fetchArtistDossier: async (artistName: string): Promise<ArtistDossier> => {
    if (!isTauriRuntime()) {
      return {
        artistName,
        links: [],
        cached: false,
      };
    }
    return invokeTauri<ArtistDossier>("fetch_artist_dossier", {
      artistName,
    });
  },
};
