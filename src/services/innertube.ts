import { getVisitorData, resetVisitorData } from "./visitorData";
import type {
  AlbumDetails,
  ArtistDetails,
  ArtistRelease,
  AudioCodec,
  AudioQuality,
  CatalogPlaylistDetails,
  Cover,
  ResolvedAudioStream,
  SearchResult,
  SearchType,
  Track,
  TrackArtist,
} from "@/types/models";

type JsonRecord = Record<string, unknown>;

interface InnertubeProfile {
  clientName: string;
  clientVersion: string;
  clientIdHeader: string;
  origin: string;
  userAgent?: string;
  includeUserAgentInContext?: boolean;
  extraContext?: Record<string, string | number>;
}

const WEB_REMIX_PROFILE: InnertubeProfile = {
  clientName: "WEB_REMIX",
  clientVersion: "1.20260911.08.00",
  clientIdHeader: "67",
  origin: "https://music.youtube.com",
  userAgent:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
};

const VISIONOS_PROFILE: InnertubeProfile = {
  clientName: "VISIONOS",
  clientVersion: "1.04",
  clientIdHeader: "101",
  origin: "https://music.youtube.com",
  userAgent:
    "com.google.visionos.youtube/1.04(RealityDevice17,1; U; CPU visionOS 26_6_0 like Mac OS X; en_US)",
  extraContext: {
    osName: "visionOS",
    osVersion: "26.6.0.23O770",
    deviceMake: "Apple",
    deviceModel: "RealityDevice17,1",
    platform: "MOBILE",
  },
};

const ANDROID_VR_PROFILE: InnertubeProfile = {
  clientName: "ANDROID_VR",
  clientVersion: "1.65.10",
  clientIdHeader: "28",
  origin: "https://www.youtube.com",
  userAgent:
    "com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip",
  includeUserAgentInContext: true,
  extraContext: {
    osName: "Android",
    osVersion: "12L",
    deviceMake: "Oculus",
    deviceModel: "Quest 3",
    androidSdkVersion: 32,
    buildId: "SQ3A.220605.009.A1",
    packageName: "com.google.android.apps.youtube.vr.oculus",
  },
};

const PLAYBACK_PROFILES: readonly InnertubeProfile[] = [
  VISIONOS_PROFILE,
  ANDROID_VR_PROFILE,
];

const SEARCH_PARAMS: Partial<Record<SearchType | "video", string>> = {
  track: "EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D",
  video: "EgWKAQIQAWoKEAkQBRAKEAMQBA%3D%3D",
  artist: "EgWKAQIgAWoKEAkQBRAKEAMQBA%3D%3D",
  album: "EgWKAQIYAWoKEAkQBRAKEAMQBA%3D%3D",
  playlist: "EgWKAQIoAWoKEAkQBRAKEAMQBA%3D%3D",
};

const LISTENERS_PATTERN = /[\d.,]+[KMBkmb]?\s*(?:monthly (?:audience|listeners)|oyentes mensuales|слушателей за месяц|слухачів за місяць)/i;
const PROBE_OFFSET = 1_048_576 + 4096;
const STREAM_CACHE_MARGIN_MS = 60_000;

interface CachedStreamEntry {
  stream: ResolvedAudioStream;
  expiresAtMs: number;
}

interface CachedMetaEntry<T = unknown> {
  value: T;
  expiresAtMs: number;
}

const META_CACHE_MAX = 80;
const SEARCH_TTL_MS = 10 * 60_000;
const DETAIL_TTL_MS = 30 * 60_000;
const RADIO_TTL_MS = 15 * 60_000;

const streamCache = new Map<string, CachedStreamEntry>();
const pendingPrefetches = new Map<string, Promise<ResolvedAudioStream | null>>();
const metaCache = new Map<string, CachedMetaEntry>();
const inflightMeta = new Map<string, Promise<unknown>>();

function readMetaCache<T>(key: string): T | null {
  const entry = metaCache.get(key);
  if (!entry) return null;
  if (Date.now() >= entry.expiresAtMs) {
    metaCache.delete(key);
    return null;
  }
  return entry.value as T;
}

function writeMetaCache<T>(key: string, value: T, ttlMs: number): T {
  if (metaCache.size >= META_CACHE_MAX) {
    const oldest = metaCache.keys().next().value;
    if (oldest) metaCache.delete(oldest);
  }
  metaCache.set(key, { value, expiresAtMs: Date.now() + ttlMs });
  return value;
}

async function cachedMetaCall<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
  skipCache = false,
): Promise<T> {
  if (!skipCache) {
    const hit = readMetaCache<T>(key);
    if (hit !== null) return hit;
    const inflight = inflightMeta.get(key);
    if (inflight) return inflight as Promise<T>;
  }
  const job = loader()
    .then((res) => writeMetaCache(key, res, ttlMs))
    .finally(() => {
      inflightMeta.delete(key);
    });
  inflightMeta.set(key, job);
  return job;
}

let lastWorkingProfile: InnertubeProfile | null = null;

function selectFormatOrder(
  quality: AudioQuality,
  preferredCodec: AudioCodec,
): number[] {
  // Always favor hardware-decoded AAC (mp4) on Android for fast start and zero stutters
  // unless the user explicitly selected Opus in non-low quality.
  if (quality === "low") {
    return [139, 140, 249, 250, 251];
  }
  if (quality === "standard") {
    return preferredCodec === "aac"
      ? [140, 139, 250, 251, 249]
      : [250, 140, 251, 249, 139];
  }
  return preferredCodec === "aac"
    ? [140, 139, 251, 250, 249]
    : [251, 140, 250, 249, 139];
}

function parseMonthlyListenersCount(value?: string): number | undefined {
  if (!value) return undefined;
  const match = value.match(/([\d.,]+)\s*([KMBkmb]|mill(?:ones|on|ions)?|mil)?/i);
  if (!match) return undefined;
  const raw = match[1].replace(/,/g, "");
  const num = Number.parseFloat(raw);
  if (!Number.isFinite(num)) return undefined;
  const suffix = (match[2] || "").toLowerCase();
  if (suffix.startsWith("b")) return Math.round(num * 1_000_000_000);
  if (suffix.startsWith("m")) return Math.round(num * 1_000_000);
  if (suffix === "k" || suffix === "mil") return Math.round(num * 1_000);
  return Math.round(num);
}

function isVerifiedArtist(monthlyListeners?: string): boolean {
  const count = parseMonthlyListenersCount(monthlyListeners);
  return count !== undefined && count >= 50_000;
}

function asRecord(value: unknown): JsonRecord | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonRecord)
    : undefined;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function findFirst(root: unknown, key: string): JsonRecord | undefined {
  if (!root || typeof root !== "object") return undefined;
  if (Array.isArray(root)) {
    for (const item of root) {
      const hit = findFirst(item, key);
      if (hit) return hit;
    }
    return undefined;
  }
  const rec = root as JsonRecord;
  if (rec[key]) return asRecord(rec[key]);
  for (const val of Object.values(rec)) {
    const hit = findFirst(val, key);
    if (hit) return hit;
  }
  return undefined;
}

function walkRecords(root: unknown, visit: (record: JsonRecord) => boolean): void {
  if (!root || typeof root !== "object") return;
  if (Array.isArray(root)) {
    for (const item of root) walkRecords(item, visit);
    return;
  }
  const rec = root as JsonRecord;
  if (visit(rec)) return;
  for (const val of Object.values(rec)) walkRecords(val, visit);
}

function getRuns(value: unknown): JsonRecord[] {
  return asArray(asRecord(value)?.runs)
    .map(asRecord)
    .filter((r): r is JsonRecord => Boolean(r));
}

function getText(value: unknown): string | undefined {
  const rec = asRecord(value);
  if (typeof rec?.simpleText === "string" && rec.simpleText.trim()) {
    return rec.simpleText.trim();
  }
  const joined = getRuns(value)
    .map((r) => r.text)
    .filter((t): t is string => typeof t === "string")
    .join("")
    .trim();
  return joined || undefined;
}

function getBrowseEndpoint(value: unknown): JsonRecord | undefined {
  return asRecord(asRecord(asRecord(value)?.navigationEndpoint)?.browseEndpoint);
}

function getPageType(endpoint: JsonRecord | undefined): string | undefined {
  const cfg = asRecord(
    asRecord(endpoint?.browseEndpointContextSupportedConfigs)
      ?.browseEndpointContextMusicConfig,
  );
  return typeof cfg?.pageType === "string" ? cfg.pageType : undefined;
}

function isArtistPage(pageType: string | undefined): boolean {
  return (
    pageType === "MUSIC_PAGE_TYPE_ARTIST" ||
    pageType === "MUSIC_PAGE_TYPE_USER_CHANNEL"
  );
}

function runsToArtists(
  runs: JsonRecord[],
  accept: (pageType: string | undefined) => boolean = isArtistPage,
): TrackArtist[] {
  return runs.flatMap((run) => {
    const endpoint = getBrowseEndpoint(run);
    const name = typeof run.text === "string" ? run.text.trim() : "";
    return accept(getPageType(endpoint)) &&
      typeof endpoint?.browseId === "string" &&
      name
      ? [{ id: endpoint.browseId, name }]
      : [];
  });
}

function runsToAlbum(runs: JsonRecord[]): { id: string; title: string } | undefined {
  const run = runs.find(
    (r) => getPageType(getBrowseEndpoint(r)) === "MUSIC_PAGE_TYPE_ALBUM",
  );
  const endpoint = run ? getBrowseEndpoint(run) : undefined;
  return typeof endpoint?.browseId === "string" && typeof run?.text === "string"
    ? { id: endpoint.browseId, title: run.text }
    : undefined;
}

function yearFromRuns(value: unknown): number | undefined {
  return getRuns(value)
    .map((r) =>
      typeof r.text === "string" && /^\d{4}$/.test(r.text)
        ? Number(r.text)
        : undefined,
    )
    .find((y): y is number => y !== undefined);
}

const ARTWORK_HOST = /(?:[a-zA-Z0-9_-]+\.googleusercontent\.com|yt3\.ggpht\.com)/i;

function toSquareArtworkUrl(url: string, size = 512): string {
  if (!ARTWORK_HOST.test(url)) return url;
  const suffix = size === 0 ? "=s0" : `=w${size}-h${size}-l90-rj`;
  if (/=w\d+-h\d+/.test(url)) {
    return url.replace(/=w\d+-h\d+(?:-[a-zA-Z0-9_-]+)*/, suffix);
  }
  if (/=s\d+/.test(url)) {
    return url.replace(/=s\d+(?:-[a-zA-Z0-9_-]+)*/, suffix);
  }
  return `${url}${suffix}`;
}

function coverFromThumbnail(
  thumbnail: unknown,
  opts: { isArtist?: boolean; size?: number } = {},
): Cover | undefined {
  const rec = asRecord(thumbnail);
  const inner =
    asRecord(asRecord(rec?.musicThumbnailRenderer)?.thumbnail) ?? rec;
  const entries = asArray(inner?.thumbnails)
    .map(asRecord)
    .flatMap((e) =>
      e && typeof e.url === "string"
        ? [
            {
              url: e.url,
              width: typeof e.width === "number" ? e.width : 0,
              height: typeof e.height === "number" ? e.height : 0,
            },
          ]
        : [],
    );
  if (entries.length === 0) return undefined;
  entries.sort((a, b) => Math.max(b.width, b.height) - Math.max(a.width, a.height));
  const best = entries[0];
  const size = opts.size ?? (opts.isArtist ? 720 : 512);
  const url = ARTWORK_HOST.test(best.url)
    ? toSquareArtworkUrl(best.url, size)
    : best.url;
  return { url, width: size, height: size };
}

function videoThumbnailCover(videoId: string): Cover {
  return {
    url: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    width: 480,
    height: 360,
  };
}

function hasExplicitBadge(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(hasExplicitBadge);
  const rec = asRecord(value);
  if (!rec) return false;
  if (
    asRecord(asRecord(rec.musicInlineBadgeRenderer)?.icon)?.iconType ===
    "MUSIC_EXPLICIT_BADGE"
  ) {
    return true;
  }
  return Object.values(rec).some(hasExplicitBadge);
}

function parseDurationMs(value: string): number | undefined {
  const parts = value.trim().split(":");
  if (parts.length < 2 || parts.length > 3) return undefined;
  if (parts.some((p) => !/^\d{1,3}$/.test(p))) return undefined;
  const nums = parts.map(Number);
  const sec = nums[nums.length - 1];
  const min = nums[nums.length - 2];
  const hr = parts.length === 3 ? nums[0] : 0;
  if (sec > 59 || (parts.length === 3 && min > 59)) return undefined;
  const total = hr * 3600 + min * 60 + sec;
  return total > 0 ? total * 1000 : undefined;
}

function durationFromRuns(runs: JsonRecord[]): number {
  for (const run of runs) {
    if (typeof run.text === "string") {
      const ms = parseDurationMs(run.text);
      if (ms) return ms;
    }
  }
  return 0;
}

function columnText(
  renderer: JsonRecord,
  key: string,
  rendererKey: string,
  index: number,
): JsonRecord | undefined {
  const col = asRecord(asArray(renderer[key])[index]);
  return asRecord(asRecord(col?.[rendererKey])?.text);
}

function watchVideoId(value: unknown): string | undefined {
  const id = asRecord(asRecord(value)?.watchEndpoint)?.videoId;
  return typeof id === "string" ? id : undefined;
}

function mapTrack(raw: unknown, fallbackArtists: TrackArtist[] = []): Track | null {
  const item = asRecord(raw);
  const renderer = asRecord(item?.musicResponsiveListItemRenderer) ?? item;
  if (!renderer) return null;

  const titleCol = columnText(
    renderer,
    "flexColumns",
    "musicResponsiveListItemFlexColumnRenderer",
    0,
  );
  const title = getText(titleCol) ?? getText(renderer.title);
  const titleRun = getRuns(titleCol)[0];
  const overlay = asRecord(
    asRecord(asRecord(renderer.overlay)?.musicItemThumbnailOverlayRenderer)?.content,
  );
  const playBtn = asRecord(overlay?.musicPlayButtonRenderer);

  const id =
    (typeof asRecord(renderer.playlistItemData)?.videoId === "string"
      ? (asRecord(renderer.playlistItemData)?.videoId as string)
      : undefined) ??
    watchVideoId(titleRun?.navigationEndpoint) ??
    watchVideoId(playBtn?.playNavigationEndpoint) ??
    watchVideoId(renderer.onTap) ??
    watchVideoId(renderer.navigationEndpoint);

  if (!id || !title) return null;

  const flexRuns = asArray(renderer.flexColumns).flatMap((_, i) =>
    getRuns(
      columnText(
        renderer,
        "flexColumns",
        "musicResponsiveListItemFlexColumnRenderer",
        i,
      ),
    ),
  );
  const fixedRuns = asArray(renderer.fixedColumns).flatMap((_, i) =>
    getRuns(
      columnText(
        renderer,
        "fixedColumns",
        "musicResponsiveListItemFixedColumnRenderer",
        i,
      ),
    ),
  );

  const rowArtists = runsToArtists(flexRuns);
  let artists: TrackArtist[];
  if (rowArtists.length > 0) {
    artists = rowArtists;
  } else if (fallbackArtists.length > 0) {
    artists = fallbackArtists;
  } else {
    const col1Runs = getRuns(
      columnText(
        renderer,
        "flexColumns",
        "musicResponsiveListItemFlexColumnRenderer",
        1,
      ),
    );
    const first = col1Runs.find(
      (r) => typeof r.text === "string" && r.text.trim() && r.text.trim() !== "•",
    );
    artists = [
      {
        id: "unknown",
        name: typeof first?.text === "string" ? first.text.trim() : "Artista desconocido",
      },
    ];
  }

  return {
    id,
    title,
    artists,
    album: runsToAlbum(flexRuns),
    durationMs: durationFromRuns([...flexRuns, ...fixedRuns]),
    cover: coverFromThumbnail(renderer.thumbnail) ?? videoThumbnailCover(id),
    explicit: hasExplicitBadge(renderer),
  };
}

function mapQueueTrack(raw: unknown): Track | null {
  const renderer =
    asRecord(asRecord(raw)?.playlistPanelVideoRenderer) ?? asRecord(raw);
  if (!renderer) return null;
  const id = typeof renderer.videoId === "string" ? renderer.videoId : undefined;
  const title = getText(renderer.title);
  if (!id || !title) return null;

  const bylineRuns = getRuns(renderer.longBylineText ?? renderer.shortBylineText);
  const artists = runsToArtists(bylineRuns);
  const fallbackName = bylineRuns.find(
    (r) => typeof r.text === "string" && r.text.trim() && r.text.trim() !== "•",
  )?.text;

  return {
    id,
    title,
    artists:
      artists.length > 0
        ? artists
        : [
            {
              id: "unknown",
              name: typeof fallbackName === "string" ? fallbackName.trim() : "Artista",
            },
          ],
    durationMs: parseDurationMs(getText(renderer.lengthText) ?? "") ?? 0,
    cover: coverFromThumbnail(renderer.thumbnail) ?? videoThumbnailCover(id),
    album: runsToAlbum(bylineRuns),
  };
}

export async function postInnertube(
  endpoint: "search" | "browse" | "next" | "player",
  body: Record<string, unknown>,
  options: { profile?: InnertubeProfile; signal?: AbortSignal } = {},
): Promise<unknown> {
  const profile = options.profile ?? WEB_REMIX_PROFILE;
  const visitorData = await getVisitorData().catch(() => "");
  const url = `${profile.origin}/youtubei/v1/${endpoint}?prettyPrint=false`;

  const headers: Record<string, string> = {
    "content-type": "application/json",
    accept: "application/json",
    "x-youtube-client-name": profile.clientIdHeader,
    "x-youtube-client-version": profile.clientVersion,
    Origin: profile.origin,
    Referer: `${profile.origin}/`,
    ...(profile.userAgent ? { "User-Agent": profile.userAgent } : {}),
    ...(visitorData ? { "x-goog-visitor-id": visitorData } : {}),
  };

  const payload = {
    ...body,
    context: {
      client: {
        clientName: profile.clientName,
        clientVersion: profile.clientVersion,
        hl: "es",
        gl: "US",
        ...(visitorData ? { visitorData } : {}),
        ...(profile.includeUserAgentInContext && profile.userAgent
          ? { userAgent: profile.userAgent }
          : {}),
        ...profile.extraContext,
      },
      user: { lockedSafetyMode: false },
    },
  };

  const timeoutCtrl = new AbortController();
  const timer = setTimeout(() => timeoutCtrl.abort(), 15_000);
  const externalSignal = options.signal;
  const onExternalAbort = () => timeoutCtrl.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      throw new Error("Solicitud cancelada.");
    }
    externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }

  try {
    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: timeoutCtrl.signal,
    });

    if (!response.ok) {
      throw new Error(`YouTube Music ${endpoint} falló (HTTP ${response.status}).`);
    }

    return await response.json();
  } catch (err) {
    if (timeoutCtrl.signal.aborted && !externalSignal?.aborted) {
      throw new Error(`YouTube Music ${endpoint} tardó demasiado en responder.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener("abort", onExternalAbort);
  }
}

function mapCardShelf(raw: unknown): SearchResult | null {
  const card = asRecord(asRecord(raw)?.musicCardShelfRenderer) ?? asRecord(raw);
  if (!card || !card.title) return null;
  const title = getText(card.title);
  if (!title) return null;

  const endpoint = asRecord(card.title && asRecord(getRuns(card.title)[0])?.navigationEndpoint);
  const videoId = watchVideoId(endpoint) ?? watchVideoId(card.onTap);
  if (videoId) {
    const subtitleRuns = getRuns(card.subtitle);
    const artists = runsToArtists(subtitleRuns);
    return {
      type: "track",
      id: videoId,
      title,
      artists:
        artists.length > 0
          ? artists
          : [
              {
                id: "unknown",
                name:
                  subtitleRuns.find(
                    (r) =>
                      typeof r.text === "string" &&
                      r.text.trim() &&
                      r.text.trim() !== "•" &&
                      !/^(song|canción|video|vídeo)$/i.test(r.text.trim()),
                  )?.text as string || "Artista",
              },
            ],
      durationMs: durationFromRuns(subtitleRuns),
      cover: coverFromThumbnail(card.thumbnail) ?? videoThumbnailCover(videoId),
    };
  }

  const browseEndpoint =
    asRecord(endpoint?.browseEndpoint) ??
    asRecord(asRecord(card.onTap)?.browseEndpoint);
  const browseId =
    typeof browseEndpoint?.browseId === "string" ? browseEndpoint.browseId : undefined;
  const pageType = getPageType(browseEndpoint);
  if (!browseId) return null;

  if (pageType === "MUSIC_PAGE_TYPE_ARTIST") {
    return {
      type: "artist",
      id: browseId,
      name: title,
      cover: coverFromThumbnail(card.thumbnail, { isArtist: true }),
    };
  }
  if (pageType === "MUSIC_PAGE_TYPE_ALBUM") {
    const subtitleRuns = getRuns(card.subtitle);
    return {
      type: "album",
      id: browseId,
      title,
      artists: runsToArtists(subtitleRuns, (t) => t === "MUSIC_PAGE_TYPE_ARTIST"),
      year: yearFromRuns(card.subtitle),
      cover: coverFromThumbnail(card.thumbnail),
    };
  }
  if (pageType === "MUSIC_PAGE_TYPE_PLAYLIST") {
    return {
      type: "playlist",
      id: browseId,
      title,
      cover: coverFromThumbnail(card.thumbnail),
    };
  }
  return null;
}

function mapSearchItem(raw: unknown): SearchResult | null {
  const rec = asRecord(raw);
  if (rec?.musicCardShelfRenderer) return mapCardShelf(rec.musicCardShelfRenderer);
  const track = mapTrack(raw);
  if (track) return { type: "track", ...track };

  const renderer = asRecord(rec?.musicResponsiveListItemRenderer);
  if (!renderer) return null;
  const endpoint = getBrowseEndpoint(renderer);
  const browseId = typeof endpoint?.browseId === "string" ? endpoint.browseId : undefined;
  const pageType = getPageType(endpoint);
  const title = getText(
    columnText(renderer, "flexColumns", "musicResponsiveListItemFlexColumnRenderer", 0),
  );
  if (!browseId || !title) return null;

  const meta = getRuns(
    columnText(renderer, "flexColumns", "musicResponsiveListItemFlexColumnRenderer", 1),
  );

  if (pageType === "MUSIC_PAGE_TYPE_ARTIST") {
    return {
      type: "artist",
      id: browseId,
      name: title,
      cover: coverFromThumbnail(renderer.thumbnail, { isArtist: true }),
    };
  }
  if (pageType === "MUSIC_PAGE_TYPE_ALBUM") {
    return {
      type: "album",
      id: browseId,
      title,
      artists: runsToArtists(meta, (t) => t === "MUSIC_PAGE_TYPE_ARTIST"),
      year: meta
        .map((r) =>
          typeof r.text === "string" && /^\d{4}$/.test(r.text)
            ? Number(r.text)
            : undefined,
        )
        .find((y): y is number => y !== undefined),
      cover: coverFromThumbnail(renderer.thumbnail),
    };
  }
  if (pageType === "MUSIC_PAGE_TYPE_PLAYLIST") {
    const author = meta
      .map((r) => (typeof r.text === "string" ? r.text.trim() : ""))
      .find(Boolean);
    return {
      type: "playlist",
      id: browseId,
      title,
      author,
      cover: coverFromThumbnail(renderer.thumbnail),
    };
  }
  return null;
}

export async function searchMusic(
  query: string,
  type: SearchType = "all",
  signal?: AbortSignal,
): Promise<SearchResult[]> {
  const clean = query.trim();
  if (!clean) return [];

  const cacheKey = `search:${type}:${clean.toLowerCase()}`;
  const cached = readMetaCache<SearchResult[]>(cacheKey);
  if (cached) return cached;

  const params = type === "all" ? undefined : SEARCH_PARAMS[type];
  const body = await postInnertube(
    "search",
    { query: clean, ...(params ? { params } : {}) },
    { signal },
  );

  const tabs = asArray(
    asRecord(asRecord(asRecord(body)?.contents)?.tabbedSearchResultsRenderer)?.tabs,
  );
  const tabContent = asRecord(asRecord(asRecord(tabs[0])?.tabRenderer)?.content);
  const sections = asArray(asRecord(tabContent?.sectionListRenderer)?.contents);

  const items: unknown[] = [];
  for (const section of sections) {
    const rec = asRecord(section);
    const cardShelf = asRecord(rec?.musicCardShelfRenderer);
    if (cardShelf) {
      items.push({ musicCardShelfRenderer: cardShelf });
      items.push(...asArray(cardShelf.contents));
      continue;
    }
    const shelf = asRecord(rec?.musicShelfRenderer);
    if (Array.isArray(shelf?.contents)) {
      items.push(...shelf.contents);
      continue;
    }
    items.push(...asArray(asRecord(rec?.itemSectionRenderer)?.contents));
  }

  const results: SearchResult[] = [];
  const seen = new Set<string>();
  for (const raw of items) {
    const mapped = mapSearchItem(raw);
    if (!mapped) continue;
    if (type !== "all" && mapped.type !== type) continue;
    const key = `${mapped.type}:${mapped.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    results.push(mapped);
  }
  return writeMetaCache(cacheKey, results, SEARCH_TTL_MS);
}

function browseTracks(body: unknown, fallbackArtists: TrackArtist[] = []): Track[] {
  const tracks: Track[] = [];
  const seen = new Set<string>();
  walkRecords(body, (record) => {
    if (!record.musicResponsiveListItemRenderer) return false;
    const t = mapTrack(record, fallbackArtists);
    if (t && !seen.has(t.id)) {
      seen.add(t.id);
      tracks.push(t);
    }
    return true;
  });
  return tracks;
}

export async function getAlbumDetails(
  albumId: string,
  signal?: AbortSignal,
): Promise<AlbumDetails> {
  return cachedMetaCall(`album:${albumId}`, DETAIL_TTL_MS, async () => {
    const body = await postInnertube("browse", { browseId: albumId }, { signal });
    const header = findFirst(body, "musicResponsiveHeaderRenderer");
    const title = getText(header?.title) || "Álbum";
    const artists = runsToArtists(
      getRuns(header?.straplineTextOne),
      (t) => t === "MUSIC_PAGE_TYPE_ARTIST",
    );
    const cover = coverFromThumbnail(header?.thumbnail);
    const year = yearFromRuns(header?.subtitle);
    const tracks = browseTracks(body, artists).map((t) => ({
      ...t,
      cover: cover ?? t.cover,
      album: t.album ?? { id: albumId, title },
    }));
    return {
      type: "album",
      id: albumId,
      title,
      artists: artists.length > 0 ? artists : [{ id: "unknown", name: "Artista" }],
      year,
      cover,
      tracks,
    };
  });
}

export async function getCatalogPlaylistDetails(
  playlistId: string,
  signal?: AbortSignal,
): Promise<CatalogPlaylistDetails> {
  return cachedMetaCall(`playlist:${playlistId}`, DETAIL_TTL_MS, async () => {
    const browseId = /^(VL|MPRE|UC|FE)/.test(playlistId)
      ? playlistId
      : `VL${playlistId}`;
    const body = await postInnertube("browse", { browseId }, { signal });
    const header = findFirst(body, "musicResponsiveHeaderRenderer");
    const title = getText(header?.title) || "Playlist";
    const cover = coverFromThumbnail(header?.thumbnail);
    const description = getText(header?.description);
    const tracks = browseTracks(body);
    return {
      type: "playlist",
      id: playlistId,
      title,
      description,
      cover,
      tracks,
    };
  });
}

function parseMonthlyListeners(
  header: JsonRecord | undefined,
): string | undefined {
  if (!header) return undefined;
  const direct = getText(header.monthlyListenerCount);
  if (direct) return direct;
  const label = asRecord(
    asRecord(asRecord(header.monthlyListenerCount)?.accessibility)
      ?.accessibilityData,
  )?.label;
  if (typeof label === "string" && label.trim()) return label.trim();
  return (
    getText(header.subtitle)?.match(LISTENERS_PATTERN)?.[0] ??
    getText(header.secondSubtitle)?.match(LISTENERS_PATTERN)?.[0]
  );
}

function mapReleaseItem(raw: unknown): ArtistRelease | null {
  const item = asRecord(asRecord(raw)?.musicTwoRowItemRenderer);
  const titleRun = getRuns(item?.title)[0];
  const endpoint =
    asRecord(asRecord(titleRun?.navigationEndpoint)?.browseEndpoint) ??
    asRecord(asRecord(item?.navigationEndpoint)?.browseEndpoint);
  const title = getText(item?.title);
  if (
    getPageType(endpoint) !== "MUSIC_PAGE_TYPE_ALBUM" ||
    typeof endpoint?.browseId !== "string" ||
    !title
  ) {
    return null;
  }
  const year = yearFromRuns(item?.subtitle);
  const cover = coverFromThumbnail(item?.thumbnailRenderer);
  return {
    id: endpoint.browseId,
    title,
    ...(year ? { year } : {}),
    ...(cover ? { cover } : {}),
    explicit: hasExplicitBadge(item),
  };
}

function mapArtistReleases(body: unknown): {
  albums: ArtistRelease[];
  singles: ArtistRelease[];
} {
  const albums: ArtistRelease[] = [];
  const singles: ArtistRelease[] = [];
  const seen = new Set<string>();
  walkRecords(body, (record) => {
    const carousel = asRecord(record.musicCarouselShelfRenderer);
    if (!carousel) return false;
    const header = asRecord(
      asRecord(carousel.header)?.musicCarouselShelfBasicHeaderRenderer,
    );
    const shelfTitle = getText(header?.title)?.toLowerCase() ?? "";
    const isAlbums = shelfTitle === "albums" || shelfTitle === "álbumes";
    const isSingles =
      shelfTitle === "singles & eps" ||
      shelfTitle === "sencillos y eps" ||
      shelfTitle === "singles";
    if (!isAlbums && !isSingles) return true;

    for (const raw of asArray(carousel.contents)) {
      const release = mapReleaseItem(raw);
      if (!release || seen.has(release.id)) continue;
      seen.add(release.id);
      if (isAlbums) {
        albums.push({ ...release, releaseType: "album" });
      } else {
        const sub = getRuns(asRecord(asRecord(raw)?.musicTwoRowItemRenderer)?.subtitle)[0]?.text;
        const releaseType =
          typeof sub === "string" && sub.trim().toLowerCase() === "ep"
            ? "ep"
            : "single";
        singles.push({ ...release, releaseType });
      }
    }
    return true;
  });
  return { albums, singles };
}

function findArtistTopSongsBrowse(
  body: unknown,
): { browseId: string; params?: string } | undefined {
  let found: { browseId: string; params?: string } | undefined;
  walkRecords(body, (record) => {
    if (found) return true;
    const shelf = asRecord(record.musicShelfRenderer);
    if (!shelf) return false;
    const titleRun = getRuns(shelf.title)[0];
    const endpoint =
      asRecord(asRecord(titleRun?.navigationEndpoint)?.browseEndpoint) ??
      asRecord(asRecord(shelf.bottomEndpoint)?.browseEndpoint);
    if (typeof endpoint?.browseId !== "string") return false;
    found = {
      browseId: endpoint.browseId,
      ...(typeof endpoint.params === "string" ? { params: endpoint.params } : {}),
    };
    return true;
  });
  return found;
}

export async function getArtistDetails(
  artistId: string,
  signal?: AbortSignal,
): Promise<ArtistDetails> {
  return cachedMetaCall(`artist:${artistId}`, DETAIL_TTL_MS, async () => {
    const body = await postInnertube("browse", { browseId: artistId }, { signal });
    const header =
      findFirst(body, "musicImmersiveHeaderRenderer") ??
      findFirst(body, "musicVisualHeaderRenderer") ??
      findFirst(body, "musicHeaderRenderer") ??
      findFirst(body, "musicResponsiveHeaderRenderer");
    const name = getText(header?.title) || "Artista";
    const description = getText(header?.description);
    const monthlyListeners = parseMonthlyListeners(header);
    const cover = coverFromThumbnail(header?.thumbnail, { isArtist: true, size: 512 });
    const releases = mapArtistReleases(body);
    let tracks = browseTracks(body, [{ id: artistId, name }]);

    const topSongs = findArtistTopSongsBrowse(body);
    if (topSongs) {
      const expanded = await postInnertube(
        "browse",
        {
          browseId: topSongs.browseId,
          ...(topSongs.params ? { params: topSongs.params } : {}),
        },
        { signal },
      )
        .then((tb) => browseTracks(tb, [{ id: artistId, name }]))
        .catch(() => []);
      if (expanded.length > tracks.length) {
        tracks = expanded;
      }
    }

    return {
      type: "artist",
      id: artistId,
      name,
      verified: isVerifiedArtist(monthlyListeners),
      ...(monthlyListeners ? { monthlyListeners } : {}),
      description,
      cover,
      tracks,
      albums: releases.albums,
      singles: releases.singles,
    };
  });
}

export async function getRadioTracks(
  videoId: string,
  limit = 20,
  signal?: AbortSignal,
): Promise<Track[]> {
  const cleanId = videoId.replace(/^yt:/, "");
  return cachedMetaCall(`radio:${cleanId}:${limit}`, RADIO_TTL_MS, async () => {
    let body = await postInnertube(
      "next",
      { videoId: cleanId, playlistId: `RDAMVM${cleanId}` },
      { signal },
    );
    let items: unknown[] = [];
    walkRecords(body, (rec) => {
      const panel = asRecord(rec.playlistPanelRenderer);
      if (panel && Array.isArray(panel.contents)) {
        items = panel.contents;
        return true;
      }
      return false;
    });

    if (items.length === 0) {
      body = await postInnertube("next", { videoId: cleanId }, { signal });
      walkRecords(body, (rec) => {
        const panel = asRecord(rec.playlistPanelRenderer);
        if (panel && Array.isArray(panel.contents)) {
          items = panel.contents;
          return true;
        }
        return false;
      });
    }

    const tracks: Track[] = [];
    const seen = new Set<string>([cleanId]);
    for (const raw of items) {
      const t = mapQueueTrack(raw);
      if (t && !seen.has(t.id)) {
        seen.add(t.id);
        tracks.push(t);
        if (tracks.length >= limit) break;
      }
    }
    return tracks;
  });
}

async function assertStreamReachable(
  url: string,
  contentLength: number | undefined,
  signal?: AbortSignal,
): Promise<void> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 2500);
  const onAbort = () => ctrl.abort();
  signal?.addEventListener("abort", onAbort, { once: true });
  try {
    const probe = new URL(url);
    const offset = contentLength && contentLength > PROBE_OFFSET ? PROBE_OFFSET : 0;
    probe.searchParams.set("range", `${offset}-${offset}`);
    const response = await fetch(probe.toString(), { signal: ctrl.signal });
    if (!response.ok) {
      throw new Error(`Stream rechazado (HTTP ${response.status}).`);
    }
  } catch (err) {
    if (signal?.aborted) throw err;
    throw err;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

export interface ResolveStreamOptions {
  preferAac?: boolean;
  preferredCodec?: AudioCodec;
  quality?: AudioQuality;
  skipCache?: boolean;
  signal?: AbortSignal;
}

export function getCachedStream(
  trackId: string,
  quality: AudioQuality = "high",
  codec: AudioCodec = "aac",
): ResolvedAudioStream | null {
  const videoId = trackId.replace(/^yt:/, "");
  const key = `${videoId}:${quality}:${codec}`;
  const entry = streamCache.get(key);
  if (!entry) return null;
  if (Date.now() >= entry.expiresAtMs - STREAM_CACHE_MARGIN_MS) {
    streamCache.delete(key);
    return null;
  }
  return entry.stream;
}

export function invalidateCachedStream(trackId: string): void {
  const videoId = trackId.replace(/^yt:/, "");
  for (const key of Array.from(streamCache.keys())) {
    if (key.startsWith(`${videoId}:`)) streamCache.delete(key);
  }
}

export function prefetchAudioStream(
  trackId: string,
  options: Omit<ResolveStreamOptions, "signal"> = {},
): void {
  const videoId = trackId.replace(/^yt:/, "");
  const quality = options.quality ?? "high";
  const codec: AudioCodec =
    options.preferredCodec ?? (options.preferAac === false ? "opus" : "aac");
  const key = `${videoId}:${quality}:${codec}`;
  if (getCachedStream(trackId, quality, codec) || pendingPrefetches.has(key)) {
    return;
  }
  const job = resolveAudioStream(trackId, {
    quality,
    preferredCodec: codec,
    skipCache: true,
  })
    .then((s) => s)
    .catch(() => null)
    .finally(() => {
      pendingPrefetches.delete(key);
    });
  pendingPrefetches.set(key, job);
}

export async function pingInnertube(): Promise<{ ok: boolean; latencyMs: number }> {
  const start = Date.now();
  try {
    await searchMusic("music", "track");
    return { ok: true, latencyMs: Date.now() - start };
  } catch {
    return { ok: false, latencyMs: Date.now() - start };
  }
}

export async function resolveAudioStream(
  trackId: string,
  options: ResolveStreamOptions = {},
): Promise<ResolvedAudioStream> {
  const videoId = trackId.replace(/^yt:/, "");
  const quality: AudioQuality = options.quality ?? "high";
  const codec: AudioCodec =
    options.preferredCodec ?? (options.preferAac === false ? "opus" : "aac");
  const cacheKey = `${videoId}:${quality}:${codec}`;

  if (!options.skipCache) {
    const cached = getCachedStream(trackId, quality, codec);
    if (cached) return cached;
    const inflight = pendingPrefetches.get(cacheKey);
    if (inflight) {
      const result = await inflight;
      if (result) return result;
    }
  }

  const ordered = lastWorkingProfile
    ? [
        lastWorkingProfile,
        ...PLAYBACK_PROFILES.filter((p) => p !== lastWorkingProfile),
      ]
    : PLAYBACK_PROFILES;

  const order = selectFormatOrder(quality, codec);
  const errors: string[] = [];

  for (const profile of ordered) {
    try {
      const req = () =>
        postInnertube(
          "player",
          { videoId, contentCheckOk: true, racyCheckOk: true },
          { profile, signal: options.signal },
        );

      let response = await req();
      const status = asRecord(asRecord(response)?.playabilityStatus);
      if (status?.status === "LOGIN_REQUIRED") {
        resetVisitorData();
        response = await req();
      }

      const finalStatus = asRecord(asRecord(response)?.playabilityStatus);
      if (finalStatus && finalStatus.status !== "OK") {
        throw new Error(
          typeof finalStatus.reason === "string" && finalStatus.reason
            ? finalStatus.reason
            : `Estado ${String(finalStatus.status)}`,
        );
      }

      const streamingData = asRecord(asRecord(response)?.streamingData);
      const rawFormats = asArray(streamingData?.adaptiveFormats).map(asRecord);
      const formats = rawFormats.filter((f): f is JsonRecord => {
        if (!f) return false;
        return (
          typeof f.itag === "number" &&
          typeof f.url === "string" &&
          typeof f.mimeType === "string" &&
          f.mimeType.startsWith("audio/")
        );
      });

      if (formats.length === 0) {
        const hasCipheredAudio = rawFormats.some(
          (f) =>
            f &&
            typeof f.mimeType === "string" &&
            f.mimeType.startsWith("audio/") &&
            (typeof f.signatureCipher === "string" || typeof f.cipher === "string"),
        );
        throw new Error(
          hasCipheredAudio
            ? `${profile.clientName} devolvió solo formatos cifrados (signatureCipher).`
            : `${profile.clientName} no devolvió formatos de audio.`,
        );
      }

      let chosen: JsonRecord | undefined;
      for (const itag of order) {
        chosen = formats.find((f) => f.itag === itag);
        if (chosen) break;
      }
      if (!chosen) {
        chosen = [...formats].sort(
          (a, b) =>
            (Number(b.bitrate) || Number(b.averageBitrate) || 0) -
            (Number(a.bitrate) || Number(a.averageBitrate) || 0),
        )[0];
      }

      const url = String(chosen.url);
      const mimeType = String(chosen.mimeType).split(";")[0]?.trim() || "audio/mp4";
      const isOpus = mimeType.includes("opus") || mimeType.includes("webm");
      const contentLength = Number(chosen.contentLength) || undefined;

      // Skip redundant probe round-trip once a working profile is confirmed (cuts startup latency dramatically).
      // If ExoPlayer hits an error, playerStore automatically retries with skipCache=true.
      if (lastWorkingProfile !== profile || options.skipCache) {
        await assertStreamReachable(url, contentLength, options.signal);
      }

      let expiresAt: string | null = null;
      let expiresAtMs = Date.now() + 4 * 60 * 60 * 1000;
      try {
        const expire = Number(new URL(url).searchParams.get("expire"));
        if (Number.isFinite(expire) && expire > 0) {
          expiresAtMs = expire * 1000;
          expiresAt = new Date(expiresAtMs).toISOString();
        }
      } catch {
        // ignore
      }

      const resolved: ResolvedAudioStream = {
        url,
        mimeType,
        codec: isOpus ? "opus" : "aac",
        bitrate: Number(chosen.bitrate) || Number(chosen.averageBitrate) || 128000,
        itag: Number(chosen.itag),
        expiresAt,
        contentLength,
      };

      if (streamCache.size > 40) {
        const firstKey = streamCache.keys().next().value;
        if (firstKey) streamCache.delete(firstKey);
      }
      streamCache.set(cacheKey, { stream: resolved, expiresAtMs });
      lastWorkingProfile = profile;
      return resolved;
    } catch (err) {
      if (options.signal?.aborted) throw err;
      errors.push(`${profile.clientName}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  throw new Error(`No se pudo reproducir la pista (${errors.join(" | ")})`);
}
