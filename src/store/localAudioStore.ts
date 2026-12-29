import * as DocumentPicker from "expo-document-picker";
import { create } from "zustand";
import { getCachedJson, setJsonDebounced, STORAGE_KEYS } from "@/services/storage";
import type { LocalAudioTrack, Track } from "@/types/models";

interface LocalAudioState {
  tracks: LocalAudioTrack[];
  hydrate: () => void;
  pickAudioFiles: () => Promise<number>;
  removeTrack: (id: string) => void;
  clearAll: () => void;
  toPlayableTracks: () => Track[];
}

function cleanTitle(fileName: string): { title: string; artist: string } {
  const withoutExt = fileName.replace(/\.[a-z0-9]{2,5}$/i, "").trim();
  const dashIdx = withoutExt.indexOf(" - ");
  if (dashIdx > 0 && dashIdx < withoutExt.length - 3) {
    return {
      artist: withoutExt.slice(0, dashIdx).trim(),
      title: withoutExt.slice(dashIdx + 3).trim(),
    };
  }
  return { title: withoutExt || "Audio local", artist: "Archivo del dispositivo" };
}

export function isLocalTrackId(id: string | undefined): boolean {
  return Boolean(id && id.startsWith("local:"));
}

export const useLocalAudioStore = create<LocalAudioState>((set, get) => ({
  tracks: [],

  hydrate: () => {
    const saved = getCachedJson<LocalAudioTrack[]>(STORAGE_KEYS.LOCAL_TRACKS, []);
    if (Array.isArray(saved)) {
      set({ tracks: saved.filter((t) => t && t.id && t.uri) });
    }
  },

  pickAudioFiles: async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: ["audio/*"],
      multiple: true,
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets?.length) return 0;

    const existing = get().tracks;
    const seenNames = new Set(existing.map((t) => `${t.title}:${t.sizeBytes ?? 0}`));
    const added: LocalAudioTrack[] = [];

    for (const asset of result.assets) {
      if (!asset.uri) continue;
      const { title, artist } = cleanTitle(asset.name || "Audio local");
      const key = `${title}:${asset.size ?? 0}`;
      if (seenNames.has(key)) continue;
      seenNames.add(key);
      added.push({
        id: `local:${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title,
        artist,
        uri: asset.uri,
        mimeType: asset.mimeType,
        sizeBytes: asset.size,
        addedAt: Date.now(),
      });
    }

    if (added.length > 0) {
      const next = [...added, ...existing];
      set({ tracks: next });
      setJsonDebounced(STORAGE_KEYS.LOCAL_TRACKS, next);
    }
    return added.length;
  },

  removeTrack: (id) => {
    const next = get().tracks.filter((t) => t.id !== id);
    set({ tracks: next });
    setJsonDebounced(STORAGE_KEYS.LOCAL_TRACKS, next);
  },

  clearAll: () => {
    set({ tracks: [] });
    setJsonDebounced(STORAGE_KEYS.LOCAL_TRACKS, []);
  },

  toPlayableTracks: () =>
    get().tracks.map((t) => ({
      id: t.id,
      title: t.title,
      artists: [{ id: "local", name: t.artist }],
      durationMs: 0,
    })),
}));
