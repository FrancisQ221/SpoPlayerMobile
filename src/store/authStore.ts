import { create } from "zustand";
import { supabase } from "@/services/supabase";
import { supabaseBackend } from "@/services/supabaseBackend";
import { hydrateStorageKeys, STORAGE_KEYS } from "@/services/storage";
import { useLibraryStore } from "@/store/libraryStore";
import { usePlayerStore } from "@/store/playerStore";
import { useSearchHistoryStore } from "@/store/searchHistoryStore";
import { useSettingsStore } from "@/store/settingsStore";
import { useStatsStore } from "@/store/statsStore";
import { useOfflineStore } from "@/store/offlineStore";
import { useLocalAudioStore } from "@/store/localAudioStore";
import type { PublicUser, UpdateProfileInput } from "@/types/models";

interface AuthState {
  user: PublicUser | null;
  initialized: boolean;
  loading: boolean;
  guestMode: boolean;
  error: string | null;

  initialize: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (
    email: string,
    password: string,
    username: string,
    displayName: string,
  ) => Promise<{ needsConfirmation: boolean }>;
  resendConfirmation: (email: string) => Promise<void>;
  updateProfile: (patch: UpdateProfileInput) => Promise<PublicUser>;
  logout: () => Promise<void>;
  continueAsGuest: () => void;
  clearError: () => void;
}

let authSubscription: { unsubscribe: () => void } | null = null;
let realtimeUnsub: (() => void) | null = null;

function ensureRealtimeSync(): void {
  if (realtimeUnsub) return;
  realtimeUnsub = supabaseBackend.subscribeLibraryChanges(() => {
    void useLibraryStore.getState().refresh();
  });
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  initialized: false,
  loading: false,
  guestMode: false,
  error: null,

  initialize: async () => {
    try {
      // 1. Single batched AsyncStorage read for ultra-fast cold start
      await hydrateStorageKeys([
        STORAGE_KEYS.USER,
        STORAGE_KEYS.LIKES,
        STORAGE_KEYS.PLAYLISTS,
        STORAGE_KEYS.OFFLINE_QUEUE,
        STORAGE_KEYS.RECENT_TRACKS,
        STORAGE_KEYS.PLAYER_SESSION,
        STORAGE_KEYS.SETTINGS,
        STORAGE_KEYS.SEARCH_HISTORY,
        STORAGE_KEYS.STATS,
        STORAGE_KEYS.OFFLINE_TRACKS,
        STORAGE_KEYS.SAVED_CATALOG,
        STORAGE_KEYS.LOCAL_TRACKS,
        STORAGE_KEYS.HOME_CACHE,
        STORAGE_KEYS.LYRICS_CACHE,
      ]);

      useSettingsStore.getState().hydrate();
      useSearchHistoryStore.getState().hydrate();
      useStatsStore.getState().hydrate();
      useOfflineStore.getState().hydrate();
      useLocalAudioStore.getState().hydrate();
      useLibraryStore.getState().hydrate();
      usePlayerStore.getState().hydrate();

      const cachedUser = supabaseBackend.getCachedUser();
      // Dismiss loading screen immediately using cached state
      set({ user: cachedUser, initialized: true });

      // 2. Refresh auth, offline queue, library & realtime strictly in background
      void (async () => {
        try {
          const freshUser = await supabaseBackend.getCurrentUser();
          set({ user: freshUser });
          if (freshUser) {
            ensureRealtimeSync();
            void useLibraryStore.getState().refresh();
          }
        } catch {
          // Stay on cached user if offline
        }
      })();

      if (!authSubscription) {
        const { data } = supabase.auth.onAuthStateChange((event, session) => {
          if (event === "SIGNED_OUT") {
            realtimeUnsub?.();
            realtimeUnsub = null;
            supabaseBackend.saveCachedUser(null);
            set({ user: null });
            return;
          }
          if ((event === "SIGNED_IN" || event === "TOKEN_REFRESHED") && session?.user) {
            // Defer network calls outside GoTrue's _notifyAllSubscribers so errors
            // never bubble back and abort signInWithPassword() / signUp().
            setTimeout(() => {
              void (async () => {
                try {
                  const refreshed = await supabaseBackend.getCurrentUser();
                  if (refreshed) {
                    set({ user: refreshed, guestMode: false });
                    ensureRealtimeSync();
                    void useLibraryStore.getState().refresh();
                  }
                } catch {
                  // Keep current session/cached user if profile refresh fails
                }
              })();
            }, 0);
          }
        });
        authSubscription = data.subscription;
      }
    } catch {
      set({ initialized: true });
    }
  },

  login: async (email, password) => {
    set({ loading: true, error: null });
    try {
      const user = await supabaseBackend.login(email, password);
      set({ user, loading: false, guestMode: false });
      ensureRealtimeSync();
      void useLibraryStore.getState().refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Error al iniciar sesión.";
      set({ loading: false, error: msg });
      throw err;
    }
  },

  register: async (email, password, username, displayName) => {
    set({ loading: true, error: null });
    try {
      const res = await supabaseBackend.register(email, password, username, displayName);
      set({ user: res.user, loading: false, guestMode: false });
      if (res.user) {
        ensureRealtimeSync();
        void useLibraryStore.getState().refresh();
      }
      return { needsConfirmation: res.needsConfirmation };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Error al crear cuenta.";
      set({ loading: false, error: msg });
      throw err;
    }
  },

  resendConfirmation: async (email) => {
    set({ loading: true, error: null });
    try {
      await supabaseBackend.resendConfirmation(email);
      set({ loading: false });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "No se pudo reenviar el correo de confirmación.";
      set({ loading: false, error: msg });
      throw err;
    }
  },

  updateProfile: async (patch) => {
    const updated = await supabaseBackend.updateProfile(patch);
    set({ user: updated });
    return updated;
  },

  logout: async () => {
    set({ loading: true });
    realtimeUnsub?.();
    realtimeUnsub = null;
    usePlayerStore.getState().reset(true);
    useLibraryStore.getState().clear();
    try {
      await supabaseBackend.logout();
    } finally {
      set({ user: null, loading: false, guestMode: false });
    }
  },

  continueAsGuest: () => {
    set({ guestMode: true, error: null });
  },

  clearError: () => set({ error: null }),
}));
