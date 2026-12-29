import { getCachedJson, readJson, setJsonDebounced, STORAGE_KEYS } from "./storage";
import type { Track } from "@/types/models";

export type OfflineActionType =
  | "LIKE_TRACK"
  | "UNLIKE_TRACK"
  | "CREATE_PLAYLIST"
  | "UPDATE_PLAYLIST"
  | "DELETE_PLAYLIST"
  | "ADD_PLAYLIST_TRACK"
  | "REMOVE_PLAYLIST_TRACK";

export interface OfflineActionPayload {
  trackId?: string;
  track?: Track;
  playlistId?: string;
  title?: string;
  description?: string | null;
  isPublic?: boolean;
  shareCode?: string;
  itemId?: string;
  position?: number;
  createdAt?: string;
  updatedAt?: string;
  addedAt?: string;
}

export interface OfflineAction {
  id: string;
  type: OfflineActionType;
  payload: OfflineActionPayload;
  createdAt: number;
}

let flushing = false;

function readQueueSync(): OfflineAction[] {
  return getCachedJson<OfflineAction[]>(STORAGE_KEYS.OFFLINE_QUEUE, []);
}

async function readQueueAsync(): Promise<OfflineAction[]> {
  return readJson<OfflineAction[]>(STORAGE_KEYS.OFFLINE_QUEUE, []);
}

function writeQueue(queue: OfflineAction[]): void {
  setJsonDebounced(STORAGE_KEYS.OFFLINE_QUEUE, queue.slice(-200));
}

export const offlineSyncQueue = {
  enqueue(type: OfflineActionType, payload: OfflineActionPayload): void {
    const queue = readQueueSync();
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    // Deduplicate opposite track like/unlike mutations
    let next = queue;
    if ((type === "LIKE_TRACK" || type === "UNLIKE_TRACK") && payload.trackId) {
      next = queue.filter(
        (a) =>
          !(
            (a.type === "LIKE_TRACK" || a.type === "UNLIKE_TRACK") &&
            a.payload.trackId === payload.trackId
          ),
      );
    } else if (type === "DELETE_PLAYLIST" && payload.playlistId) {
      next = queue.filter((a) => a.payload.playlistId !== payload.playlistId);
    }

    next.push({ id, type, payload, createdAt: Date.now() });
    writeQueue(next);
  },

  getPendingCount(): number {
    return readQueueSync().length;
  },

  getPendingUnlikeIds(): Set<string> {
    const ids = new Set<string>();
    for (const a of readQueueSync()) {
      if (a.type === "UNLIKE_TRACK" && a.payload.trackId) {
        ids.add(a.payload.trackId);
      }
    }
    return ids;
  },

  getPendingDeletedPlaylistIds(): Set<string> {
    const ids = new Set<string>();
    for (const a of readQueueSync()) {
      if (a.type === "DELETE_PLAYLIST" && a.payload.playlistId) {
        ids.add(a.payload.playlistId);
      }
    }
    return ids;
  },

  getPendingCreatedPlaylistIds(): Set<string> {
    const ids = new Set<string>();
    for (const a of readQueueSync()) {
      if (a.type === "CREATE_PLAYLIST" && a.payload.playlistId) {
        ids.add(a.payload.playlistId);
      }
    }
    return ids;
  },

  async flush(handler: (action: OfflineAction) => Promise<boolean>): Promise<void> {
    if (flushing) return;
    flushing = true;
    try {
      const queue = await readQueueAsync();
      if (queue.length === 0) return;

      const remaining: OfflineAction[] = [];
      for (const action of queue) {
        try {
          const ok = await handler(action);
          if (!ok) remaining.push(action);
        } catch {
          remaining.push(action);
        }
      }
      writeQueue(remaining);
    } finally {
      flushing = false;
    }
  },

  clear(): void {
    writeQueue([]);
  },
};
