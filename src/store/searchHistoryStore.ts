import { create } from "zustand";
import { getCachedJson, setJsonDebounced, STORAGE_KEYS } from "@/services/storage";
import type { SearchHistoryItem } from "@/types/models";

const MAX_HISTORY_ITEMS = 30;

interface SearchHistoryState {
  items: SearchHistoryItem[];
  hydrate: () => void;
  addItem: (item: Omit<SearchHistoryItem, "timestamp">) => void;
  removeItem: (id: string) => void;
  clearHistory: () => void;
}

export const useSearchHistoryStore = create<SearchHistoryState>((set, get) => ({
  items: [],

  hydrate: () => {
    const saved = getCachedJson<SearchHistoryItem[]>(STORAGE_KEYS.SEARCH_HISTORY, []);
    if (Array.isArray(saved)) {
      set({ items: saved.slice(0, MAX_HISTORY_ITEMS) });
    }
  },

  addItem: (item) => {
    const filtered = get().items.filter((it) => {
      if (item.type === "query" && it.type === "query") {
        return it.title.trim().toLowerCase() !== item.title.trim().toLowerCase();
      }
      return !(it.id === item.id && it.type === item.type);
    });
    const next: SearchHistoryItem[] = [
      { ...item, timestamp: Date.now() },
      ...filtered,
    ].slice(0, MAX_HISTORY_ITEMS);
    set({ items: next });
    setJsonDebounced(STORAGE_KEYS.SEARCH_HISTORY, next);
  },

  removeItem: (id) => {
    const next = get().items.filter((it) => it.id !== id);
    set({ items: next });
    setJsonDebounced(STORAGE_KEYS.SEARCH_HISTORY, next);
  },

  clearHistory: () => {
    set({ items: [] });
    setJsonDebounced(STORAGE_KEYS.SEARCH_HISTORY, []);
  },
}));
