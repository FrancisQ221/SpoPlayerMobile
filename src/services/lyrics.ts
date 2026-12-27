import type { LyricLine, LyricsCandidate, LyricsData } from "@/types/models";

const LRC_LINE_RE = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const lyricsCache = new Map<string, LyricsData>();

export function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  for (const rawLine of lrc.split(/\r?\n/)) {
    const timestamps: number[] = [];
    LRC_LINE_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = LRC_LINE_RE.exec(rawLine)) !== null) {
      const mins = Number(match[1]);
      const secs = Number(match[2]);
      const fracRaw = match[3] || "0";
      const ms = Number(fracRaw.padEnd(3, "0").slice(0, 3));
      timestamps.push((mins * 60 + secs) * 1000 + ms);
    }
    const text = rawLine.replace(LRC_LINE_RE, "").trim();
    if (timestamps.length === 0) continue;
    for (const timeMs of timestamps) {
      lines.push({ timeMs, text });
    }
  }
  lines.sort((a, b) => a.timeMs - b.timeMs);
  return lines;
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

  const cacheKey = `${title.toLowerCase()}::${artist.toLowerCase()}::${Math.round((input.durationMs ?? 0) / 1000)}`;
  const cached = lyricsCache.get(cacheKey);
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
        pushCandidate(toCandidate(data as Record<string, unknown>, 0, "LRCLIB Exact"));
      }
    }

    // Fetch alternative candidates so user can switch source/sync if needed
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
        // Prefer synced entries first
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

    if (lyricsCache.size > 60) {
      const firstKey = lyricsCache.keys().next().value;
      if (firstKey) lyricsCache.delete(firstKey);
    }
    lyricsCache.set(cacheKey, result);
    return result;
  } catch {
    return null;
  }
}
