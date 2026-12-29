import { getCachedJson, readJson, setJsonDebounced, STORAGE_KEYS } from "@/services/storage";
import type { LyricLine, LyricsCandidate, LyricsData, LyricWord } from "@/types/models";

const LRC_LINE_RE = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const LRC_WORD_RE = /<(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?>\s*([^<]+)/g;
const MAX_PERSISTED_LYRICS = 80;

const memoryCache = new Map<string, LyricsData>();
let diskLoaded = false;

function toMs(mins: string, secs: string, fracRaw?: string): number {
  const ms = Number((fracRaw || "0").padEnd(3, "0").slice(0, 3));
  return (Number(mins) * 60 + Number(secs)) * 1000 + ms;
}

function parseWordTimestamps(lineBody: string): { cleanText: string; words?: LyricWord[] } {
  LRC_WORD_RE.lastIndex = 0;
  const words: LyricWord[] = [];
  let match: RegExpExecArray | null;
  while ((match = LRC_WORD_RE.exec(lineBody)) !== null) {
    const text = match[4].trim();
    if (!text) continue;
    words.push({
      timeMs: toMs(match[1], match[2], match[3]),
      text,
    });
  }
  if (words.length === 0) {
    return { cleanText: lineBody.trim() };
  }
  return {
    cleanText: words.map((w) => w.text).join(" ").trim(),
    words,
  };
}

export function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  for (const rawLine of lrc.split(/\r?\n/)) {
    const timestamps: number[] = [];
    LRC_LINE_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = LRC_LINE_RE.exec(rawLine)) !== null) {
      timestamps.push(toMs(match[1], match[2], match[3]));
    }
    if (timestamps.length === 0) continue;
    const body = rawLine.replace(LRC_LINE_RE, "");
    const { cleanText, words } = parseWordTimestamps(body);
    for (const timeMs of timestamps) {
      lines.push({
        timeMs,
        text: cleanText,
        ...(words ? { words } : {}),
      });
    }
  }
  lines.sort((a, b) => a.timeMs - b.timeMs);
  return lines;
}

async function ensureDiskCacheLoaded(): Promise<void> {
  if (diskLoaded) return;
  diskLoaded = true;
  const saved = await readJson<Record<string, LyricsData>>(STORAGE_KEYS.LYRICS_CACHE, {});
  if (saved && typeof saved === "object") {
    for (const [k, v] of Object.entries(saved)) {
      if (v && Array.isArray(v.candidates)) {
        memoryCache.set(k, v);
      }
    }
  }
}

function persistLyricsCache(): void {
  const entries = Array.from(memoryCache.entries()).slice(-MAX_PERSISTED_LYRICS);
  memoryCache.clear();
  const obj: Record<string, LyricsData> = {};
  for (const [k, v] of entries) {
    memoryCache.set(k, v);
    obj[k] = v;
  }
  setJsonDebounced(STORAGE_KEYS.LYRICS_CACHE, obj);
}

export function clearLyricsCache(): void {
  memoryCache.clear();
  diskLoaded = true;
  setJsonDebounced(STORAGE_KEYS.LYRICS_CACHE, {});
}

export function getLyricsCacheCount(): number {
  if (!diskLoaded) {
    const cached = getCachedJson<Record<string, LyricsData>>(STORAGE_KEYS.LYRICS_CACHE, {});
    return cached && typeof cached === "object" ? Object.keys(cached).length : memoryCache.size;
  }
  return memoryCache.size;
}

function toCandidate(
  item: Record<string, unknown>,
  index: number,
  sourcePrefix: string,
): LyricsCandidate | null {
  const syncedRaw = typeof item.syncedLyrics === "string" ? item.syncedLyrics : "";
  const plainRaw = typeof item.plainLyrics === "string" ? item.plainLyrics : "";
  const lines = syncedRaw ? parseLrc(syncedRaw) : [];
  const plain = plainRaw ? plainRaw.trim() : null;

  if (lines.length === 0 && !plain) return null;

  const trackName = typeof item.trackName === "string" ? item.trackName : "";
  const artistName = typeof item.artistName === "string" ? item.artistName : "";
  const dur =
    typeof item.duration === "number" && item.duration > 0
      ? ` (${Math.floor(item.duration / 60)}:${String(Math.round(item.duration % 60)).padStart(2, "0")})`
      : "";

  const labelParts = [
    lines.length > 0 ? "Sincronizada" : "Plana",
    trackName || artistName ? `${trackName}${artistName ? ` · ${artistName}` : ""}` : sourcePrefix,
  ];

  return {
    id: `${sourcePrefix}_${String(item.id ?? index)}`,
    label: `${labelParts.join(" — ")}${dur}`,
    source: sourcePrefix,
    synced: lines.length > 0,
    lines,
    plain,
  };
}

export async function fetchLyrics(input: {
  title: string;
  artist: string;
  durationMs?: number;
  signal?: AbortSignal;
}): Promise<LyricsData | null> {
  const title = input.title.trim();
  const artist = input.artist.trim();
  if (!title) return null;

  await ensureDiskCacheLoaded();

  const cacheKey = `${title.toLowerCase()}::${artist.toLowerCase()}::${Math.round((input.durationMs ?? 0) / 1000)}`;
  const cached = memoryCache.get(cacheKey);
  if (cached) return cached;

  const params = new URLSearchParams({
    track_name: title,
    artist_name: artist,
  });
  if (input.durationMs && input.durationMs > 0) {
    params.set("duration", String(Math.round(input.durationMs / 1000)));
  }

  const candidates: LyricsCandidate[] = [];
  const seenKeys = new Set<string>();

  const pushCandidate = (candidate: LyricsCandidate | null) => {
    if (!candidate) return;
    const dedupeKey = candidate.synced
      ? `S:${candidate.lines[0]?.text ?? ""}:${candidate.lines.length}`
      : `P:${(candidate.plain ?? "").slice(0, 48)}`;
    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);
    candidates.push(candidate);
  };

  try {
    const getRes = await fetch(`https://lrclib.net/api/get?${params.toString()}`, {
      headers: { "User-Agent": "SpoPlayer-Mobile/0.1.55" },
      signal: input.signal,
    });
    if (getRes.ok) {
      const data = await getRes.json();
      if (data && typeof data === "object") {
        const exact = toCandidate(data as Record<string, unknown>, 0, "LRCLIB Exact");
        pushCandidate(exact);
        // Save 50% of lyrics API traffic when exact synced lyrics are already found
        if (exact?.synced) {
          const result: LyricsData = {
            synced: true,
            lines: exact.lines,
            plain: exact.plain,
            source: exact.source,
            activeCandidateId: exact.id,
            candidates,
          };
          memoryCache.set(cacheKey, result);
          persistLyricsCache();
          return result;
        }
      }
    }

    const searchRes = await fetch(
      `https://lrclib.net/api/search?q=${encodeURIComponent(`${title} ${artist}`)}`,
      {
        headers: { "User-Agent": "SpoPlayer-Mobile/0.1.55" },
        signal: input.signal,
      },
    );
    if (searchRes.ok) {
      const list = await searchRes.json();
      if (Array.isArray(list)) {
        const sorted = [...list].sort((a, b) => {
          const aSynced = a?.syncedLyrics ? 1 : 0;
          const bSynced = b?.syncedLyrics ? 1 : 0;
          if (aSynced !== bSynced) return bSynced - aSynced;
          const targetSec = (input.durationMs ?? 0) / 1000;
          if (targetSec > 0) {
            return (
              Math.abs((Number(a?.duration) || 0) - targetSec) -
              Math.abs((Number(b?.duration) || 0) - targetSec)
            );
          }
          return 0;
        });

        for (let i = 0; i < sorted.length && candidates.length < 6; i++) {
          const item = sorted[i];
          if (item && typeof item === "object") {
            pushCandidate(toCandidate(item as Record<string, unknown>, i, "LRCLIB"));
          }
        }
      }
    }

    if (candidates.length === 0) return null;

    const primary = candidates.find((c) => c.synced) ?? candidates[0];
    const result: LyricsData = {
      synced: primary.synced,
      lines: primary.lines,
      plain: primary.plain,
      source: primary.source,
      activeCandidateId: primary.id,
      candidates,
    };

    memoryCache.set(cacheKey, result);
    persistLyricsCache();
    return result;
  } catch {
    return null;
  }
}
