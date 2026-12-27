import { create } from "zustand";
import { supabaseBackend } from "@/services/supabaseBackend";
import { offlineSyncQueue } from "@/services/offlineSyncQueue";
import type { Track, UserPlaylist } from "@/types/models";

interface LibraryState {
  likes: Track[];
  likedIds: Set<string>;
  playlists: UserPlaylist[];
  pendingSyncCount: number;
  loading: boolean;
  error: string | null;

  hydrate: () => void;
  refresh: () => Promise<void>;
  isLiked: (trackId: string) => boolean;
  toggleLike: (track: Track) => Promise<void>;
  createPlaylist: (
    title: string,
    description?: string,
    isPublic?: boolean,
  ) => Promise<UserPlaylist>;
  updatePlaylist: (
    id: string,
    patch: { title?: string; description?: string | null; isPublic?: boolean },
  ) => Promise<UserPlaylist>;
  deletePlaylist: (id: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, track: Track) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, itemId: string) => Promise<void>;
  clear: () => void;
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  likes: [],
  likedIds: new Set(),
  playlists: [],
  pendingSyncCount: 0,
  loading: false,
  error: null,

  hydrate: () => {
    const likes = supabaseBackend.getCachedLikes();
    const playlists = supabaseBackend.getCachedPlaylists();
    set({
      likes,
      likedIds: new Set(likes.map((t) => t.id)),
      playlists,
      pendingSyncCount: offlineSyncQueue.getPendingCount(),
    });
  },

  refresh: async () => {
    set({ loading: true, error: null });
    try {
      await supabaseBackend.flushPendingSync();
      const [likes, playlists] = await Promise.all([
        supabaseBackend.listLikedTracks(200),
        supabaseBackend.listPlaylists(),
      ]);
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

  clear: () =>
    set({
      likes: [],
      likedIds: new Set(),
      playlists: [],
      pendingSyncCount: 0,
      error: null,
    }),
}));
