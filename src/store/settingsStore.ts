import { useMemo } from "react";
import { create } from "zustand";
import {
  DEFAULT_LASTFM_API_KEY,
  DEFAULT_LASTFM_SHARED_SECRET,
} from "@/services/lastFm";
import { getCachedJson, setJsonDebounced, STORAGE_KEYS } from "@/services/storage";
import { resolveThemeColors, type ThemeColors } from "@/theme";
import type {
  AccentThemeId,
  AppLanguage,
  AudioCodec,
  AudioQuality,
  CustomEqualizerPreset,
  DarkTonePreset,
  DataSaverMode,
  DefaultPlaybackContext,
  EqualizerPresetKey,
  LyricsAlignPreset,
  LyricsSizePreset,
  LyricsViewMode,
  UiDensityPreset,
  WidgetStylePreset,
} from "@/types/models";

export const EQUALIZER_BANDS = [
  { freq: 60, label: "60 Hz" },
  { freq: 230, label: "230 Hz" },
  { freq: 910, label: "910 Hz" },
  { freq: 3600, label: "3.6 kHz" },
  { freq: 14000, label: "14 kHz" },
] as const;

export const EQUALIZER_PRESETS: Record<
  EqualizerPresetKey,
  { label: string; gains: number[] }
> = {
  flat: { label: "Plano", gains: [0, 0, 0, 0, 0] },
  bass_boost: { label: "Refuerzo de graves", gains: [6, 4, 1, 0, 0] },
  treble_boost: { label: "Refuerzo de agudos", gains: [-1, 0, 1, 4, 6] },
  vocal: { label: "Voz y acústica", gains: [-2, 1, 5, 3, -1] },
  electronic: { label: "Electrónica / EDM", gains: [5, 3, 0, 2, 4] },
  rock: { label: "Rock", gains: [4, 2, -1, 3, 5] },
  pop: { label: "Pop", gains: [1, 2, 4, 2, 1] },
  acoustic: { label: "Acústico", gains: [2, 1, 2, 3, 3] },
  custom: { label: "Personalizado", gains: [0, 0, 0, 0, 0] },
};

export interface PersistedSettings {
  accentTheme: AccentThemeId;
  language: AppLanguage;
  darkTone: DarkTonePreset;
  uiDensity: UiDensityPreset;
  lowPowerVisuals: boolean;
  showWallpaper: boolean;
  wallpaperOpacity: number;
  dynamicPlayerTint: boolean;
  crossfadeSeconds: number;
  widgetStyle: WidgetStylePreset;
  hapticsEnabled: boolean;
  homeShowShowcase: boolean;
  homeShowGlobalSections: boolean;

  lyricsViewMode: LyricsViewMode;
  lyricsSize: LyricsSizePreset;
  lyricsAlign: LyricsAlignPreset;
  lyricsBlurInactive: boolean;
  trackOffsets: Record<string, number>;

  audioQuality: AudioQuality;
  preferredCodec: AudioCodec;
  dataSaverMode: DataSaverMode;
  wifiOnlyDownloads: boolean;
  prefetchNextTrack: boolean;
  compactArtwork: boolean;
  autoplaySimilar: boolean;
  defaultPlaybackContext: DefaultPlaybackContext;
  keepSpeedAcrossTracks: boolean;
  playbackRate: number;
  isPitchLinked: boolean;
  volume: number;
  muted: boolean;

  eqEnabled: boolean;
  eqPreset: EqualizerPresetKey;
  eqGains: number[];
  customEqPresets: CustomEqualizerPreset[];
  activeCustomEqId: string | null;

  lastFmEnabled: boolean;
  lastFmUsername: string;
  lastFmApiKey: string;
  lastFmApiSecret: string;
  lastFmSessionKey: string;
  lastFmThreshold: number;

  hiddenPlaylistIds: string[];
  showHiddenInLibrary: boolean;
}

const DEFAULT_SETTINGS: PersistedSettings = {
  accentTheme: "spoplayer",
  language: "es",
  darkTone: "standard",
  uiDensity: "comfortable",
  lowPowerVisuals: false,
  showWallpaper: true,
  wallpaperOpacity: 0.42,
  dynamicPlayerTint: true,
  crossfadeSeconds: 0,
  widgetStyle: "tinted",
  hapticsEnabled: true,
  homeShowShowcase: true,
  homeShowGlobalSections: true,

  lyricsViewMode: "cinematic",
  lyricsSize: "normal",
  lyricsAlign: "left",
  lyricsBlurInactive: false,
  trackOffsets: {},

  audioQuality: "high",
  preferredCodec: "aac",
  dataSaverMode: "cellular",
  wifiOnlyDownloads: true,
  prefetchNextTrack: true,
  compactArtwork: true,
  autoplaySimilar: true,
  defaultPlaybackContext: "resume",
  keepSpeedAcrossTracks: true,
  playbackRate: 1,
  isPitchLinked: true,
  volume: 1,
  muted: false,

  eqEnabled: false,
  eqPreset: "flat",
  eqGains: [0, 0, 0, 0, 0],
  customEqPresets: [],
  activeCustomEqId: null,

  lastFmEnabled: false,
  lastFmUsername: "",
  lastFmApiKey: DEFAULT_LASTFM_API_KEY,
  lastFmApiSecret: DEFAULT_LASTFM_SHARED_SECRET,
  lastFmSessionKey: "",
  lastFmThreshold: 50,

  hiddenPlaylistIds: [],
  showHiddenInLibrary: false,
};

interface SettingsState extends PersistedSettings {
  lastFmStatus: "idle" | "success" | "error";
  lastFmMessage: string | null;

  hydrate: () => void;
  patch: (partial: Partial<PersistedSettings>) => void;
  setTrackOffset: (trackId: string, offsetMs: number) => void;
  setEqPreset: (preset: EqualizerPresetKey) => void;
  setEqBandGain: (index: number, gain: number) => void;
  saveCustomEqPreset: (name: string) => void;
  applyCustomEqPreset: (id: string) => void;
  deleteCustomEqPreset: (id: string) => void;
  resetEq: () => void;
  toggleHiddenPlaylist: (id: string) => boolean;
  setLastFmStatus: (status: "idle" | "success" | "error", message?: string | null) => void;
  disconnectLastFm: () => void;
  resetAll: () => void;
}

function persistSettings(state: SettingsState): void {
  const data: PersistedSettings = {
    accentTheme: state.accentTheme,
    language: state.language,
    darkTone: state.darkTone,
    uiDensity: state.uiDensity,
    lowPowerVisuals: state.lowPowerVisuals,
    showWallpaper: state.showWallpaper,
    wallpaperOpacity: state.wallpaperOpacity,
    dynamicPlayerTint: state.dynamicPlayerTint,
    crossfadeSeconds: state.crossfadeSeconds,
    widgetStyle: state.widgetStyle,
    hapticsEnabled: state.hapticsEnabled,
    homeShowShowcase: state.homeShowShowcase,
    homeShowGlobalSections: state.homeShowGlobalSections,
    lyricsViewMode: state.lyricsViewMode,
    lyricsSize: state.lyricsSize,
    lyricsAlign: state.lyricsAlign,
    lyricsBlurInactive: state.lyricsBlurInactive,
    trackOffsets: state.trackOffsets,
    audioQuality: state.audioQuality,
    preferredCodec: state.preferredCodec,
    dataSaverMode: state.dataSaverMode,
    wifiOnlyDownloads: state.wifiOnlyDownloads,
    prefetchNextTrack: state.prefetchNextTrack,
    compactArtwork: state.compactArtwork,
    autoplaySimilar: state.autoplaySimilar,
    defaultPlaybackContext: state.defaultPlaybackContext,
    keepSpeedAcrossTracks: state.keepSpeedAcrossTracks,
    playbackRate: state.playbackRate,
    isPitchLinked: state.isPitchLinked,
    volume: state.volume,
    muted: state.muted,
    eqEnabled: state.eqEnabled,
    eqPreset: state.eqPreset,
    eqGains: state.eqGains,
    customEqPresets: state.customEqPresets,
    activeCustomEqId: state.activeCustomEqId,
    lastFmEnabled: state.lastFmEnabled,
    lastFmUsername: state.lastFmUsername,
    lastFmApiKey: state.lastFmApiKey,
    lastFmApiSecret: state.lastFmApiSecret,
    lastFmSessionKey: state.lastFmSessionKey,
    lastFmThreshold: state.lastFmThreshold,
    hiddenPlaylistIds: state.hiddenPlaylistIds,
    showHiddenInLibrary: state.showHiddenInLibrary,
  };
  setJsonDebounced(STORAGE_KEYS.SETTINGS, data);
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  ...DEFAULT_SETTINGS,
  lastFmStatus: "idle",
  lastFmMessage: null,

  hydrate: () => {
    const saved = getCachedJson<Partial<PersistedSettings>>(STORAGE_KEYS.SETTINGS, {});
    if (!saved || typeof saved !== "object") return;
    set({
      ...DEFAULT_SETTINGS,
      ...saved,
      wallpaperOpacity:
        typeof saved.wallpaperOpacity === "number" &&
        Number.isFinite(saved.wallpaperOpacity)
          ? Math.min(0.85, Math.max(0.15, saved.wallpaperOpacity))
          : DEFAULT_SETTINGS.wallpaperOpacity,
      eqGains:
        Array.isArray(saved.eqGains) && saved.eqGains.length === 5
          ? saved.eqGains
          : [...DEFAULT_SETTINGS.eqGains],
      customEqPresets: Array.isArray(saved.customEqPresets)
        ? saved.customEqPresets
        : [],
      hiddenPlaylistIds: Array.isArray(saved.hiddenPlaylistIds)
        ? saved.hiddenPlaylistIds
        : [],
      trackOffsets:
        saved.trackOffsets && typeof saved.trackOffsets === "object"
          ? saved.trackOffsets
          : {},
    });
  },

  patch: (partial) => {
    set(partial);
    persistSettings(get());
  },

  setTrackOffset: (trackId, offsetMs) => {
    const nextOffsets = { ...get().trackOffsets };
    if (offsetMs === 0) delete nextOffsets[trackId];
    else nextOffsets[trackId] = offsetMs;
    set({ trackOffsets: nextOffsets });
    persistSettings(get());
  },

  setEqPreset: (preset) => {
    const gains = EQUALIZER_PRESETS[preset]?.gains ?? [0, 0, 0, 0, 0];
    set({
      eqPreset: preset,
      eqGains: [...gains],
      activeCustomEqId: null,
      eqEnabled: true,
    });
    persistSettings(get());
  },

  setEqBandGain: (index, gain) => {
    const next = [...get().eqGains];
    next[index] = Math.max(-12, Math.min(12, Math.round(gain * 10) / 10));
    set({ eqGains: next, eqPreset: "custom", activeCustomEqId: null, eqEnabled: true });
    persistSettings(get());
  },

  saveCustomEqPreset: (name) => {
    const id = `eq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const clean = name.trim() || `Perfil ${get().customEqPresets.length + 1}`;
    const preset: CustomEqualizerPreset = { id, name: clean, gains: [...get().eqGains] };
    set((s) => ({
      customEqPresets: [...s.customEqPresets, preset],
      activeCustomEqId: id,
      eqPreset: "custom",
      eqEnabled: true,
    }));
    persistSettings(get());
  },

  applyCustomEqPreset: (id) => {
    const target = get().customEqPresets.find((p) => p.id === id);
    if (!target) return;
    set({
      eqGains: [...target.gains],
      eqPreset: "custom",
      activeCustomEqId: id,
      eqEnabled: true,
    });
    persistSettings(get());
  },

  deleteCustomEqPreset: (id) => {
    set((s) => ({
      customEqPresets: s.customEqPresets.filter((p) => p.id !== id),
      activeCustomEqId: s.activeCustomEqId === id ? null : s.activeCustomEqId,
    }));
    persistSettings(get());
  },

  resetEq: () => {
    set({
      eqEnabled: false,
      eqPreset: "flat",
      eqGains: [0, 0, 0, 0, 0],
      activeCustomEqId: null,
    });
    persistSettings(get());
  },

  toggleHiddenPlaylist: (id) => {
    const list = get().hiddenPlaylistIds;
    const isHidden = list.includes(id);
    set({
      hiddenPlaylistIds: isHidden ? list.filter((x) => x !== id) : [...list, id],
    });
    persistSettings(get());
    return !isHidden;
  },

  setLastFmStatus: (lastFmStatus, lastFmMessage = null) =>
    set({ lastFmStatus, lastFmMessage }),

  disconnectLastFm: () => {
    set({
      lastFmEnabled: false,
      lastFmUsername: "",
      lastFmSessionKey: "",
      lastFmStatus: "idle",
      lastFmMessage: null,
    });
    persistSettings(get());
  },

  resetAll: () => {
    set({ ...DEFAULT_SETTINGS, lastFmStatus: "idle", lastFmMessage: null });
    persistSettings(get());
  },
}));

export function useThemeColors(): ThemeColors {
  const accentTheme = useSettingsStore((s) => s.accentTheme);
  const darkTone = useSettingsStore((s) => s.darkTone);
  return useMemo(
    () => resolveThemeColors(accentTheme, darkTone),
    [accentTheme, darkTone],
  );
}
