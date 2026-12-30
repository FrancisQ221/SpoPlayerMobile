import { Directory, File, Paths } from "expo-file-system";
import { create } from "zustand";
import { resolveAudioStream } from "@/services/innertube";
import { getNetworkSnapshot } from "@/services/network";
import { getCachedJson, setJsonDebounced, STORAGE_KEYS } from "@/services/storage";
import { useSettingsStore } from "@/store/settingsStore";
import { compactTrackSnapshot, type Track } from "@/types/models";

const OFFLINE_DIR_NAME = ".spo_offline";
const OFFLINE_EXT = ".spocache";
const MIN_VALID_BYTES = 8 * 1024;

export interface OfflineTrackEntry {
  trackId: string;
  track: Track;
  fileName: string;
  sizeBytes: number;
  codec: "aac" | "opus";
  bitrate: number;
  downloadedAt: number;
}

interface OfflineBatchProgress {
  label: string;
  completed: number;
  total: number;
}

interface OfflineState {
  entries: Record<string, OfflineTrackEntry>;
  entryCount: number;
  downloadingIds: Record<string, boolean>;
  batchProgress: OfflineBatchProgress | null;
  totalBytes: number;
  lastError: string | null;

  hydrate: () => void;
  isDownloaded: (trackId: string) => boolean;
  isDownloading: (trackId: string) => boolean;
  getOfflineTracks: () => Track[];
  getLocalUri: (trackId: string) => string | null;
  downloadTrack: (
    track: Track,
    options?: { allowCellular?: boolean; skipPersist?: boolean },
  ) => Promise<boolean>;
  downloadTracks: (
    tracks: Track[],
    label?: string,
    options?: { allowCellular?: boolean },
  ) => Promise<{ saved: number; failed: number; blockedByWifiOnly?: boolean }>;
  removeTrack: (trackId: string) => void;
  removeTracks: (trackIds: string[]) => void;
  clearAll: () => void;
}

function safeFileName(trackId: string): string {
  const clean = trackId.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 80) || "track";
  return `${clean}${OFFLINE_EXT}`;
}

function getOfflineDir(): Directory {
  return new Directory(Paths.document, OFFLINE_DIR_NAME);
}

function ensureOfflineDir(): Directory {
  const dir = getOfflineDir();
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  // Keep Android media scanner out of the private cache folder
  try {
    const noMedia = new File(dir, ".nomedia");
    if (!noMedia.exists) {
      noMedia.create({ intermediates: true, overwrite: false });
    }
  } catch {
    // Non-fatal
  }
  return dir;
}

function computeTotalBytes(entries: Record<string, OfflineTrackEntry>): number {
  let sum = 0;
  for (const e of Object.values(entries)) {
    sum += Number.isFinite(e.sizeBytes) ? e.sizeBytes : 0;
  }
  return sum;
}

function persistEntries(entries: Record<string, OfflineTrackEntry>): void {
  setJsonDebounced(STORAGE_KEYS.OFFLINE_TRACKS, entries);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb < 10 ? 1 : 0)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export const useOfflineStore = create<OfflineState>((set, get) => ({
  entries: {},
  entryCount: 0,
  downloadingIds: {},
  batchProgress: null,
  totalBytes: 0,
  lastError: null,

  hydrate: () => {
    const saved = getCachedJson<Record<string, OfflineTrackEntry>>(
      STORAGE_KEYS.OFFLINE_TRACKS,
      {},
    );
    if (!saved || typeof saved !== "object") return;

    // Load immediately from memory cache so cold start never stalls on disk I/O
    const initial: Record<string, OfflineTrackEntry> = {};
    for (const [id, entry] of Object.entries(saved)) {
      if (entry?.fileName && entry?.track) {
        initial[id] = entry;
      }
    }
    set({
      entries: initial,
      entryCount: Object.keys(initial).length,
      totalBytes: computeTotalBytes(initial),
    });

    // Audit physical files asynchronously after startup settles
    setTimeout(() => {
      try {
        const dir = getOfflineDir();
        const current = get().entries;
        const valid: Record<string, OfflineTrackEntry> = {};
        let pruned = false;

        for (const [id, entry] of Object.entries(current)) {
          const f = new File(dir, entry.fileName);
          if (f.exists && (f.size ?? 0) > MIN_VALID_BYTES) {
            valid[id] = {
              ...entry,
              sizeBytes: f.size || entry.sizeBytes,
            };
          } else {
            pruned = true;
          }
        }

        if (pruned) {
          set({
            entries: valid,
            entryCount: Object.keys(valid).length,
            totalBytes: computeTotalBytes(valid),
          });
          persistEntries(valid);
        }
      } catch {
        // Non-fatal background audit
      }
    }, 800);
  },

  isDownloaded: (trackId) => Boolean(get().entries[trackId]),

  isDownloading: (trackId) => Boolean(get().downloadingIds[trackId]),

  getOfflineTracks: () =>
    Object.values(get().entries)
      .sort((a, b) => b.downloadedAt - a.downloadedAt)
      .map((e) => e.track),

  getLocalUri: (trackId) => {
    const entry = get().entries[trackId];
    if (!entry) return null;
    try {
      const file = new File(getOfflineDir(), entry.fileName);
      if (file.exists && (file.size ?? 0) > MIN_VALID_BYTES) {
        return file.uri;
      }
      // File disappeared externally — clean stale entry
      get().removeTrack(trackId);
      return null;
    } catch {
      return null;
    }
  },

  downloadTrack: async (track, options) => {
    if (!track?.id) return false;
    if (get().getLocalUri(track.id)) return true;
    if (get().downloadingIds[track.id]) return false;

    const { audioQuality, preferredCodec, wifiOnlyDownloads } = useSettingsStore.getState();
    if (wifiOnlyDownloads && !options?.allowCellular) {
      const net = await getNetworkSnapshot(true);
      if (net.type === "offline") {
        set({ lastError: "Sin conexión a internet." });
        return false;
      }
      if (net.type === "cellular" || net.isMetered) {
        set({ lastError: "Descarga bloqueada por «Solo en Wi-Fi»." });
        return false;
      }
    }

    set((s) => ({
      downloadingIds: { ...s.downloadingIds, [track.id]: true },
      lastError: null,
    }));

    const dir = ensureOfflineDir();
    const fileName = safeFileName(track.id);
    const partFile = new File(dir, `${fileName}.part`);
    const finalFile = new File(dir, fileName);

    try {
      const attemptDownload = async (skipCache: boolean, useQueryRange: boolean) => {
        const stream = await resolveAudioStream(track.id, {
          quality: audioQuality,
          preferredCodec,
          skipCache,
        });

        if (partFile.exists) {
          try {
            partFile.delete();
          } catch {
            // ignore
          }
        }

        // Benchmark against YouTube CDN showed bounded &range=0-END is ~56% faster
        // than unbounded Range: bytes=0- (~15 MB/s vs ~9.8 MB/s) and avoids HTTP 403.
        let downloadUrl = stream.url;
        let headers: Record<string, string> | undefined;
        if (useQueryRange && stream.contentLength && stream.contentLength > 0) {
          const sep = downloadUrl.includes("?") ? "&" : "?";
          downloadUrl = `${downloadUrl}${sep}range=0-${stream.contentLength - 1}`;
        } else {
          headers = { Range: "bytes=0-" };
        }

        await File.downloadFileAsync(downloadUrl, partFile, {
          idempotent: true,
          ...(headers ? { headers } : {}),
        });

        const downloadedSize = partFile.size ?? 0;
        if (!partFile.exists || downloadedSize < MIN_VALID_BYTES) {
          throw new Error("Archivo descargado incompleto.");
        }
        return { stream, downloadedSize };
      };

      let result: { stream: Awaited<ReturnType<typeof resolveAudioStream>>; downloadedSize: number };
      try {
        // Primary: fastest bounded &range=0-END slice
        result = await attemptDownload(false, true);
      } catch (firstErr) {
        const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
        // Fallback: fresh URL with Range: bytes=0- header
        if (/\b(403|410|404)\b|incompleto/i.test(msg)) {
          result = await attemptDownload(true, false);
        } else {
          throw firstErr;
        }
      }

      const { stream, downloadedSize } = result;

      if (finalFile.exists) {
        try {
          finalFile.delete();
        } catch {
          // ignore
        }
      }
      await partFile.move(finalFile, { overwrite: true });
      const verifiedFinal = new File(dir, fileName);

      const entry: OfflineTrackEntry = {
        trackId: track.id,
        track: compactTrackSnapshot(track),
        fileName,
        sizeBytes: verifiedFinal.size || downloadedSize,
        codec: stream.codec,
        bitrate: stream.bitrate,
        downloadedAt: Date.now(),
      };

      const nextEntries = { ...get().entries, [track.id]: entry };
      set({
        entries: nextEntries,
        entryCount: Object.keys(nextEntries).length,
        totalBytes: computeTotalBytes(nextEntries),
        lastError: null,
      });
      if (!options?.skipPersist) {
        persistEntries(nextEntries);
      }
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Error al descargar audio.";
      set({ lastError: message });
      try {
        if (partFile.exists) partFile.delete();
      } catch {
        // ignore
      }
      return false;
    } finally {
      set((s) => {
        const next = { ...s.downloadingIds };
        delete next[track.id];
        return { downloadingIds: next };
      });
    }
  },

  downloadTracks: async (tracks, label = "Descargando", options) => {
    const { wifiOnlyDownloads } = useSettingsStore.getState();
    if (wifiOnlyDownloads && !options?.allowCellular) {
      const net = await getNetworkSnapshot(true);
      if (net.type === "cellular" || net.isMetered || net.type === "offline") {
        return { saved: 0, failed: 0, blockedByWifiOnly: true };
      }
    }

    const pending = tracks.filter((t) => t?.id && !get().getLocalUri(t.id));
    if (pending.length === 0) {
      return { saved: tracks.length, failed: 0 };
    }

    let completed = 0;
    let saved = tracks.length - pending.length;
    let failed = 0;

    set({
      batchProgress: { label, completed: 0, total: pending.length },
    });

    // Download sequentially (concurrency 1) so OkHttp/JS never starve audio playback or UI frames.
    // Yield a macrotask between files so taps and scrolling stay at 60 fps.
    for (const track of pending) {
      const ok = await get().downloadTrack(track, {
        ...options,
        skipPersist: true,
      });
      completed += 1;
      if (ok) saved += 1;
      else failed += 1;
      set({
        batchProgress: { label, completed, total: pending.length },
      });
      await new Promise((r) => setTimeout(r, 80));
    }

    // Persist the entire batch metadata ONCE instead of serializing JSON after every single song
    persistEntries(get().entries);
    set({ batchProgress: null });
    return { saved, failed };
  },

  removeTrack: (trackId) => {
    const entry = get().entries[trackId];
    if (entry) {
      try {
        const f = new File(getOfflineDir(), entry.fileName);
        if (f.exists) f.delete();
      } catch {
        // ignore
      }
    }
    const nextEntries = { ...get().entries };
    delete nextEntries[trackId];
    set({
      entries: nextEntries,
      entryCount: Object.keys(nextEntries).length,
      totalBytes: computeTotalBytes(nextEntries),
    });
    persistEntries(nextEntries);
  },

  removeTracks: (trackIds) => {
    const dir = getOfflineDir();
    const nextEntries = { ...get().entries };
    let changed = false;
    for (const id of trackIds) {
      const entry = nextEntries[id];
      if (!entry) continue;
      try {
        const f = new File(dir, entry.fileName);
        if (f.exists) f.delete();
      } catch {
        // ignore
      }
      delete nextEntries[id];
      changed = true;
    }
    if (changed) {
      set({
        entries: nextEntries,
        entryCount: Object.keys(nextEntries).length,
        totalBytes: computeTotalBytes(nextEntries),
      });
      persistEntries(nextEntries);
    }
  },

  clearAll: () => {
    try {
      const dir = getOfflineDir();
      if (dir.exists) {
        dir.delete();
      }
    } catch {
      // ignore
    }
    set({ entries: {}, entryCount: 0, totalBytes: 0, batchProgress: null, lastError: null });
    persistEntries({});
  },
}));
