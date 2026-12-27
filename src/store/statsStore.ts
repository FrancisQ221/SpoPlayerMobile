import { create } from "zustand";
import { getCachedJson, setJsonDebounced, STORAGE_KEYS } from "@/services/storage";
import { formatArtists, type PlayRecord, type Track } from "@/types/models";

const MAX_RECORDS = 2000;

interface StatsState {
  records: PlayRecord[];
  hydrate: () => void;
  recordPlay: (track: Track, durationMs?: number) => void;
  clearStats: () => void;
}

export const useStatsStore = create<StatsState>((set, get) => ({
  records: [],

  hydrate: () => {
    const saved = getCachedJson<PlayRecord[]>(STORAGE_KEYS.STATS, []);
    if (Array.isArray(saved)) {
      set({ records: saved.slice(0, MAX_RECORDS) });
    }
  },

  recordPlay: (track, durationMs = 30_000) => {
    if (!track?.id) return;
    const entry: PlayRecord = {
      trackId: track.id,
      title: track.title,
      artist: track.artists?.[0]?.name || formatArtists(track.artists),
      coverUrl: track.cover?.url,
      playedAt: Date.now(),
      durationMs: Math.max(10_000, Math.round(durationMs)),
    };
    const next = [entry, ...get().records].slice(0, MAX_RECORDS);
    set({ records: next });
    setJsonDebounced(STORAGE_KEYS.STATS, next);
  },

  clearStats: () => {
    set({ records: [] });
    setJsonDebounced(STORAGE_KEYS.STATS, []);
  },
}));

export function getStatsSummary(records: PlayRecord[]) {
  const totalMs = records.reduce((acc, r) => acc + r.durationMs, 0);
  const totalMinutes = Math.round(totalMs / 60_000);
  const totalHours = (totalMinutes / 60).toFixed(1);

  const artistMap = new Map<string, { count: number; durationMs: number }>();
  const trackMap = new Map<
    string,
    { title: string; artist: string; coverUrl?: string; count: number }
  >();
  // [Madrugada 0-6, Mañana 6-12, Tarde 12-18, Noche 18-24]
  const timeOfDay = [0, 0, 0, 0];

  for (const r of records) {
    const a = artistMap.get(r.artist) ?? { count: 0, durationMs: 0 };
    a.count += 1;
    a.durationMs += r.durationMs;
    artistMap.set(r.artist, a);

    const t = trackMap.get(r.trackId) ?? {
      title: r.title,
      artist: r.artist,
      coverUrl: r.coverUrl,
      count: 0,
    };
    t.count += 1;
    trackMap.set(r.trackId, t);

    const hour = new Date(r.playedAt).getHours();
    if (hour < 6) timeOfDay[0] += 1;
    else if (hour < 12) timeOfDay[1] += 1;
    else if (hour < 18) timeOfDay[2] += 1;
    else timeOfDay[3] += 1;
  }

  const topArtists = Array.from(artistMap.entries())
    .map(([name, data]) => ({ name, ...data }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const topTracks = Array.from(trackMap.entries())
    .map(([id, data]) => ({ id, ...data }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  return {
    totalPlays: records.length,
    totalMinutes,
    totalHours,
    uniqueArtists: artistMap.size,
    topArtists,
    topTracks,
    topTrack: topTracks[0] ?? null,
    timeOfDay,
  };
}
