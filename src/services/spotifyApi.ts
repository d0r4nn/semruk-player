import { spotifyAuthIpc } from "@/services/spotifyAuth";
import type { ArtistItem, Playlist, Track } from "@/types/music";

const SPOTIFY_API_BASE = "https://api.spotify.com/v1";

function makeFallbackCover(label: string): string {
  const initial = (label.trim().charAt(0) || "S").toLocaleUpperCase("tr-TR");
  const safeChar = initial
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256"><rect width="256" height="256" fill="#222222"/><text x="128" y="128" dominant-baseline="central" text-anchor="middle" font-family="Inter Tight, sans-serif" font-size="96" font-weight="700" fill="#8A8882">${safeChar}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

interface RawImage {
  url: string;
  width?: number | null;
  height?: number | null;
}

interface RawArtist {
  id?: string;
  uri?: string;
  name?: string;
  images?: RawImage[];
  genres?: string[];
  followers?: { total?: number };
}

interface RawTrack {
  id?: string;
  uri?: string;
  name?: string;
  duration_ms?: number;
  artists?: RawArtist[];
  album?: {
    id?: string;
    name?: string;
    images?: RawImage[];
  };
}

interface RawPlaylist {
  id: string;
  uri?: string;
  name?: string;
  description?: string;
  owner?: { display_name?: string };
  images?: RawImage[];
  tracks?: { total?: number };
  items?: { total?: number };
}

interface RawAlbum {
  id: string;
  uri?: string;
  name?: string;
  artists?: RawArtist[];
  images?: RawImage[];
  total_tracks?: number;
}

export interface SpotifyUserProfile {
  id: string;
  displayName: string;
  email?: string;
  imageUrl?: string;
  product?: string;
}

async function spotifyFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let session = await spotifyAuthIpc.getSession();
  if (!session?.access_token) {
    throw new Error("Spotify oturumu bulunamadı.");
  }

  const doRequest = (token: string) =>
    fetch(`${SPOTIFY_API_BASE}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });

  let resp = await doRequest(session.access_token);
  if (resp.status === 401) {
    session = await spotifyAuthIpc.refreshToken();
    if (!session.access_token) {
      throw new Error("Spotify oturum süresi doldu.");
    }
    resp = await doRequest(session.access_token);
  }

  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new Error(`Spotify API hatası (${resp.status}): ${text.slice(0, 180)}`);
  }

  if (resp.status === 204) {
    return undefined as T;
  }

  const contentType = resp.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    return undefined as T;
  }
  return (await resp.json()) as T;
}

function pickImage(images?: RawImage[], fallbackTitle = "S"): string {
  if (images && images.length > 0 && images[0]?.url) {
    return images[0].url;
  }
  return makeFallbackCover(fallbackTitle);
}

export function mapRawTrack(raw?: RawTrack | null): Track | null {
  if (!raw || !raw.id || !raw.uri) return null;
  const title = raw.name?.trim() || "İsimsiz Parça";
  const artist =
    raw.artists
      ?.map((a) => a.name?.trim())
      .filter((n): n is string => Boolean(n))
      .join(", ") || "Bilinmeyen Sanatçı";
  const album = raw.album?.name?.trim() || "Spotify";
  return {
    id: raw.id,
    uri: raw.uri,
    title,
    artist,
    album,
    durationMs: raw.duration_ms ?? 180000,
    coverUrl: pickImage(raw.album?.images, title),
    accentColor: "#F4F2EC",
  };
}

export function mapRawPlaylist(raw: RawPlaylist): Playlist {
  const title = raw.name?.trim() || "İsimsiz Liste";
  const totalCount = raw.items?.total ?? raw.tracks?.total ?? 0;
  return {
    id: raw.id,
    uri: raw.uri || `spotify:playlist:${raw.id}`,
    title,
    description:
      raw.description?.replace(/<[^>]+>/g, "").trim() ||
      `${totalCount} parça • Spotify Çalma Listesi`,
    owner: raw.owner?.display_name?.trim() || "Spotify",
    coverUrl: pickImage(raw.images, title),
    accentColor: "#F4F2EC",
    type: "playlist",
    trackIds: [],
  };
}

export function mapRawAlbum(raw: RawAlbum): Playlist {
  const title = raw.name?.trim() || "İsimsiz Albüm";
  const artist =
    raw.artists
      ?.map((a) => a.name?.trim())
      .filter((n): n is string => Boolean(n))
      .join(", ") || "Spotify";
  return {
    id: raw.id,
    uri: raw.uri || `spotify:album:${raw.id}`,
    title,
    description: `${artist} • ${raw.total_tracks ?? 0} parça`,
    owner: artist,
    coverUrl: pickImage(raw.images, title),
    accentColor: "#F4F2EC",
    type: "album",
    trackIds: [],
  };
}

export async function fetchCurrentUserProfile(): Promise<SpotifyUserProfile> {
  const me = await spotifyFetch<{
    id: string;
    display_name?: string;
    email?: string;
    images?: RawImage[];
    product?: string;
  }>("/me");

  return {
    id: me.id,
    displayName: me.display_name?.trim() || me.id,
    email: me.email,
    imageUrl: me.images?.[0]?.url,
    product: me.product,
  };
}

export async function fetchUserPlaylists(limit = 30): Promise<Playlist[]> {
  const res = await spotifyFetch<{ items?: RawPlaylist[] }>(
    `/me/playlists?limit=${limit}`,
  );
  return (res.items ?? []).map(mapRawPlaylist);
}

export async function fetchPlaylistTracks(playlistId: string): Promise<Track[]> {
  type PlaylistItemsResp = {
    items?: Array<{ item?: RawTrack | null; track?: RawTrack | null }>;
  };

  let res: PlaylistItemsResp;
  try {
    res = await spotifyFetch<PlaylistItemsResp>(
      `/playlists/${encodeURIComponent(playlistId)}/items?limit=50`,
    );
  } catch {
    res = await spotifyFetch<PlaylistItemsResp>(
      `/playlists/${encodeURIComponent(playlistId)}/tracks?limit=50`,
    );
  }

  const out: Track[] = [];
  const seen = new Set<string>();
  for (const entry of res.items ?? []) {
    const mapped = mapRawTrack(entry.item ?? entry.track);
    if (mapped && !seen.has(mapped.id)) {
      seen.add(mapped.id);
      out.push(mapped);
    }
  }
  return out;
}

export async function fetchRecentlyPlayed(limit = 20): Promise<Track[]> {
  const res = await spotifyFetch<{ items?: Array<{ track?: RawTrack }> }>(
    `/me/player/recently-played?limit=${limit}`,
  );
  const out: Track[] = [];
  const seen = new Set<string>();
  for (const item of res.items ?? []) {
    const mapped = mapRawTrack(item.track);
    if (mapped && !seen.has(mapped.id)) {
      seen.add(mapped.id);
      out.push(mapped);
    }
  }
  return out;
}

export async function fetchSavedTracks(limit = 30): Promise<Track[]> {
  const res = await spotifyFetch<{ items?: Array<{ track?: RawTrack }> }>(
    `/me/tracks?limit=${limit}`,
  );
  const out: Track[] = [];
  for (const item of res.items ?? []) {
    const mapped = mapRawTrack(item.track);
    if (mapped) out.push(mapped);
  }
  return out;
}

export async function fetchTopTracks(limit = 20): Promise<Track[]> {
  const res = await spotifyFetch<{ items?: RawTrack[] }>(
    `/me/top/tracks?limit=${limit}&time_range=short_term`,
  );
  const out: Track[] = [];
  for (const item of res.items ?? []) {
    const mapped = mapRawTrack(item);
    if (mapped) out.push(mapped);
  }
  return out;
}

export function mapRawArtist(raw: RawArtist): ArtistItem | null {
  if (!raw.id || !raw.name) return null;
  return {
    id: raw.id,
    uri: raw.uri || `spotify:artist:${raw.id}`,
    name: raw.name.trim(),
    imageUrl: pickImage(raw.images, raw.name),
    genres: (raw.genres ?? []).slice(0, 2),
    followers: raw.followers?.total,
  };
}

export async function fetchTopArtists(limit = 12): Promise<ArtistItem[]> {
  const res = await spotifyFetch<{ items?: RawArtist[] }>(
    `/me/top/artists?limit=${limit}&time_range=short_term`,
  );
  let items = (res.items ?? [])
    .map(mapRawArtist)
    .filter((a): a is ArtistItem => Boolean(a));

  if (items.length === 0) {
    const med = await spotifyFetch<{ items?: RawArtist[] }>(
      `/me/top/artists?limit=${limit}&time_range=medium_term`,
    );
    items = (med.items ?? [])
      .map(mapRawArtist)
      .filter((a): a is ArtistItem => Boolean(a));
  }
  return items;
}

export async function fetchArtistTopTracks(
  artistId: string,
  artistName: string,
): Promise<Track[]> {
  try {
    const res = await spotifyFetch<{ tracks?: RawTrack[] }>(
      `/artists/${encodeURIComponent(artistId)}/top-tracks`,
    );
    const mapped = (res.tracks ?? [])
      .map(mapRawTrack)
      .filter((t): t is Track => Boolean(t));
    if (mapped.length > 0) return mapped;
  } catch {
    // Fallback to catalog search (Spotify Personal Web API compatibility)
  }

  const searchRes = await spotifyFetch<{ tracks?: { items?: RawTrack[] } }>(
    `/search?q=${encodeURIComponent(`artist:"${artistName}"`)}&type=track&limit=10`,
  );
  return (searchRes.tracks?.items ?? [])
    .map(mapRawTrack)
    .filter((t): t is Track => Boolean(t));
}

export async function searchSpotifyCatalog(query: string): Promise<{
  tracks: Track[];
  playlists: Playlist[];
}> {
  const q = query.trim();
  if (!q) return { tracks: [], playlists: [] };

  const res = await spotifyFetch<{
    tracks?: { items?: RawTrack[] };
    playlists?: { items?: Array<RawPlaylist | null> };
    albums?: { items?: Array<RawAlbum | null> };
  }>(
    `/search?q=${encodeURIComponent(q)}&type=track,playlist,album&limit=10`,
  );

  const tracks = (res.tracks?.items ?? [])
    .map(mapRawTrack)
    .filter((t): t is Track => Boolean(t));

  const playlists = [
    ...(res.playlists?.items ?? [])
      .filter((p): p is RawPlaylist => Boolean(p && p.id))
      .map(mapRawPlaylist),
    ...(res.albums?.items ?? [])
      .filter((a): a is RawAlbum => Boolean(a && a.id))
      .map(mapRawAlbum),
  ];

  return { tracks, playlists };
}

export async function saveTrackToLibrary(trackId: string): Promise<void> {
  const uri = `spotify:track:${trackId}`;
  try {
    await spotifyFetch<void>(`/me/library?uris=${encodeURIComponent(uri)}`, {
      method: "PUT",
    });
  } catch {
    await spotifyFetch<void>(`/me/tracks?ids=${encodeURIComponent(trackId)}`, {
      method: "PUT",
    });
  }
}

export async function removeTrackFromLibrary(trackId: string): Promise<void> {
  const uri = `spotify:track:${trackId}`;
  try {
    await spotifyFetch<void>(`/me/library?uris=${encodeURIComponent(uri)}`, {
      method: "DELETE",
    });
  } catch {
    await spotifyFetch<void>(
      `/me/tracks?ids=${encodeURIComponent(trackId)}`,
      {
        method: "DELETE",
      },
    );
  }
}

export async function fetchSavedAlbums(limit = 20): Promise<Playlist[]> {
  const res = await spotifyFetch<{ items?: Array<{ album?: RawAlbum }> }>(
    `/me/albums?limit=${limit}`,
  );
  return (res.items ?? [])
    .map((item) => (item.album ? mapRawAlbum(item.album) : null))
    .filter((a): a is Playlist => Boolean(a));
}

export async function fetchAlbumTracks(
  albumId: string,
  albumMeta?: { title?: string; coverUrl?: string },
): Promise<Track[]> {
  const res = await spotifyFetch<{ items?: RawTrack[] }>(
    `/albums/${encodeURIComponent(albumId)}/tracks?limit=50`,
  );
  const out: Track[] = [];
  for (const raw of res.items ?? []) {
    if (!raw.id || !raw.uri) continue;
    const title = raw.name?.trim() || "İsimsiz Parça";
    const artist =
      raw.artists
        ?.map((a) => a.name?.trim())
        .filter((n): n is string => Boolean(n))
        .join(", ") || "Spotify";
    out.push({
      id: raw.id,
      uri: raw.uri,
      title,
      artist,
      album: albumMeta?.title || raw.album?.name?.trim() || "Albüm",
      durationMs: raw.duration_ms ?? 180000,
      coverUrl: albumMeta?.coverUrl || makeFallbackCover(title),
      accentColor: "#F4F2EC",
    });
  }
  return out;
}

export async function createSpotifyPlaylist(
  userId: string,
  name: string,
  description = "",
): Promise<Playlist> {
  const payload = JSON.stringify({
    name: name.trim(),
    description: description.trim(),
    public: false,
  });

  let created: RawPlaylist;
  try {
    created = await spotifyFetch<RawPlaylist>("/me/playlists", {
      method: "POST",
      body: payload,
    });
  } catch {
    created = await spotifyFetch<RawPlaylist>(
      `/users/${encodeURIComponent(userId)}/playlists`,
      {
        method: "POST",
        body: payload,
      },
    );
  }
  return mapRawPlaylist(created);
}

export async function addTrackToSpotifyPlaylist(
  playlistId: string,
  trackUri: string,
): Promise<void> {
  const payload = JSON.stringify({ uris: [trackUri] });
  try {
    await spotifyFetch<unknown>(
      `/playlists/${encodeURIComponent(playlistId)}/items`,
      {
        method: "POST",
        body: payload,
      },
    );
  } catch {
    await spotifyFetch<unknown>(
      `/playlists/${encodeURIComponent(playlistId)}/tracks`,
      {
        method: "POST",
        body: payload,
      },
    );
  }
}

export async function fetchHybridDiscoverBatch(
  excludeIds: Set<string>,
  limit = 10,
): Promise<Track[]> {
  const [topArtistsRes, followedRes] = await Promise.allSettled([
    spotifyFetch<{ items?: RawArtist[] }>(
      "/me/top/artists?limit=8&time_range=medium_term",
    ),
    spotifyFetch<{ artists?: { items?: RawArtist[] } }>(
      "/me/following?type=artist&limit=8",
    ),
  ]);

  const artistNames: string[] = [];
  const seenArtists = new Set<string>();
  const pushArtist = (a?: RawArtist) => {
    const name = a?.name?.trim();
    if (name && !seenArtists.has(name.toLowerCase())) {
      seenArtists.add(name.toLowerCase());
      artistNames.push(name);
    }
  };

  if (topArtistsRes.status === "fulfilled") {
    for (const a of topArtistsRes.value.items ?? []) pushArtist(a);
  }
  if (followedRes.status === "fulfilled") {
    for (const a of followedRes.value.artists?.items ?? []) pushArtist(a);
  }

  // Shuffle artist seeds so each batch explores different corners of taste
  const shuffledSeeds = [...artistNames].sort(() => Math.random() - 0.5).slice(0, 4);

  const searchQueries =
    shuffledSeeds.length > 0
      ? shuffledSeeds.map((name) => `artist:"${name}"`)
      : ["genre:electronic", "genre:indie", "genre:turkish"];

  const searchResults = await Promise.allSettled(
    searchQueries.map((q) =>
      spotifyFetch<{ tracks?: { items?: RawTrack[] } }>(
        `/search?q=${encodeURIComponent(q)}&type=track&limit=8`,
      ),
    ),
  );

  const candidates: Track[] = [];
  const seenTrackIds = new Set<string>();

  for (const res of searchResults) {
    if (res.status !== "fulfilled") continue;
    for (const raw of res.value.tracks?.items ?? []) {
      const mapped = mapRawTrack(raw);
      if (
        mapped &&
        !excludeIds.has(mapped.id) &&
        !seenTrackIds.has(mapped.id)
      ) {
        seenTrackIds.add(mapped.id);
        candidates.push(mapped);
      }
    }
  }

  return candidates.sort(() => Math.random() - 0.5).slice(0, limit);
}
