import { getAlbumDetails, getCatalogPlaylistDetails, searchMusic } from "@/services/innertube";
import { supabaseBackend } from "@/services/supabaseBackend";
import type { Track, UserPlaylist } from "@/types/models";

export type ImportSource = "spotify" | "youtube" | "deezer" | "apple_music" | "soundcloud";

export interface ImportedRawTrack {
  sourceId: string;
  title: string;
  artists: string[];
  album?: string;
  durationMs?: number;
  coverUrl?: string;
}

export interface ImportedSourcePlaylist {
  source: ImportSource;
  sourceUrl: string;
  title: string;
  description?: string;
  directTracks?: Track[];
  rawTracks: ImportedRawTrack[];
  warning?: string;
}

export type ImportPhase = "fetching" | "matching" | "saving" | "done";

export interface ImportProgress {
  phase: ImportPhase;
  source: ImportSource;
  title?: string;
  current: number;
  total: number;
  matched: number;
  notFound: number;
  currentTrackLabel?: string;
}

export interface ImportPlaylistResult {
  playlist: UserPlaylist | null;
  target: "playlist" | "likes";
  source: ImportSource;
  totalSourceTracks: number;
  importedCount: number;
  notFoundCount: number;
  notFoundTitles: string[];
  notFoundRawTracks: ImportedRawTrack[];
  warning?: string;
}

const YOUTUBE_HOSTS = ["youtube.com", "music.youtube.com", "m.youtube.com", "youtu.be"];
const SPOTIFY_HOSTS = ["open.spotify.com", "spotify.com", "spotify.link"];
const APPLE_MUSIC_HOSTS = ["music.apple.com", "geo.music.apple.com", "itunes.apple.com"];
const APPLE_TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
let cachedAppleToken: { token: string; expiresAt: number } | null = null;

export const IMPORT_SOURCE_LABELS: Record<ImportSource, string> = {
  spotify: "Spotify",
  youtube: "YouTube",
  deezer: "Deezer",
  apple_music: "Apple Music",
  soundcloud: "SoundCloud",
};

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function hostMatches(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

export function detectImportSource(rawUrl: string): ImportSource {
  let url: URL;
  try {
    url = new URL(normalizeUrl(rawUrl));
  } catch {
    throw new Error("Ingresa un enlace válido (Spotify, YouTube, Deezer, Apple Music o SoundCloud).");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("El enlace debe usar http:// o https://.");
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (YOUTUBE_HOSTS.includes(host)) return "youtube";
  if (SPOTIFY_HOSTS.includes(host) || host.endsWith(".spotify.com")) return "spotify";
  if (hostMatches(host, "deezer.com")) return "deezer";
  if (APPLE_MUSIC_HOSTS.includes(host) || host.endsWith(".music.apple.com")) return "apple_music";
  if (hostMatches(host, "soundcloud.com")) return "soundcloud";
  throw new Error(`Plataforma no compatible: ${host}`);
}

export function tryDetectImportSource(rawUrl: string): ImportSource | null {
  try {
    return detectImportSource(rawUrl);
  } catch {
    return null;
  }
}

function parseJsonSafe(text: string): any {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function checkAbort(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new Error("Importación cancelada.");
  }
}

function splitArtists(raw: unknown): string[] {
  if (typeof raw !== "string") return [];
  return raw
    .split(/,[\s\u00A0]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

// ── 1. YouTube / YouTube Music ──────────────────────────────────────────────

async function fetchYoutubePlaylist(rawUrl: string): Promise<ImportedSourcePlaylist> {
  const url = new URL(normalizeUrl(rawUrl));
  const listId = url.searchParams.get("list");

  if (!listId) {
    throw new Error("El enlace de YouTube no contiene una playlist (falta ?list=...).");
  }

  // Album browse IDs (OLAK5uy_... / MPRE...) or regular playlists (VL...)
  if (listId.startsWith("MPRE")) {
    const album = await getAlbumDetails(listId);
    if (!album.tracks.length) {
      throw new Error("No se encontraron canciones en este álbum de YouTube Music.");
    }
    return {
      source: "youtube",
      sourceUrl: rawUrl,
      title: album.title || "Álbum importado",
      description: album.artists.map((a) => a.name).join(", "),
      directTracks: album.tracks,
      rawTracks: [],
    };
  }

  const browseId = listId.startsWith("VL") ? listId : `VL${listId}`;
  const playlist = await getCatalogPlaylistDetails(browseId);
  if (!playlist.tracks.length) {
    throw new Error("No se encontraron canciones. Verifica que la playlist sea pública o no listada.");
  }
  return {
    source: "youtube",
    sourceUrl: rawUrl,
    title: playlist.title || "Playlist de YouTube",
    description: playlist.description,
    directTracks: playlist.tracks,
    rawTracks: [],
  };
}

// ── 2. Spotify (embed page — zero auth/crypto deps) ─────────────────────────

function findKeyRecursive(obj: any, key: string): any {
  if (!obj || typeof obj !== "object") return undefined;
  if (key in obj) return obj[key];
  for (const val of Object.values(obj)) {
    if (val && typeof val === "object") {
      const found = findKeyRecursive(val, key);
      if (found !== undefined) return found;
    }
  }
  return undefined;
}

async function resolveSpotifyShortUrl(rawUrl: string, signal?: AbortSignal): Promise<string> {
  const normalized = normalizeUrl(rawUrl);
  try {
    const parsed = new URL(normalized);
    if (parsed.hostname.includes("spotify.link")) {
      const res = await fetch(normalized, { method: "GET", redirect: "follow", signal });
      if (res.url && !res.url.includes("spotify.link")) return res.url;
    }
  } catch {
    checkAbort(signal);
  }
  return normalized;
}

async function fetchSpotifySource(rawUrl: string, signal?: AbortSignal): Promise<ImportedSourcePlaylist> {
  const resolved = await resolveSpotifyShortUrl(rawUrl, signal);
  const url = new URL(resolved);
  const match = url.pathname.match(/(?:embed\/)?(playlist|album|track)\/([a-zA-Z0-9]+)/);
  const entityType = (match?.[1] || "playlist") as "playlist" | "album" | "track";
  const entityId = match?.[2];
  if (!entityId) {
    throw new Error("El enlace de Spotify no es válido.");
  }

  const embedRes = await fetch(
    `https://open.spotify.com/embed/${entityType}/${encodeURIComponent(entityId)}`,
    {
      headers: {
        accept: "text/html,application/xhtml+xml",
        "accept-language": "es-ES,es;q=0.9,en;q=0.8",
      },
      signal,
    },
  );
  if (!embedRes.ok) {
    throw new Error(`No se pudo leer Spotify (HTTP ${embedRes.status}). Verifica que sea pública.`);
  }
  const html = await embedRes.text();
  const nextData = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  const initialState = html.match(/<script id="(?:initial-state|session)"[^>]*>([\s\S]*?)<\/script>/);
  const json =
    (nextData?.[1] ? parseJsonSafe(nextData[1]) : undefined) ??
    (initialState?.[1] ? parseJsonSafe(initialState[1]) : undefined);

  const entity =
    json?.props?.pageProps?.state?.data?.entity ?? findKeyRecursive(json, "entity");
  if (!entity) {
    throw new Error("No se pudieron leer las canciones de Spotify. Verifica que la playlist sea pública.");
  }

  const title =
    (typeof entity.title === "string" && entity.title.trim()) ||
    (typeof entity.name === "string" && entity.name.trim()) ||
    (entityType === "album" ? "Álbum de Spotify" : "Playlist de Spotify");
  const description = typeof entity.subtitle === "string" ? entity.subtitle.trim() : undefined;

  const trackList: any[] = Array.isArray(entity.trackList) ? entity.trackList : [];
  const rawTracks: ImportedRawTrack[] = [];
  for (const item of trackList) {
    const trackTitle = typeof item?.title === "string" ? item.title.trim() : "";
    if (!trackTitle) continue;
    const artists = splitArtists(item?.subtitle);
    const uri = typeof item?.uri === "string" ? item.uri : "";
    rawTracks.push({
      sourceId: uri.split(":").pop() || String(item?.uid ?? ""),
      title: trackTitle,
      artists: artists.length ? artists : ["Artista"],
      ...(entityType === "album" ? { album: title } : {}),
      durationMs: typeof item?.duration === "number" ? item.duration : undefined,
    });
  }

  if (rawTracks.length === 0 && entityType === "track" && title) {
    const artists = splitArtists(entity.subtitle);
    rawTracks.push({
      sourceId: entityId,
      title,
      artists: artists.length ? artists : ["Artista"],
      durationMs: typeof entity.duration === "number" ? entity.duration : undefined,
    });
  }

  if (rawTracks.length === 0) {
    throw new Error("No se encontraron canciones en la playlist de Spotify.");
  }

  return {
    source: "spotify",
    sourceUrl: rawUrl,
    title,
    description,
    rawTracks,
    warning:
      entityType === "playlist" && rawTracks.length >= 100
        ? "Spotify embed permite importar hasta las primeras 100 canciones de una playlist."
        : undefined,
  };
}

// ── 3. Deezer ───────────────────────────────────────────────────────────────

function mapDeezerTrack(item: any): ImportedRawTrack | null {
  if (!item || typeof item.title !== "string" || typeof item?.artist?.name !== "string") {
    return null;
  }
  const coverUrl =
    typeof item?.album?.cover_big === "string"
      ? item.album.cover_big
      : typeof item?.album?.cover === "string"
        ? item.album.cover
        : undefined;
  return {
    sourceId: String(item.id ?? ""),
    title: item.title,
    artists: [item.artist.name],
    album: typeof item?.album?.title === "string" ? item.album.title : undefined,
    durationMs: typeof item.duration === "number" ? item.duration * 1000 : undefined,
    coverUrl,
  };
}

async function fetchDeezerSource(rawUrl: string, signal?: AbortSignal): Promise<ImportedSourcePlaylist> {
  const id = new URL(normalizeUrl(rawUrl)).pathname.split("/").filter(Boolean).pop();
  if (!id || !/^\d+$/.test(id)) {
    throw new Error("El enlace de playlist de Deezer no es válido.");
  }
  const res = await fetch(`https://api.deezer.com/playlist/${id}`, { signal });
  if (!res.ok) throw new Error(`No se pudo leer Deezer (HTTP ${res.status}).`);
  const body = await res.json();
  if (body?.error) {
    throw new Error("No se encontró la playlist de Deezer o es privada.");
  }

  const rawTracks: ImportedRawTrack[] = [];
  const pushPage = (items: any[]) => {
    for (const item of items) {
      const mapped = mapDeezerTrack(item);
      if (mapped) rawTracks.push(mapped);
    }
  };

  pushPage(Array.isArray(body?.tracks?.data) ? body.tracks.data : []);
  let nextUrl: string | undefined = typeof body?.tracks?.next === "string" ? body.tracks.next : undefined;
  let pages = 0;
  while (nextUrl && pages < 50) {
    checkAbort(signal);
    pages += 1;
    const pageRes = await fetch(nextUrl, { signal }).catch(() => null);
    if (!pageRes?.ok) break;
    const page = await pageRes.json().catch(() => null);
    const data = Array.isArray(page?.data) ? page.data : [];
    if (!data.length) break;
    pushPage(data);
    nextUrl = typeof page?.next === "string" ? page.next : undefined;
  }

  const total = typeof body?.nb_tracks === "number" ? body.nb_tracks : 0;
  while (total && rawTracks.length < total && pages < 60) {
    checkAbort(signal);
    pages += 1;
    const pageRes = await fetch(
      `https://api.deezer.com/playlist/${id}/tracks?limit=100&index=${rawTracks.length}`,
      { signal },
    ).catch(() => null);
    if (!pageRes?.ok) break;
    const page = await pageRes.json().catch(() => null);
    const data = Array.isArray(page?.data) ? page.data : [];
    if (!data.length) break;
    const before = rawTracks.length;
    pushPage(data);
    if (rawTracks.length === before) break;
  }

  if (!rawTracks.length) {
    throw new Error("No se encontraron canciones en la playlist de Deezer.");
  }

  return {
    source: "deezer",
    sourceUrl: rawUrl,
    title: typeof body?.title === "string" ? body.title : "Playlist de Deezer",
    description: typeof body?.description === "string" ? body.description : undefined,
    rawTracks,
  };
}

// ── 4. Apple Music ──────────────────────────────────────────────────────────

function extractAppleDeveloperToken(jsText: string): string | undefined {
  const devMatch = jsText.match(/developerToken:\s*([a-zA-Z0-9_$]+)/);
  if (devMatch?.[1]) {
    const escaped = devMatch[1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const valMatch =
      jsText.match(new RegExp(`(?:const|let|var|,|;)\\s*${escaped}\\s*=\\s*"([^"]+)"`)) ??
      jsText.match(new RegExp(`${escaped}\\s*=\\s*"([^"]+)"`));
    if (valMatch?.[1]) return valMatch[1];
  }
  return jsText.match(/eyJhbGciOiJ[a-zA-Z0-9_\-.]+/)?.[0];
}

async function getAppleWebToken(forceRefresh = false, signal?: AbortSignal): Promise<string> {
  if (!forceRefresh && cachedAppleToken && Date.now() < cachedAppleToken.expiresAt) {
    return cachedAppleToken.token;
  }
  const browseRes = await fetch("https://music.apple.com/us/browse", { signal });
  if (!browseRes.ok) {
    throw new Error(`No se pudo conectar con Apple Music (HTTP ${browseRes.status}).`);
  }
  const html = await browseRes.text();
  const scripts = [...html.matchAll(/src="([^"]+\.js)"/g)].map((m) => m[1]);
  const indexJs =
    scripts.find((s) => s.includes("index~") || s.includes("index-") || s.includes("index.js")) ??
    scripts[0];
  if (!indexJs) {
    throw new Error("No se encontraron los scripts web de Apple Music.");
  }
  const jsUrl = indexJs.startsWith("http") ? indexJs : `https://music.apple.com${indexJs}`;
  const jsRes = await fetch(jsUrl, { signal });
  if (!jsRes.ok) throw new Error("No se pudo leer el token de Apple Music.");
  const token = extractAppleDeveloperToken(await jsRes.text());
  if (!token) throw new Error("No se pudo extraer el token público de Apple Music.");
  cachedAppleToken = { token, expiresAt: Date.now() + APPLE_TOKEN_TTL_MS };
  return token;
}

function mapAppleTrack(item: any): ImportedRawTrack | null {
  const attrs = item?.attributes;
  const title = typeof attrs?.name === "string" ? attrs.name.trim() : "";
  if (!title) return null;
  const rawArtist = typeof attrs?.artistName === "string" ? attrs.artistName.trim() : "";
  const artists = rawArtist
    ? rawArtist.split(/(?:,\s*|\s*&\s*)/).map((s: string) => s.trim()).filter(Boolean)
    : ["Artista"];
  const artwork = typeof attrs?.artwork?.url === "string"
    ? attrs.artwork.url.replace("{w}", "400").replace("{h}", "400")
    : undefined;
  return {
    sourceId: String(attrs?.playParams?.id ?? item?.id ?? ""),
    title,
    artists,
    album: typeof attrs?.albumName === "string" ? attrs.albumName.trim() : undefined,
    durationMs: typeof attrs?.durationInMillis === "number" ? attrs.durationInMillis : undefined,
    coverUrl: artwork,
  };
}

async function fetchAppleMusicSource(rawUrl: string, signal?: AbortSignal): Promise<ImportedSourcePlaylist> {
  const url = new URL(normalizeUrl(rawUrl));
  const segments = url.pathname.split("/").filter(Boolean);
  let storefront = "us";
  if (segments[0] && /^[a-z]{2}$/i.test(segments[0])) {
    storefront = segments[0].toLowerCase();
    segments.shift();
  }
  const typeSeg = segments[0]?.toLowerCase();
  const type = typeSeg === "album" ? "album" : typeSeg === "playlist" ? "playlist" : null;
  const id = segments[segments.length - 1];
  if (!type || !id) throw new Error("El enlace de Apple Music no es válido.");

  let token = await getAppleWebToken(false, signal);
  const endpoint = (store: string) =>
    `https://api.music.apple.com/v1/catalog/${store}/${type}s/${encodeURIComponent(id)}`;
  const req = (u: string) => fetch(u, { headers: { authorization: `Bearer ${token}` }, signal });

  let res = await req(endpoint(storefront));
  if (res.status === 401) {
    token = await getAppleWebToken(true, signal);
    res = await req(endpoint(storefront));
  }
  if (res.status === 404 && storefront !== "us") {
    const retry = await req(endpoint("us"));
    if (retry.ok) res = retry;
  }
  if (!res.ok) throw new Error(`Apple Music respondió HTTP ${res.status}.`);
  const body = await res.json();
  const resource = Array.isArray(body?.data) ? body.data[0] : null;
  if (!resource) throw new Error("No se encontró la playlist en Apple Music.");

  const rawTracks: ImportedRawTrack[] = [];
  const pushPage = (items: any[]) => {
    for (const item of items) {
      const mapped = mapAppleTrack(item);
      if (mapped) rawTracks.push(mapped);
    }
  };
  const initialTracks = resource?.relationships?.tracks;
  pushPage(Array.isArray(initialTracks?.data) ? initialTracks.data : []);

  let nextUrl: string | undefined = typeof initialTracks?.next === "string" ? initialTracks.next : undefined;
  let pages = 0;
  while (nextUrl && pages < 50) {
    checkAbort(signal);
    pages += 1;
    const full = nextUrl.startsWith("http") ? nextUrl : `https://api.music.apple.com${nextUrl}`;
    const pageRes = await req(full).catch(() => null);
    if (!pageRes?.ok) break;
    const page = await pageRes.json().catch(() => null);
    const data = Array.isArray(page?.data) ? page.data : [];
    if (!data.length) break;
    pushPage(data);
    nextUrl = typeof page?.next === "string" ? page.next : undefined;
  }

  if (!rawTracks.length) {
    throw new Error("No se encontraron canciones en la playlist de Apple Music.");
  }

  const title =
    (typeof resource?.attributes?.name === "string" && resource.attributes.name.trim()) ||
    "Playlist de Apple Music";
  const descObj = resource?.attributes?.description;
  const description =
    typeof descObj?.standard === "string"
      ? descObj.standard.trim()
      : typeof descObj?.short === "string"
        ? descObj.short.trim()
        : undefined;

  return { source: "apple_music", sourceUrl: rawUrl, title, description, rawTracks };
}

// ── 5. SoundCloud (hydration scrape) ────────────────────────────────────────

async function fetchSoundCloudSource(rawUrl: string, signal?: AbortSignal): Promise<ImportedSourcePlaylist> {
  let targetUrl = normalizeUrl(rawUrl);
  if (targetUrl.includes("on.soundcloud.com")) {
    try {
      const res = await fetch(targetUrl, { redirect: "follow", signal });
      if (res.url) targetUrl = res.url;
    } catch {
      checkAbort(signal);
    }
  }
  try {
    const parsed = new URL(targetUrl);
    parsed.search = "";
    targetUrl = parsed.toString();
  } catch {
    // keep raw
  }

  const res = await fetch(targetUrl, {
    headers: { accept: "text/html,application/xhtml+xml" },
    signal,
  });
  if (!res.ok) throw new Error(`No se pudo leer SoundCloud (HTTP ${res.status}).`);
  const html = await res.text();
  const match = html.match(/<script>window\.__sc_hydration\s*=\s*(\[[\s\S]*?\]);<\/script>/);
  const items = match?.[1] ? parseJsonSafe(match[1]) : null;
  if (!Array.isArray(items)) {
    throw new Error("No se encontraron datos públicos en esa página de SoundCloud.");
  }
  const setNames = new Set(["playlist", "system_playlist", "set"]);
  const playlistItem = items.find((i: any) => typeof i?.hydratable === "string" && setNames.has(i.hydratable));
  const data = playlistItem?.data;
  if (!data) {
    throw new Error("Verifica que el enlace corresponda a una playlist pública de SoundCloud.");
  }

  const rawTracks: ImportedRawTrack[] = [];
  for (const t of Array.isArray(data.tracks) ? data.tracks : []) {
    if (!t || typeof t.title !== "string") continue;
    const artist =
      (typeof t?.publisher_metadata?.artist === "string" && t.publisher_metadata.artist.trim()) ||
      (typeof t?.user?.username === "string" && t.user.username.trim()) ||
      "Artista";
    rawTracks.push({
      sourceId: String(t.id ?? ""),
      title: t.title.trim(),
      artists: [artist],
      durationMs: typeof t.duration === "number" ? t.duration : undefined,
      coverUrl: typeof t.artwork_url === "string" ? t.artwork_url : undefined,
    });
  }

  if (!rawTracks.length) {
    throw new Error(
      "SoundCloud no expuso los títulos completos de esta playlist (puede ser privada o tener solo pistas stub).",
    );
  }

  return {
    source: "soundcloud",
    sourceUrl: rawUrl,
    title: typeof data.title === "string" ? data.title.trim() : "Playlist de SoundCloud",
    description: typeof data.description === "string" ? data.description.trim() : undefined,
    rawTracks,
  };
}

// ── Matching helper ─────────────────────────────────────────────────────────

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\(.*?\)|\[.*?\]/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function tokenOverlap(a: string, b: string): number {
  const sa = new Set(norm(a).split(" ").filter(Boolean));
  const sb = new Set(norm(b).split(" ").filter(Boolean));
  if (sa.size === 0 || sb.size === 0) return 0;
  let common = 0;
  for (const w of sa) {
    if (sb.has(w)) common += 1;
  }
  return common / Math.max(sa.size, sb.size);
}

function scoreCandidate(target: ImportedRawTrack, candidate: Track): number {
  const titleScore = tokenOverlap(target.title, candidate.title) * 60;
  const targetArtists = target.artists.join(" ");
  const candArtists = candidate.artists.map((a) => a.name).join(" ");
  const artistScore = tokenOverlap(targetArtists, candArtists) * 28;
  let durationScore = 6;
  if (target.durationMs && candidate.durationMs) {
    const diffSec = Math.abs(target.durationMs - candidate.durationMs) / 1000;
    durationScore = diffSec <= 5 ? 12 : diffSec <= 15 ? 8 : diffSec <= 40 ? 3 : 0;
  }
  return titleScore + artistScore + durationScore;
}

async function matchTrackInCatalog(
  raw: ImportedRawTrack,
  signal?: AbortSignal,
): Promise<Track | null> {
  checkAbort(signal);
  const query = `${raw.title} ${raw.artists[0] || ""}`.trim();
  const results = await searchMusic(query, "track", signal).catch(() => []);
  const tracks: Track[] = [];
  for (const r of results) {
    if (r.type === "track") {
      tracks.push(r);
    }
  }
  if (!tracks.length) return null;

  let best: Track = tracks[0];
  let bestScore = scoreCandidate(raw, tracks[0]);
  for (let i = 1; i < Math.min(tracks.length, 6); i += 1) {
    const score = scoreCandidate(raw, tracks[i]);
    if (score > bestScore) {
      bestScore = score;
      best = tracks[i];
    }
  }
  return bestScore >= 28 ? best : tracks[0];
}

// ── Public entry point ──────────────────────────────────────────────────────

export async function importPlaylistFromUrl(
  rawUrl: string,
  options: {
    target?: "playlist" | "likes";
    isPublic?: boolean;
    signal?: AbortSignal;
    onProgress?: (progress: ImportProgress) => void;
    createPlaylist: (
      title: string,
      description?: string,
      isPublic?: boolean,
    ) => Promise<UserPlaylist>;
    likeTrack?: (track: Track) => Promise<void>;
  },
): Promise<ImportPlaylistResult> {
  const { target = "playlist", isPublic = false, signal, onProgress, createPlaylist, likeTrack } = options;
  const source = detectImportSource(rawUrl);

  onProgress?.({
    phase: "fetching",
    source,
    current: 0,
    total: 0,
    matched: 0,
    notFound: 0,
  });

  let fetched: ImportedSourcePlaylist;
  switch (source) {
    case "youtube":
      fetched = await fetchYoutubePlaylist(rawUrl);
      break;
    case "spotify":
      fetched = await fetchSpotifySource(rawUrl, signal);
      break;
    case "deezer":
      fetched = await fetchDeezerSource(rawUrl, signal);
      break;
    case "apple_music":
      fetched = await fetchAppleMusicSource(rawUrl, signal);
      break;
    case "soundcloud":
      fetched = await fetchSoundCloudSource(rawUrl, signal);
      break;
  }

  checkAbort(signal);

  let matchedTracks: Track[] = [];
  const notFoundTitles: string[] = [];
  const notFoundRawTracks: ImportedRawTrack[] = [];
  let totalSourceTracks = 0;

  if (fetched.directTracks) {
    matchedTracks = fetched.directTracks;
    totalSourceTracks = matchedTracks.length;
  } else {
    totalSourceTracks = fetched.rawTracks.length;
    const resolved: (Track | null)[] = new Array(totalSourceTracks).fill(null);
    let completed = 0;
    let matchedCount = 0;
    let notFoundCount = 0;
    let nextIndex = 0;

    const worker = async () => {
      while (true) {
        checkAbort(signal);
        const idx = nextIndex;
        nextIndex += 1;
        if (idx >= totalSourceTracks) return;
        const raw = fetched.rawTracks[idx];
        const found = await matchTrackInCatalog(raw, signal);
        resolved[idx] = found;
        completed += 1;
        if (found) matchedCount += 1;
        else notFoundCount += 1;
        onProgress?.({
          phase: "matching",
          source,
          title: fetched.title,
          current: completed,
          total: totalSourceTracks,
          matched: matchedCount,
          notFound: notFoundCount,
          currentTrackLabel: `${raw.title} · ${raw.artists[0] || ""}`,
        });
      }
    };

    const concurrency = Math.min(3, totalSourceTracks);
    await Promise.all(Array.from({ length: concurrency }, () => worker()));

    for (let i = 0; i < totalSourceTracks; i += 1) {
      const track = resolved[i];
      if (track) matchedTracks.push(track);
      else {
        notFoundTitles.push(fetched.rawTracks[i].title);
        notFoundRawTracks.push(fetched.rawTracks[i]);
      }
    }
  }

  checkAbort(signal);

  if (matchedTracks.length === 0) {
    throw new Error("No se encontraron coincidencias en el catálogo para las canciones de esta playlist.");
  }

  onProgress?.({
    phase: "saving",
    source,
    title: fetched.title,
    current: totalSourceTracks,
    total: totalSourceTracks,
    matched: matchedTracks.length,
    notFound: notFoundTitles.length,
  });

  let playlist: UserPlaylist | null = null;
  if (target === "likes" && likeTrack) {
    for (const track of matchedTracks) {
      checkAbort(signal);
      await likeTrack(track).catch(() => {});
    }
  } else {
    playlist = await createPlaylist(
      fetched.title,
      fetched.description || `Importada de ${IMPORT_SOURCE_LABELS[source]}`,
      isPublic,
    );
    await supabaseBackend.addTracksBatchToPlaylist(playlist.id, matchedTracks);
  }

  onProgress?.({
    phase: "done",
    source,
    title: fetched.title,
    current: totalSourceTracks,
    total: totalSourceTracks,
    matched: matchedTracks.length,
    notFound: notFoundTitles.length,
  });

  return {
    playlist,
    target,
    source,
    totalSourceTracks,
    importedCount: matchedTracks.length,
    notFoundCount: notFoundTitles.length,
    notFoundTitles,
    notFoundRawTracks,
    warning: fetched.warning,
  };
}
