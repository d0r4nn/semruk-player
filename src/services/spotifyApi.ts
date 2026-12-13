import { spotifyAuthIpc } from "@/services/spotifyAuth";
import type {
  ArtistItem,
  Playlist,
  ReleaseRadarItem,
  SpotifyDevice,
  Track,
} from "@/types/music";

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
  album?: Partial<RawAlbum>;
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
  release_date?: string;
  album_type?: string;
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

  const url = path.startsWith("https://")
    ? path
    : `${SPOTIFY_API_BASE}${path}`;

  const doRequest = (token: string) =>
    fetch(url, {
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

  if (resp.status === 429) {
    const retrySec = Number(resp.headers.get("retry-after") || "1");
    const delayMs = Math.max(
      300,
      Math.min(3000, Number.isFinite(retrySec) ? retrySec * 1000 : 1000),
    );
    await new Promise((r) => setTimeout(r, delayMs));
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

async function fetchAllPages<TItem>(
  initialPath: string,
  maxPages = 100,
): Promise<TItem[]> {
  type PageResponse = { items?: TItem[]; next?: string | null };
  const collected: TItem[] = [];
  let nextUrl: string | null = initialPath;
  const visited = new Set<string>();
  let pages = 0;

  while (nextUrl && pages < maxPages && !visited.has(nextUrl)) {
    visited.add(nextUrl);
    pages += 1;
    const page: PageResponse = await spotifyFetch<PageResponse>(nextUrl);
    if (Array.isArray(page?.items)) {
      collected.push(...page.items);
    }
    nextUrl =
      typeof page?.next === "string" &&
      page.next.startsWith("https://api.spotify.com/")
        ? page.next
        : null;
  }

  return collected;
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
    releaseDate: raw.release_date ?? "",
    albumType: raw.album_type ?? "album",
    totalTracks: raw.total_tracks,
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

export async function fetchUserPlaylists(
  maxItems?: number,
): Promise<Playlist[]> {
  const items = await fetchAllPages<RawPlaylist>("/me/playlists?limit=50");
  const out: Playlist[] = [];
  const seen = new Set<string>();
  for (const raw of items) {
    if (!raw?.id || seen.has(raw.id)) continue;
    seen.add(raw.id);
    out.push(mapRawPlaylist(raw));
  }
  return typeof maxItems === "number" ? out.slice(0, maxItems) : out;
}

export async function fetchPlaylistTracks(playlistId: string): Promise<Track[]> {
  type PlaylistItemEntry = { item?: RawTrack | null; track?: RawTrack | null };

  let entries: PlaylistItemEntry[];
  try {
    entries = await fetchAllPages<PlaylistItemEntry>(
      `/playlists/${encodeURIComponent(playlistId)}/items?limit=50`,
    );
  } catch {
    entries = await fetchAllPages<PlaylistItemEntry>(
      `/playlists/${encodeURIComponent(playlistId)}/tracks?limit=100`,
    );
  }

  const out: Track[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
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

export async function fetchSavedTracks(maxItems?: number): Promise<Track[]> {
  const items = await fetchAllPages<{ track?: RawTrack | null }>(
    "/me/tracks?limit=50",
  );
  const out: Track[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const mapped = mapRawTrack(item.track);
    if (mapped && !seen.has(mapped.id)) {
      seen.add(mapped.id);
      out.push(mapped);
    }
  }
  return typeof maxItems === "number" ? out.slice(0, maxItems) : out;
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

export async function fetchSavedAlbums(maxItems?: number): Promise<Playlist[]> {
  const items = await fetchAllPages<{ album?: RawAlbum | null }>(
    "/me/albums?limit=50",
  );
  const out: Playlist[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (!item.album?.id || seen.has(item.album.id)) continue;
    seen.add(item.album.id);
    out.push(mapRawAlbum(item.album));
  }
  return typeof maxItems === "number" ? out.slice(0, maxItems) : out;
}

export async function fetchAlbumTracks(
  albumId: string,
  albumMeta?: { title?: string; coverUrl?: string },
): Promise<Track[]> {
  const rawItems = await fetchAllPages<RawTrack>(
    `/albums/${encodeURIComponent(albumId)}/tracks?limit=50`,
  );
  const out: Track[] = [];
  for (const raw of rawItems) {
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

export async function fetchSpotifyDevices(): Promise<SpotifyDevice[]> {
  interface RawDevice {
    id?: string | null;
    name?: string;
    type?: string;
    is_active?: boolean;
    volume_percent?: number | null;
    is_restricted?: boolean;
  }

  const res = await spotifyFetch<{ devices?: RawDevice[] }>("/me/player/devices");
  return (res.devices ?? [])
    .filter((d): d is RawDevice & { id: string } => Boolean(d.id))
    .map((d) => ({
      id: d.id,
      name: d.name?.trim() || "Spotify Cihazı",
      type: d.type?.trim() || "Computer",
      isActive: Boolean(d.is_active),
      volumePercent: d.volume_percent ?? null,
      isRestricted: Boolean(d.is_restricted),
    }));
}

export async function transferSpotifyPlayback(
  deviceId: string,
  play = true,
): Promise<void> {
  await spotifyFetch<void>("/me/player", {
    method: "PUT",
    body: JSON.stringify({
      device_ids: [deviceId],
      play,
    }),
  });
}

export async function fetchArtistDetail(artistId: string): Promise<ArtistItem> {
  const raw = await spotifyFetch<RawArtist>(
    `/artists/${encodeURIComponent(artistId)}`,
  );
  const mapped = mapRawArtist(raw);
  if (!mapped) {
    throw new Error("Sanatçı detayı alınamadı.");
  }
  return mapped;
}

export async function searchSpotifyArtists(
  query: string,
  limit = 5,
): Promise<ArtistItem[]> {
  const clean = query.trim();
  if (!clean) return [];
  const data = await spotifyFetch<{ artists?: { items?: RawArtist[] } }>(
    `/search?q=${encodeURIComponent(clean)}&type=artist&limit=${limit}`,
  );
  return (data.artists?.items ?? [])
    .map((a) => mapRawArtist(a))
    .filter((a): a is ArtistItem => Boolean(a));
}

export async function fetchArtistAlbums(
  artistId: string,
  artistName = "",
  maxPages = 6,
): Promise<Playlist[]> {
  let rawItems: RawAlbum[] = [];

  try {
    rawItems = await fetchAllPages<RawAlbum>(
      `/artists/${encodeURIComponent(artistId)}/albums?include_groups=album,single&limit=20`,
      maxPages,
    );
  } catch {
    try {
      const single = await spotifyFetch<{ items?: RawAlbum[] }>(
        `/artists/${encodeURIComponent(artistId)}/albums?include_groups=album,single&limit=10`,
      );
      rawItems = single.items ?? [];
    } catch {
      rawItems = [];
    }
  }

  // Fallback for Spotify Personal Web API Dev Mode apps where /artists/{id}/albums may return empty or 403
  if (rawItems.length === 0 && artistName.trim()) {
    const cleanName = artistName.trim();
    const targetLower = cleanName.toLocaleLowerCase("tr-TR");
    const matchesArtist = (artists?: RawArtist[]) =>
      Boolean(
        artists?.some(
          (a) =>
            a.id === artistId ||
            (a.name ?? "").trim().toLocaleLowerCase("tr-TR") === targetLower,
        ),
      );

    const [albumSearch, trackSearch] = await Promise.allSettled([
      spotifyFetch<{ albums?: { items?: Array<RawAlbum | null> } }>(
        `/search?q=${encodeURIComponent(`artist:"${cleanName}"`)}&type=album&limit=10`,
      ),
      spotifyFetch<{ tracks?: { items?: Array<RawTrack | null> } }>(
        `/search?q=${encodeURIComponent(`artist:"${cleanName}"`)}&type=track&limit=10`,
      ),
    ]);

    if (albumSearch.status === "fulfilled") {
      for (const alb of albumSearch.value.albums?.items ?? []) {
        if (alb && alb.id && matchesArtist(alb.artists)) {
          rawItems.push(alb);
        }
      }
    }
    if (trackSearch.status === "fulfilled") {
      for (const trk of trackSearch.value.tracks?.items ?? []) {
        const alb = trk?.album;
        if (
          alb &&
          typeof alb.id === "string" &&
          alb.id &&
          (matchesArtist(alb.artists) || matchesArtist(trk?.artists))
        ) {
          rawItems.push({ ...alb, id: alb.id });
        }
      }
    }
  }

  const byNormalizedTitle = new Map<string, Playlist>();
  for (const raw of rawItems) {
    if (!raw.id) continue;
    const mapped = mapRawAlbum(raw);
    const key = mapped.title.trim().toLocaleLowerCase("tr-TR");
    const existing = byNormalizedTitle.get(key);
    if (
      !existing ||
      (mapped.totalTracks ?? 0) > (existing.totalTracks ?? 0)
    ) {
      byNormalizedTitle.set(key, mapped);
    }
  }
  return [...byNormalizedTitle.values()].sort((a, b) =>
    (b.releaseDate || "").localeCompare(a.releaseDate || ""),
  );
}

export async function fetchRelatedArtists(
  artistId: string,
  artistName: string,
  genres: string[],
): Promise<ArtistItem[]> {
  const lowerSelf = artistName.trim().toLowerCase();
  try {
    const data = await spotifyFetch<{ artists?: RawArtist[] }>(
      `/artists/${encodeURIComponent(artistId)}/related-artists`,
    );
    const mapped = (data.artists ?? [])
      .map((a) => mapRawArtist(a))
      .filter((a): a is ArtistItem => Boolean(a))
      .filter(
        (a) =>
          a.id !== artistId &&
          a.name.trim().toLowerCase() !== lowerSelf,
      );
    if (mapped.length > 0) {
      return mapped.slice(0, 10);
    }
  } catch {
    // Spotify Dev Mode apps often restrict related-artists; fall back below
  }

  try {
    const seed = genres[0]?.trim() || artistName.trim();
    if (!seed) return [];
    const results = await searchSpotifyArtists(seed, 10);
    return results
      .filter(
        (a) =>
          a.id !== artistId && a.name.trim().toLowerCase() !== lowerSelf,
      )
      .slice(0, 10);
  } catch {
    return [];
  }
}

export async function checkFollowingArtist(
  artistId: string,
): Promise<boolean | null> {
  if (!artistId || artistId.startsWith("demo-")) return null;
  try {
    const res = await spotifyFetch<boolean[]>(
      `/me/following/contains?type=artist&ids=${encodeURIComponent(artistId)}`,
    );
    return Array.isArray(res) ? Boolean(res[0]) : null;
  } catch {
    return null;
  }
}

export async function fetchPersonalReleaseRadar(
  seedArtists: ArtistItem[],
  limit = 12,
): Promise<ReleaseRadarItem[]> {
  const validSeeds = seedArtists
    .filter((a) => a.id && !a.id.startsWith("demo-"))
    .slice(0, 7);
  if (validSeeds.length === 0) return [];

  const responses = await Promise.allSettled(
    validSeeds.map((artist) =>
      spotifyFetch<{ items?: RawAlbum[] }>(
        `/artists/${encodeURIComponent(artist.id)}/albums?include_groups=album,single&limit=4`,
      ).then((res) => ({ artist, items: res.items ?? [] })),
    ),
  );

  const collected: ReleaseRadarItem[] = [];
  const seen = new Set<string>();

  for (const res of responses) {
    if (res.status !== "fulfilled") continue;
    const { artist, items } = res.value;
    for (const album of items) {
      if (!album.id || !album.name) continue;
      const primaryArtist = album.artists?.[0]?.name ?? artist.name;
      const dedupeKey = `${album.name.trim().toLowerCase()}::${primaryArtist.trim().toLowerCase()}`;
      if (seen.has(album.id) || seen.has(dedupeKey)) continue;
      seen.add(album.id);
      seen.add(dedupeKey);

      collected.push({
        id: album.id,
        uri: album.uri ?? `spotify:album:${album.id}`,
        name: album.name,
        artistName:
          album.artists?.map((a) => a.name).filter(Boolean).join(", ") ||
          artist.name,
        artistId: album.artists?.[0]?.id ?? artist.id,
        coverUrl: pickImage(album.images, album.name),
        releaseDate: album.release_date ?? "",
        albumType: album.album_type ?? "single",
      });
    }
  }

  return collected
    .sort((a, b) => (b.releaseDate || "").localeCompare(a.releaseDate || ""))
    .slice(0, limit);
}

export async function fetchRadioForTrack(
  seedTrack: Track,
  limit = 15,
): Promise<Track[]> {
  if (!seedTrack.id || seedTrack.id.startsWith("demo-")) {
    return [];
  }

  // Try Spotify Recommendations endpoint first (may be restricted for some apps)
  try {
    const rec = await spotifyFetch<{ tracks?: RawTrack[] }>(
      `/recommendations?seed_tracks=${encodeURIComponent(seedTrack.id)}&limit=${limit}`,
    );
    const mapped = (rec.tracks ?? [])
      .filter((t) => t?.id && t.id !== seedTrack.id)
      .map((t) => mapRawTrack(t))
      .filter((t): t is Track => Boolean(t));
    if (mapped.length > 0) {
      return mapped.slice(0, limit);
    }
  } catch {
    // Fallback below when recommendations endpoint is unavailable
  }

  const primaryArtist = seedTrack.artist.split(",")[0]?.trim() || seedTrack.artist;
  const results: Track[] = [];
  const seenIds = new Set<string>([seedTrack.id]);

  try {
    const [artists, search] = await Promise.all([
      searchSpotifyArtists(primaryArtist, 2),
      searchSpotifyCatalog(primaryArtist),
    ]);
    const matchingArtist = artists[0];
    if (matchingArtist?.id) {
      try {
        const top = await fetchArtistTopTracks(
          matchingArtist.id,
          matchingArtist.name,
        );
        for (const t of top) {
          if (!seenIds.has(t.id)) {
            seenIds.add(t.id);
            results.push(t);
          }
        }
      } catch {
        // ignore top tracks fallback failure
      }
    }
    for (const t of search.tracks) {
      if (!seenIds.has(t.id)) {
        seenIds.add(t.id);
        results.push(t);
      }
    }
  } catch {
    // ignore catalog search fallback failure
  }

  return results.slice(0, limit);
}

export async function fetchPlaylistTracksRaw(
  playlistId: string,
): Promise<{ tracks: Track[]; snapshotId?: string }> {
  type RawEntry = { item?: RawTrack | null; track?: RawTrack | null };
  type FirstResp = {
    items?: RawEntry[];
    next?: string | null;
    snapshot_id?: string;
  };

  let firstPage: FirstResp;
  try {
    firstPage = await spotifyFetch<FirstResp>(
      `/playlists/${encodeURIComponent(playlistId)}/tracks?limit=100`,
    );
  } catch {
    firstPage = await spotifyFetch<FirstResp>(
      `/playlists/${encodeURIComponent(playlistId)}/items?limit=50`,
    );
  }

  let allEntries: RawEntry[] = firstPage.items ?? [];
  if (
    typeof firstPage.next === "string" &&
    firstPage.next.startsWith("https://api.spotify.com/")
  ) {
    const rest = await fetchAllPages<RawEntry>(firstPage.next);
    allEntries = [...allEntries, ...rest];
  }

  const tracks = allEntries
    .map((entry) => entry.item ?? entry.track)
    .filter((t): t is RawTrack => Boolean(t && t.id && t.name))
    .map((t) => mapRawTrack(t))
    .filter((t): t is Track => Boolean(t));

  return { tracks, snapshotId: firstPage.snapshot_id };
}

export async function removePlaylistPositions(
  playlistId: string,
  removals: Array<{ uri: string; position: number }>,
  snapshotId?: string,
): Promise<void> {
  if (removals.length === 0) return;

  const byUri = new Map<string, number[]>();
  for (const item of removals) {
    const list = byUri.get(item.uri) ?? [];
    list.push(item.position);
    byUri.set(item.uri, list);
  }

  const trackEntries = [...byUri.entries()].map(([uri, positions]) => ({
    uri,
    positions,
  }));

  for (let i = 0; i < trackEntries.length; i += 50) {
    const slice = trackEntries.slice(i, i + 50);
    await spotifyFetch<void>(
      `/playlists/${encodeURIComponent(playlistId)}/tracks`,
      {
        method: "DELETE",
        body: JSON.stringify({
          tracks: slice,
          ...(snapshotId ? { snapshot_id: snapshotId } : {}),
        }),
      },
    );
  }
}
