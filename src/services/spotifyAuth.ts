import { isTauriRuntime } from "@/services/soloistBridge";

export const SPOTIFY_REDIRECT_URI = "http://127.0.0.1:8888/callback";

export const SPOTIFY_SCOPES = [
  "user-read-private",
  "user-read-email",
  "user-library-read",
  "user-library-modify",
  "playlist-read-private",
  "playlist-read-collaborative",
  "playlist-modify-public",
  "playlist-modify-private",
  "user-top-read",
  "user-read-recently-played",
  "user-follow-read",
  "user-read-playback-state",
  "user-modify-playback-state",
].join(" ");

export interface SpotifySession {
  logged_in: boolean;
  client_id: string;
  access_token: string | null;
  expires_at: number | null;
  redirect_uri: string;
}

async function invokeTauri<T>(
  cmd: string,
  args?: Record<string, unknown>,
): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function randomBase64Url(lengthBytes: number): string {
  const arr = new Uint8Array(lengthBytes);
  crypto.getRandomValues(arr);
  return base64UrlEncode(arr);
}

export async function generatePkcePair(): Promise<{
  codeVerifier: string;
  codeChallenge: string;
  state: string;
}> {
  const codeVerifier = randomBase64Url(64);
  const state = randomBase64Url(24);
  const encoded = new TextEncoder().encode(codeVerifier);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  const codeChallenge = base64UrlEncode(new Uint8Array(digest));
  return { codeVerifier, codeChallenge, state };
}

export const spotifyAuthIpc = {
  getSession: async (): Promise<SpotifySession | null> => {
    if (!isTauriRuntime()) return null;
    return invokeTauri<SpotifySession>("spotify_get_session");
  },
  saveClientId: async (clientId: string): Promise<SpotifySession> => {
    return invokeTauri<SpotifySession>("spotify_save_client_id", {
      clientId,
    });
  },
  loginWithOAuth: async (clientId: string): Promise<SpotifySession> => {
    const { codeVerifier, codeChallenge, state } = await generatePkcePair();
    return invokeTauri<SpotifySession>("spotify_oauth_login", {
      clientId,
      codeVerifier,
      codeChallenge,
      state,
      scope: SPOTIFY_SCOPES,
    });
  },
  refreshToken: async (): Promise<SpotifySession> => {
    return invokeTauri<SpotifySession>("spotify_refresh_token");
  },
  logout: async (): Promise<SpotifySession> => {
    return invokeTauri<SpotifySession>("spotify_logout");
  },
};
