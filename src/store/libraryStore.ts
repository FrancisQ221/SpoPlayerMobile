import { create } from "zustand";
import { supabaseBackend } from "@/services/supabaseBackend";
import { offlineSyncQueue } from "@/services/offlineSyncQueue";
import { getNetworkSnapshot } from "@/services/network";
import { getCachedJson, setJsonDebounced, STORAGE_KEYS } from "@/services/storage";
import type { SavedCatalogItem, Track, UserPlaylist } from "@/types/models";

const SYNC_COOLDOWN_WIFI_MS = 3 * 60_000;
const SYNC_COOLDOWN_CELLULAR_MS = 10 * 60_000;
let lastRefreshAtMs = 0;

interface LibraryState {
  likes: Track[];
  likedIds: Set<string>;
  playlists: UserPlaylist[];
  savedCatalog: SavedCatalogItem[];
  pendingSyncCount: number;
  loading: boolean;
  error: string | null;

  hydrate: () => void;
  refresh: (force?: boolean) => Promise<void>;
  isLiked: (trackId: string) => boolean;
  toggleLike: (track: Track) => Promise<void>;
  isCatalogSaved: (id: string, kind: "album" | "catalog") => boolean;
  toggleSaveCatalog: (item: Omit<SavedCatalogItem, "savedAt">) => boolean;
  createPlaylist: (
    title: string,
    description?: string,
    isPublic?: boolean,
  ) => Promise<UserPlaylist>;
  updatePlaylist: (
    id: string,
    patch: {
      title?: string;
      description?: string | null;
      isPublic?: boolean;
      coverUrl?: string | null;
    },
  ) => Promise<UserPlaylist>;
  deletePlaylist: (id: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, track: Track) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, itemId: string) => Promise<void>;
  reorderPlaylistTracks: (
    playlistId: string,
    orderedItems: { id: string; position: number }[],
  ) => Promise<void>;
  clear: () => void;
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  likes: [],
  likedIds: new Set(),
  playlists: [],
  savedCatalog: [],
  pendingSyncCount: 0,
  loading: false,
  error: null,

  hydrate: () => {
    const likes = supabaseBackend.getCachedLikes();
    const playlists = supabaseBackend.getCachedPlaylists();
    const savedCatalog = getCachedJson<SavedCatalogItem[]>(STORAGE_KEYS.SAVED_CATALOG, []);
    set({
      likes,
      likedIds: new Set(likes.map((t) => t.id)),
      playlists,
      savedCatalog: Array.isArray(savedCatalog) ? savedCatalog : [],
      pendingSyncCount: offlineSyncQueue.getPendingCount(),
    });
  },

  isCatalogSaved: (id, kind) =>
    get().savedCatalog.some((it) => it.id === id && it.kind === kind),

  toggleSaveCatalog: (item) => {
    const current = get().savedCatalog;
    const exists = current.some((it) => it.id === item.id && it.kind === item.kind);
    const next = exists
      ? current.filter((it) => !(it.id === item.id && it.kind === item.kind))
      : [{ ...item, savedAt: Date.now() }, ...current];
    set({ savedCatalog: next });
    setJsonDebounced(STORAGE_KEYS.SAVED_CATALOG, next);
    return !exists;
  },

  refresh: async (force = false) => {
    const pendingCount = offlineSyncQueue.getPendingCount();
    if (!force && pendingCount === 0 && lastRefreshAtMs > 0) {
      const net = await getNetworkSnapshot();
      if (net.type === "offline") return;
      const cooldown = net.type === "cellular" || net.isMetered
        ? SYNC_COOLDOWN_CELLULAR_MS
        : SYNC_COOLDOWN_WIFI_MS;
      if (Date.now() - lastRefreshAtMs < cooldown) {
        return;
      }
    }

    set({ loading: true, error: null });
    try {
      await supabaseBackend.flushPendingSync();
      const [likes, playlists] = await Promise.all([
        supabaseBackend.listLikedTracks(200),
        supabaseBackend.listPlaylists(),
      ]);
      lastRefreshAtMs = Date.now();
      set({
        likes,
        likedIds: new Set(likes.map((t) => t.id)),
        playlists,
        pendingSyncCount: offlineSyncQueue.getPendingCount(),
        loading: false,
      });
    } catch (err) {
      set({
        loading: false,
        pendingSyncCount: offlineSyncQueue.getPendingCount(),
        error: err instanceof Error ? err.message : "No se pudo sincronizar la biblioteca.",
      });
    }
  },

  isLiked: (trackId) => get().likedIds.has(trackId),

  toggleLike: async (track) => {
    const currentlyLiked = get().likedIds.has(track.id);
    const prevLikes = get().likes;
    const prevIds = get().likedIds;

    if (currentlyLiked) {
      const nextLikes = prevLikes.filter((t) => t.id !== track.id);
      const nextIds = new Set(prevIds);
      nextIds.delete(track.id);
      set({ likes: nextLikes, likedIds: nextIds });
      try {
        await supabaseBackend.unlikeTrack(track.id);
        set({ pendingSyncCount: offlineSyncQueue.getPendingCount() });
      } catch (err) {
        set({ likes: prevLikes, likedIds: prevIds });
        throw err;
      }
    } else {
      const nextTrack: Track = { ...track, viewer: { liked: true } };
      const nextLikes = [nextTrack, ...prevLikes.filter((t) => t.id !== track.id)];
      const nextIds = new Set(prevIds);
      nextIds.add(track.id);
      set({ likes: nextLikes, likedIds: nextIds });
      try {
        await supabaseBackend.likeTrack(nextTrack);
        set({ pendingSyncCount: offlineSyncQueue.getPendingCount() });
      } catch (err) {
        set({ likes: prevLikes, likedIds: prevIds });
        throw err;
      }
    }
  },

  createPlaylist: async (title, description, isPublic = false) => {
    const created = await supabaseBackend.createPlaylist({
      title,
      description,
      isPublic,
    });
    set((state) => ({
      playlists: [created, ...state.playlists.filter((p) => p.id !== created.id)],
      pendingSyncCount: offlineSyncQueue.getPendingCount(),
    }));
    return created;
  },

  updatePlaylist: async (id, patch) => {
    const updated = await supabaseBackend.updatePlaylist(id, patch);
    set((state) => ({
      playlists: state.playlists.map((p) => (p.id === id ? { ...p, ...updated } : p)),
      pendingSyncCount: offlineSyncQueue.getPendingCount(),
    }));
    return updated;
  },

  deletePlaylist: async (id) => {
    const prev = get().playlists;
    set({ playlists: prev.filter((p) => p.id !== id) });
    try {
      await supabaseBackend.deletePlaylist(id);
      set({ pendingSyncCount: offlineSyncQueue.getPendingCount() });
    } catch (err) {
      set({ playlists: prev });
      throw err;
    }
  },

  addTrackToPlaylist: async (playlistId, track) => {
    await supabaseBackend.addTrackToPlaylist(playlistId, track);
    set({ pendingSyncCount: offlineSyncQueue.getPendingCount() });
  },

  removeTrackFromPlaylist: async (playlistId, itemId) => {
    await supabaseBackend.removeTrackFromPlaylist(playlistId, itemId);
    set({ pendingSyncCount: offlineSyncQueue.getPendingCount() });
  },

  reorderPlaylistTracks: async (playlistId, orderedItems) => {
    await supabaseBackend.reorderPlaylistTracks(playlistId, orderedItems);
  },

  clear: () =>
    set({
      likes: [],
      likedIds: new Set(),
      playlists: [],
      pendingSyncCount: 0,
      error: null,
    }),
}));
