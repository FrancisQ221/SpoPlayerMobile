import AsyncStorage from "@react-native-async-storage/async-storage";

export const STORAGE_KEYS = {
  USER: "@spoplayer:user_v1",
  LIKES: "@spoplayer_mobile:likes_v1",
  PLAYLISTS: "@spoplayer_mobile:playlists_v1",
  PLAYLIST_TRACKS_PREFIX: "@spoplayer:pl_tracks_v1:",
  OFFLINE_QUEUE: "@spoplayer:offline_queue_v1",
  RECENT_TRACKS: "@spoplayer_mobile:recent_tracks_v1",
  PLAYER_SESSION: "@spoplayer:player_session_v1",
  SETTINGS: "@spoplayer:settings_v1",
  SEARCH_HISTORY: "@spoplayer:search_history_v1",
  STATS: "@spoplayer:stats_v1",
  OFFLINE_TRACKS: "@spoplayer:offline_tracks_v1",
  LYRICS_CACHE: "@spoplayer:lyrics_cache_v1",
  SAVED_CATALOG: "@spoplayer:saved_catalog_v1",
  LOCAL_TRACKS: "@spoplayer:local_tracks_v1",
  HOME_CACHE: "@spoplayer:home_cache_v1",
} as const;

const memoryCache = new Map<string, string | null>();
const pendingWrites = new Map<string, string | null>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleFlush(): void {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    const entries = Array.from(pendingWrites.entries());
    pendingWrites.clear();

    const toSet: [string, string][] = [];
    const toRemove: string[] = [];

    for (const [key, value] of entries) {
      if (value === null) toRemove.push(key);
      else toSet.push([key, value]);
    }

    if (toSet.length > 0) {
      void AsyncStorage.multiSet(toSet).catch(() => {});
    }
    if (toRemove.length > 0) {
      void AsyncStorage.multiRemove(toRemove).catch(() => {});
    }
  }, 150);
}

/**
 * Reads all startup keys in a single AsyncStorage bridge call
 * so the UI can render immediately without sequential I/O stalls.
 */
export async function hydrateStorageKeys(keys: readonly string[]): Promise<Record<string, string | null>> {
  const result: Record<string, string | null> = {};
  try {
    const pairs = await AsyncStorage.multiGet(keys);
    for (const [k, v] of pairs) {
      memoryCache.set(k, v);
      result[k] = v;
    }
  } catch {
    for (const k of keys) {
      result[k] = memoryCache.get(k) ?? null;
    }
  }
  return result;
}

export function getCachedJson<T>(key: string, fallback: T): T {
  const raw = memoryCache.get(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function readJson<T>(key: string, fallback: T): Promise<T> {
  if (memoryCache.has(key)) {
    return getCachedJson(key, fallback);
  }
  try {
    const raw = await AsyncStorage.getItem(key);
    memoryCache.set(key, raw);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function setJsonDebounced(key: string, value: unknown): void {
  try {
    const encoded = JSON.stringify(value);
    memoryCache.set(key, encoded);
    pendingWrites.set(key, encoded);
    scheduleFlush();
  } catch {
    // ignore serialization/quota errors
  }
}

export async function setJsonImmediate(key: string, value: unknown): Promise<void> {
  try {
    const encoded = JSON.stringify(value);
    memoryCache.set(key, encoded);
    pendingWrites.delete(key);
    await AsyncStorage.setItem(key, encoded);
  } catch {
    // ignore storage errors
  }
}

export function removeKeyDebounced(key: string): void {
  memoryCache.set(key, null);
  pendingWrites.set(key, null);
  scheduleFlush();
}

export async function removeKeysImmediate(keys: readonly string[]): Promise<void> {
  for (const key of keys) {
    memoryCache.set(key, null);
    pendingWrites.delete(key);
  }
  try {
    await AsyncStorage.multiRemove(keys);
  } catch {
    // ignore
  }
}
