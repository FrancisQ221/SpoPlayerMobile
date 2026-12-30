import { create } from "zustand";
import * as Haptics from "expo-haptics";
import { audioEngine } from "@/services/audioEngine";
import {
  getRadioTracks,
  invalidateCachedStream,
  prefetchAudioStream,
  resolveAudioStream,
} from "@/services/innertube";
import { scrobbleTrack, updateNowPlaying } from "@/services/lastFm";
import { fetchLyrics } from "@/services/lyrics";
import {
  getCachedNetworkSnapshot,
  isDataSaverActive,
  resolveEffectiveStreamPrefs,
} from "@/services/network";
import {
  getCachedJson,
  removeKeyDebounced,
  setJsonDebounced,
  STORAGE_KEYS,
} from "@/services/storage";
import { useSettingsStore } from "@/store/settingsStore";
import { useStatsStore } from "@/store/statsStore";
import { useOfflineStore } from "@/store/offlineStore";
import { isLocalTrackId, useLocalAudioStore } from "@/store/localAudioStore";
import {
  compactTrackSnapshot,
  formatArtists,
  type LyricsData,
  type RepeatMode,
  type Track,
} from "@/types/models";

const STREAM_EXPIRY_MARGIN_MS = 60_000;
const SLEEP_FADE_WINDOW_MS = 45_000;

interface PlaylistModalOptions {
  removeLabel?: string;
  onRemove?: () => void;
}

interface PersistedSession {
  currentTrack: Track | null;
  queue: Track[];
  currentIndex: number;
  playbackContext: string | null;
  positionMs: number;
  durationMs: number;
  shuffle: boolean;
  repeat: RepeatMode;
}

interface PlayerState {
  currentTrack: Track | null;
  queue: Track[];
  currentIndex: number;
  playbackContext: string | null;
  recentTracks: Track[];

  streamExpiresAtMs: number | null;
  activeStreamCodec: "aac" | "opus" | null;
  activeStreamBitrate: number | null;
  isOfflinePlayback: boolean;
  isDataSaverStream: boolean;

  isPlaying: boolean;
  isLoading: boolean;
  isBuffering: boolean;
  positionMs: number;
  durationMs: number;
  error: string | null;

  shuffle: boolean;
  repeat: RepeatMode;

  sleepTimerType: number | "end_of_track" | null;
  sleepTimerEnd: number | null;

  lyrics: LyricsData | null;
  lyricsLoading: boolean;
  lyricsOffsetMs: number;

  playerModalVisible: boolean;
  playlistModalTrack: Track | null;
  playlistModalRemoveLabel: string | null;
  playlistModalOnRemove: (() => void) | null;

  hydrate: () => void;
  playTrack: (
    track: Track,
    queue?: Track[],
    startIndex?: number,
    options?: {
      resumeFromMs?: number;
      skipMetaReload?: boolean;
      context?: string | null;
      skipCache?: boolean;
    },
  ) => Promise<void>;
  togglePlay: () => void;
  next: (fromAutoEnd?: boolean) => Promise<void>;
  previous: () => Promise<void>;
  seekTo: (ms: number) => Promise<void>;
  addToQueue: (track: Track) => void;
  playNext: (track: Track) => void;
  moveQueueItem: (fromIndex: number, toIndex: number) => void;
  removeFromQueue: (index: number) => void;
  clearQueue: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  setPlaybackRate: (rate: number) => void;
  setIsPitchLinked: (linked: boolean) => void;
  resetSpeed: () => void;
  setSleepTimer: (minutes: number | "end_of_track" | null) => void;
  selectLyricsCandidate: (candidateId: string) => void;
  adjustLyricsOffset: (deltaMs: number) => void;
  resetLyricsOffset: () => void;
  openPlayerModal: () => void;
  closePlayerModal: () => void;
  openPlaylistModal: (track: Track, options?: PlaylistModalOptions) => void;
  closePlaylistModal: () => void;
  reset: (clearRecent?: boolean) => void;
}

let activePlayAbort: AbortController | null = null;
let activeLyricsAbort: AbortController | null = null;
let retriedStreamForTrackId: string | null = null;
let pendingResumeSeekMs: number | null = null;
let trackPlaySessionId = 0;
let statsRecordedSessionId = -1;
let scrobbledSessionId = -1;
let sleepTimerInterval: ReturnType<typeof setInterval> | null = null;
let sleepBaseVolume: number | null = null;
let crossfadeTriggeredSessionId = -1;
let lastPersistedPosBucket = -1;
let lastPreviousPressAt = 0;

function hapticLight(): void {
  if (!useSettingsStore.getState().hapticsEnabled) return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

function pushRecent(recent: Track[], track: Track): Track[] {
  const snapshot = compactTrackSnapshot(track);
  return [snapshot, ...recent.filter((t) => t.id !== snapshot.id)].slice(0, 20);
}

function persistRecent(recent: Track[]): void {
  setJsonDebounced(STORAGE_KEYS.RECENT_TRACKS, recent);
}

function persistSession(state: PlayerState): void {
  const settings = useSettingsStore.getState();
  if (settings.defaultPlaybackContext !== "resume") {
    removeKeyDebounced(STORAGE_KEYS.PLAYER_SESSION);
    return;
  }
  const session: PersistedSession = {
    currentTrack: state.currentTrack ? compactTrackSnapshot(state.currentTrack) : null,
    queue: state.queue.slice(0, 80).map(compactTrackSnapshot),
    currentIndex: state.currentIndex,
    playbackContext: state.playbackContext,
    positionMs: state.positionMs,
    durationMs: state.durationMs,
    shuffle: state.shuffle,
    repeat: state.repeat,
  };
  setJsonDebounced(STORAGE_KEYS.PLAYER_SESSION, session);
}

function parseExpiryMs(expiresAt: string | null): number | null {
  if (!expiresAt) return null;
  const parsed = Date.parse(expiresAt);
  return Number.isFinite(parsed) ? parsed : null;
}

function buildMetadata(track: Track) {
  return {
    title: track.title,
    artist: formatArtists(track.artists),
    albumTitle: track.album?.title,
    artworkUrl: track.cover?.url,
  };
}

function pickNextTrackIndex(state: PlayerState): number {
  const { queue, currentIndex, shuffle, repeat } = state;
  if (queue.length === 0) return -1;
  if (shuffle && queue.length > 1) {
    let candidate = currentIndex;
    let tries = 0;
    while (candidate === currentIndex && tries < 6) {
      candidate = Math.floor(Math.random() * queue.length);
      tries += 1;
    }
    return candidate;
  }
  if (currentIndex + 1 < queue.length) return currentIndex + 1;
  if (repeat === "all") return 0;
  return -1;
}

function prefetchNextIfAvailable(state: PlayerState): void {
  const settings = useSettingsStore.getState();
  if (!settings.prefetchNextTrack) return;
  const nextIdx = pickNextTrackIndex(state);
  const nextTrack = nextIdx >= 0 ? state.queue[nextIdx] : undefined;
  if (!nextTrack || nextTrack.id === state.currentTrack?.id) return;
  if (isLocalTrackId(nextTrack.id) || useOfflineStore.getState().isDownloaded(nextTrack.id)) {
    return;
  }
  // Only resolves a tiny ~8KB JSON stream URL (NOT the audio bytes), keeping skips instant
  // even with Data Saver enabled on cellular.
  const saving = isDataSaverActive(settings.dataSaverMode, getCachedNetworkSnapshot());
  prefetchAudioStream(nextTrack.id, {
    quality: saving ? "low" : settings.audioQuality,
    preferredCodec: saving ? "aac" : settings.preferredCodec,
  });
}

function stopSleepInterval(): void {
  if (sleepTimerInterval) {
    clearInterval(sleepTimerInterval);
    sleepTimerInterval = null;
  }
}

export const usePlayerStore = create<PlayerState>((set, get) => {
  const restoreSleepVolumeIfNeeded = () => {
    if (sleepBaseVolume !== null) {
      const vol = sleepBaseVolume;
      sleepBaseVolume = null;
      audioEngine.setVolume(vol);
      useSettingsStore.getState().patch({ volume: vol });
    }
  };

  const ensureSleepWatcher = () => {
    if (sleepTimerInterval) return;
    sleepTimerInterval = setInterval(() => {
      const st = get();
      if (!st.sleepTimerEnd || st.sleepTimerType === "end_of_track") {
        stopSleepInterval();
        return;
      }
      const remaining = st.sleepTimerEnd - Date.now();
      if (remaining <= 0) {
        restoreSleepVolumeIfNeeded();
        if (st.isPlaying) {
          audioEngine.pause();
          set({ isPlaying: false });
        }
        set({ sleepTimerType: null, sleepTimerEnd: null });
        stopSleepInterval();
        return;
      }
      if (!st.isPlaying) return;
      if (remaining <= SLEEP_FADE_WINDOW_MS) {
        const curVol = useSettingsStore.getState().volume;
        if (sleepBaseVolume === null) {
          sleepBaseVolume = curVol > 0 ? curVol : 1;
        }
        const faded = Math.max(0, sleepBaseVolume * (remaining / SLEEP_FADE_WINDOW_MS));
        audioEngine.setVolume(faded);
      }
    }, 1000);
  };

  audioEngine.setStatusListener((snap) => {
    const state = get();
    if (!state.currentTrack) return;

    if (snap.error) {
      if (retriedStreamForTrackId !== state.currentTrack.id) {
        retriedStreamForTrackId = state.currentTrack.id;
        invalidateCachedStream(state.currentTrack.id);
        void get().playTrack(state.currentTrack, state.queue, state.currentIndex, {
          resumeFromMs: state.positionMs,
          skipMetaReload: true,
          skipCache: true,
        });
        return;
      }
      set({
        isPlaying: false,
        isLoading: false,
        isBuffering: false,
        error: "Error de reproducción. Toca Reproducir para reintentar.",
      });
      return;
    }

    if (pendingResumeSeekMs !== null && snap.durationMs > 0) {
      const target = Math.min(pendingResumeSeekMs, snap.durationMs);
      pendingResumeSeekMs = null;
      if (target > 500) {
        void audioEngine.seekTo(target);
      }
    }

    const effectivePos = pendingResumeSeekMs !== null ? state.positionMs : snap.positionMs;
    const effectiveDur = snap.durationMs > 0 ? snap.durationMs : state.durationMs;
    const settings = useSettingsStore.getState();

    // Smooth crossfade fade-out approaching end of track (when enabled)
    if (
      snap.isPlaying &&
      settings.crossfadeSeconds > 0 &&
      effectiveDur > 15_000 &&
      !state.sleepTimerEnd &&
      state.repeat !== "one"
    ) {
      const fadeMs = settings.crossfadeSeconds * 1000;
      const remaining = effectiveDur - effectivePos;
      if (remaining > 0 && remaining <= fadeMs) {
        const factor = Math.max(0.08, remaining / fadeMs);
        audioEngine.setVolume(settings.volume * factor);
        if (remaining <= 650 && crossfadeTriggeredSessionId !== trackPlaySessionId) {
          crossfadeTriggeredSessionId = trackPlaySessionId;
          void get().next(true);
          return;
        }
      }
    }

    // Record local stats once per play after 30s or 45% of track
    if (
      snap.isPlaying &&
      statsRecordedSessionId !== trackPlaySessionId &&
      effectivePos >= Math.min(30_000, effectiveDur > 0 ? effectiveDur * 0.45 : 30_000)
    ) {
      statsRecordedSessionId = trackPlaySessionId;
      useStatsStore
        .getState()
        .recordPlay(state.currentTrack, effectiveDur > 0 ? effectiveDur : 180_000);
    }

    // Last.fm scrobbling at configured threshold
    if (
      snap.isPlaying &&
      settings.lastFmEnabled &&
      settings.lastFmSessionKey &&
      scrobbledSessionId !== trackPlaySessionId &&
      effectiveDur > 30_000
    ) {
      const pct = (effectivePos / effectiveDur) * 100;
      if (pct >= settings.lastFmThreshold) {
        scrobbledSessionId = trackPlaySessionId;
        void scrobbleTrack(
          {
            artist: formatArtists(state.currentTrack.artists),
            track: state.currentTrack.title,
            album: state.currentTrack.album?.title,
            durationSec: effectiveDur / 1000,
          },
          {
            apiKey: settings.lastFmApiKey,
            apiSecret: settings.lastFmApiSecret,
            sessionKey: settings.lastFmSessionKey,
          },
        ).then((res) => {
          useSettingsStore
            .getState()
            .setLastFmStatus(
              res.success ? "success" : "error",
              res.success ? `Scrobble: ${state.currentTrack?.title ?? ""}` : res.error,
            );
        });
      }
    }

    set({
      isPlaying: snap.isPlaying,
      isBuffering: snap.isBuffering,
      positionMs: effectivePos,
      ...(snap.durationMs > 0 ? { durationMs: snap.durationMs } : {}),
    });

    // Save session every ~5s of playback to avoid constant writes
    const bucket = Math.floor(effectivePos / 5000);
    if (bucket !== lastPersistedPosBucket) {
      lastPersistedPosBucket = bucket;
      persistSession(get());
    }

    if (snap.didJustFinish && state.currentTrack && !state.isLoading) {
      if (state.sleepTimerType === "end_of_track") {
        audioEngine.pause();
        set({ isPlaying: false, sleepTimerType: null, sleepTimerEnd: null });
        return;
      }
      void get().next(true);
    }
  });

  const loadLyricsForTrack = (track: Track) => {
    activeLyricsAbort?.abort();
    const ctrl = new AbortController();
    activeLyricsAbort = ctrl;
    const savedOffset = useSettingsStore.getState().trackOffsets[track.id] ?? 0;
    set({ lyrics: null, lyricsLoading: true, lyricsOffsetMs: savedOffset });
    void fetchLyrics({
      title: track.title,
      artist: formatArtists(track.artists),
      durationMs: track.durationMs,
      signal: ctrl.signal,
    })
      .then((data) => {
        if (!ctrl.signal.aborted) {
          set({ lyrics: data, lyricsLoading: false });
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) {
          set({ lyrics: null, lyricsLoading: false });
        }
      });
  };

  const ensureRadioIfNeeded = async (track: Track) => {
    const settings = useSettingsStore.getState();
    if (!settings.autoplaySimilar) return;
    const state = get();
    if (state.queue.length > 1) return;
    try {
      const radio = await getRadioTracks(track.id, 18);
      const latest = get();
      if (
        latest.currentTrack?.id === track.id &&
        latest.queue.length <= 1 &&
        radio.length > 0
      ) {
        const nextState = { queue: [track, ...radio], playbackContext: "Radio similar" };
        set(nextState);
        prefetchNextIfAvailable(get());
        persistSession(get());
      }
    } catch {
      // Optional autofill
    }
  };

  return {
    currentTrack: null,
    queue: [],
    currentIndex: -1,
    playbackContext: null,
    recentTracks: [],

    streamExpiresAtMs: null,
    activeStreamCodec: null,
    activeStreamBitrate: null,
    isOfflinePlayback: false,
    isDataSaverStream: false,

    isPlaying: false,
    isLoading: false,
    isBuffering: false,
    positionMs: 0,
    durationMs: 0,
    error: null,

    shuffle: false,
    repeat: "off",

    sleepTimerType: null,
    sleepTimerEnd: null,

    lyrics: null,
    lyricsLoading: false,
    lyricsOffsetMs: 0,

    playerModalVisible: false,
    playlistModalTrack: null,
    playlistModalRemoveLabel: null,
    playlistModalOnRemove: null,

    hydrate: () => {
      const rawRecent = getCachedJson<Track[]>(STORAGE_KEYS.RECENT_TRACKS, []);
      const recentTracks = Array.isArray(rawRecent)
        ? rawRecent
            .filter((t) => t && typeof t.id === "string")
            .map(compactTrackSnapshot)
            .slice(0, 20)
        : [];

      const settings = useSettingsStore.getState();
      if (settings.defaultPlaybackContext === "resume") {
        const session = getCachedJson<PersistedSession | null>(
          STORAGE_KEYS.PLAYER_SESSION,
          null,
        );
        if (session?.currentTrack?.id) {
          const offset = settings.trackOffsets[session.currentTrack.id] ?? 0;
          set({
            recentTracks,
            currentTrack: compactTrackSnapshot(session.currentTrack),
            queue: Array.isArray(session.queue)
              ? session.queue.map(compactTrackSnapshot)
              : [compactTrackSnapshot(session.currentTrack)],
            currentIndex: Math.max(0, session.currentIndex || 0),
            playbackContext: session.playbackContext ?? null,
            positionMs: Math.max(0, session.positionMs || 0),
            durationMs: Math.max(0, session.durationMs || session.currentTrack.durationMs || 0),
            shuffle: Boolean(session.shuffle),
            repeat: session.repeat || "off",
            isPlaying: false,
            lyricsOffsetMs: offset,
          });
          // Preload lyrics quietly in background so Player opens instantly
          loadLyricsForTrack(compactTrackSnapshot(session.currentTrack));
          return;
        }
      }

      set({ recentTracks });
    },

    playTrack: async (track, incomingQueue, startIndex, options) => {
      activePlayAbort?.abort();
      const ctrl = new AbortController();
      activePlayAbort = ctrl;

      const settings = useSettingsStore.getState();
      const resumeFromMs = options?.resumeFromMs ?? 0;
      const skipMetaReload = Boolean(options?.skipMetaReload);

      if (!skipMetaReload) {
        retriedStreamForTrackId = null;
        trackPlaySessionId += 1;
        statsRecordedSessionId = -1;
        scrobbledSessionId = -1;
        lastPersistedPosBucket = -1;
        if (!settings.keepSpeedAcrossTracks && settings.playbackRate !== 1) {
          useSettingsStore.getState().patch({ playbackRate: 1 });
        }
      }

      pendingResumeSeekMs = resumeFromMs > 500 ? resumeFromMs : null;

      const queue = incomingQueue && incomingQueue.length > 0 ? incomingQueue : [track];
      const idx =
        typeof startIndex === "number" && startIndex >= 0
          ? startIndex
          : Math.max(0, queue.findIndex((t) => t.id === track.id));

      const nextRecent = skipMetaReload
        ? get().recentTracks
        : pushRecent(get().recentTracks, track);

      if (!skipMetaReload) {
        persistRecent(nextRecent);
      }

      const playbackContext =
        options?.context !== undefined ? options.context : get().playbackContext;

      set({
        currentTrack: track,
        queue,
        currentIndex: idx,
        playbackContext,
        recentTracks: nextRecent,
        streamExpiresAtMs: null,
        isLoading: true,
        isBuffering: false,
        isPlaying: false,
        positionMs: resumeFromMs > 0 ? resumeFromMs : 0,
        durationMs: track.durationMs || get().durationMs || 0,
        error: null,
      });

      if (!skipMetaReload) {
        loadLyricsForTrack(track);
        void ensureRadioIfNeeded(track);
      }
      persistSession(get());

      try {
        const latestSettings = useSettingsStore.getState();

        // 0. Local device audio file playback
        if (isLocalTrackId(track.id)) {
          const localItem = useLocalAudioStore
            .getState()
            .tracks.find((lt) => lt.id === track.id);
          if (!localItem?.uri) {
            throw new Error("El archivo de audio local ya no está disponible.");
          }
          await audioEngine.loadAndPlay(localItem.uri, buildMetadata(track), {
            startPositionMs: resumeFromMs,
            volume: latestSettings.volume,
            muted: latestSettings.muted,
            playbackRate: latestSettings.playbackRate,
            shouldCorrectPitch: latestSettings.isPitchLinked,
          });
          if (ctrl.signal.aborted) return;

          set({
            isLoading: false,
            isPlaying: true,
            isOfflinePlayback: true,
            isDataSaverStream: false,
            streamExpiresAtMs: null,
            activeStreamCodec: "aac",
            activeStreamBitrate: 0,
            error: null,
          });
          return;
        }

        const offlineStore = useOfflineStore.getState();
        const localOfflineUri = !options?.skipCache
          ? offlineStore.getLocalUri(track.id)
          : null;

        const targetStartVol =
          latestSettings.crossfadeSeconds > 0 && resumeFromMs === 0
            ? latestSettings.volume * 0.25
            : latestSettings.volume;
        const fadeInAfterStart = () => {
          if (latestSettings.crossfadeSeconds <= 0 || resumeFromMs > 0) return;
          const baseVol = useSettingsStore.getState().volume;
          let step = 1;
          const steps = 4;
          const id = setInterval(() => {
            step += 1;
            const cur = useSettingsStore.getState().volume;
            if (Math.abs(cur - baseVol) > 0.01) {
              clearInterval(id);
              return;
            }
            audioEngine.setVolume(Math.min(baseVol, baseVol * (0.25 + (0.75 * step) / steps)));
            if (step >= steps) clearInterval(id);
          }, 180);
        };

        if (localOfflineUri) {
          const entry = offlineStore.entries[track.id];
          await audioEngine.loadAndPlay(localOfflineUri, buildMetadata(track), {
            startPositionMs: resumeFromMs,
            volume: targetStartVol,
            muted: latestSettings.muted,
            playbackRate: latestSettings.playbackRate,
            shouldCorrectPitch: latestSettings.isPitchLinked,
          });
          if (ctrl.signal.aborted) return;
          fadeInAfterStart();

          set({
            isLoading: false,
            isPlaying: true,
            isOfflinePlayback: true,
            isDataSaverStream: false,
            streamExpiresAtMs: null,
            activeStreamCodec: entry?.codec ?? "aac",
            activeStreamBitrate: entry?.bitrate ?? 128,
            error: null,
          });
          return;
        }

        const netSnap = getCachedNetworkSnapshot();
        const savingNow = isDataSaverActive(latestSettings.dataSaverMode, netSnap);
        const effectivePrefs = savingNow
          ? { quality: "low" as const, preferredCodec: "aac" as const, dataSaverActive: true }
          : {
              quality: latestSettings.audioQuality,
              preferredCodec: latestSettings.preferredCodec,
              dataSaverActive: false,
            };
        // Refresh cached network state lazily in the background without blocking playback start
        void resolveEffectiveStreamPrefs();

        const stream = await resolveAudioStream(track.id, {
          quality: effectivePrefs.quality,
          preferredCodec: effectivePrefs.preferredCodec,
          skipCache: options?.skipCache,
          signal: ctrl.signal,
        });
        if (ctrl.signal.aborted) return;

        await audioEngine.loadAndPlay(stream.url, buildMetadata(track), {
          startPositionMs: resumeFromMs,
          volume: targetStartVol,
          muted: latestSettings.muted,
          playbackRate: latestSettings.playbackRate,
          shouldCorrectPitch: latestSettings.isPitchLinked,
        });
        if (ctrl.signal.aborted) return;
        fadeInAfterStart();

        set({
          isLoading: false,
          isPlaying: true,
          isOfflinePlayback: false,
          isDataSaverStream: effectivePrefs.dataSaverActive,
          streamExpiresAtMs: parseExpiryMs(stream.expiresAt),
          activeStreamCodec: stream.codec,
          activeStreamBitrate: stream.bitrate,
          error: null,
        });

        // Prefetch the next track so skips/transitions start instantaneously
        prefetchNextIfAvailable(get());

        // Last.fm Now Playing
        if (
          !skipMetaReload &&
          latestSettings.lastFmEnabled &&
          latestSettings.lastFmSessionKey
        ) {
          void updateNowPlaying(
            {
              artist: formatArtists(track.artists),
              track: track.title,
              album: track.album?.title,
              durationSec: track.durationMs > 0 ? track.durationMs / 1000 : undefined,
            },
            {
              apiKey: latestSettings.lastFmApiKey,
              apiSecret: latestSettings.lastFmApiSecret,
              sessionKey: latestSettings.lastFmSessionKey,
            },
          );
        }
      } catch (err) {
        if (ctrl.signal.aborted) return;
        pendingResumeSeekMs = null;
        set({
          isLoading: false,
          isPlaying: false,
          error:
            err instanceof Error
              ? err.message
              : "No se pudo cargar el audio de esta canción.",
        });
      }
    },

    togglePlay: () => {
      const {
        isPlaying,
        currentTrack,
        isLoading,
        isOfflinePlayback,
        streamExpiresAtMs,
        positionMs,
        queue,
        currentIndex,
        error,
      } = get();
      if (!currentTrack || isLoading) return;
      hapticLight();

      if (isPlaying) {
        audioEngine.pause();
        set({ isPlaying: false });
        return;
      }

      const needsResolve =
        !isOfflinePlayback &&
        (streamExpiresAtMs === null ||
          Date.now() >= streamExpiresAtMs - STREAM_EXPIRY_MARGIN_MS ||
          Boolean(error));

      if (needsResolve) {
        void get().playTrack(currentTrack, queue, currentIndex, {
          resumeFromMs: positionMs,
          skipMetaReload: true,
        });
        return;
      }

      audioEngine.play();
      set({ isPlaying: true });
    },

    next: async (fromAutoEnd = false) => {
      const { queue, repeat, currentTrack } = get();
      if (!currentTrack) return;
      if (!fromAutoEnd) hapticLight();

      if (fromAutoEnd && repeat === "one") {
        await audioEngine.seekTo(0);
        audioEngine.play();
        set({ isPlaying: true, positionMs: 0 });
        return;
      }

      if (queue.length <= 1) {
        // Auto-expand single-track queue with radio so Next always skips to another song
        try {
          const radio = await getRadioTracks(currentTrack.id, 18);
          if (radio.length > 0) {
            const expanded = [currentTrack, ...radio];
            set({ queue: expanded, currentIndex: 0, playbackContext: "Radio similar" });
            await get().playTrack(radio[0], expanded, 1);
            return;
          }
        } catch {
          // fall through to existing fallback
        }
        if (queue.length === 0) return;
      }

      let nextIndex = pickNextTrackIndex(get());
      if (nextIndex < 0) {
        if (!fromAutoEnd) {
          nextIndex = 0;
        } else {
          set({ isPlaying: false });
          return;
        }
      }

      const nextTrack = queue[nextIndex];
      if (nextTrack) {
        await get().playTrack(nextTrack, queue, nextIndex);
      }
    },

    previous: async () => {
      const { queue, currentIndex, positionMs, currentTrack, recentTracks } = get();
      if (!currentTrack) return;
      hapticLight();

      const now = Date.now();
      const isDoubleTap = now - lastPreviousPressAt < 4000;
      lastPreviousPressAt = now;

      // Single tap after 5s restarts current track; pressing again within 4s
      // (or tapping when <= 5s) always jumps straight to the previous song.
      if (positionMs > 5000 && !isDoubleTap) {
        await audioEngine.seekTo(0);
        set({ positionMs: 0 });
        return;
      }

      if (queue.length > 1) {
        const prevIndex = currentIndex <= 0 ? queue.length - 1 : currentIndex - 1;
        const prevTrack = queue[prevIndex];
        if (prevTrack) {
          lastPreviousPressAt = 0;
          await get().playTrack(prevTrack, queue, prevIndex);
          return;
        }
      }

      // Single-track queue fallback: play the previous track from listening history
      const prevRecent = recentTracks.find((t) => t.id !== currentTrack.id);
      if (prevRecent) {
        lastPreviousPressAt = 0;
        await get().playTrack(prevRecent, [prevRecent, currentTrack], 0);
        return;
      }

      await audioEngine.seekTo(0);
      set({ positionMs: 0 });
    },

    seekTo: async (ms) => {
      const clamped = Math.max(0, Math.min(ms, get().durationMs || ms));
      pendingResumeSeekMs = null;
      set({ positionMs: clamped });
      await audioEngine.seekTo(clamped);
    },

    addToQueue: (track) => {
      hapticLight();
      set((s) => ({ queue: [...s.queue, compactTrackSnapshot(track)] }));
      persistSession(get());
      prefetchNextIfAvailable(get());
    },

    playNext: (track) => {
      hapticLight();
      set((s) => {
        if (!s.currentTrack) {
          return { queue: [compactTrackSnapshot(track)], currentIndex: 0 };
        }
        const insertAt = Math.max(0, s.currentIndex + 1);
        const nextQueue = [...s.queue];
        nextQueue.splice(insertAt, 0, compactTrackSnapshot(track));
        return { queue: nextQueue };
      });
      persistSession(get());
      prefetchNextIfAvailable(get());
    },

    moveQueueItem: (fromIndex, toIndex) => {
      set((s) => {
        if (
          fromIndex < 0 ||
          toIndex < 0 ||
          fromIndex >= s.queue.length ||
          toIndex >= s.queue.length ||
          fromIndex === toIndex
        ) {
          return s;
        }
        const nextQueue = [...s.queue];
        const [moved] = nextQueue.splice(fromIndex, 1);
        nextQueue.splice(toIndex, 0, moved);
        let nextIndex = s.currentIndex;
        if (s.currentIndex === fromIndex) nextIndex = toIndex;
        else if (fromIndex < s.currentIndex && toIndex >= s.currentIndex) {
          nextIndex -= 1;
        } else if (fromIndex > s.currentIndex && toIndex <= s.currentIndex) {
          nextIndex += 1;
        }
        return { queue: nextQueue, currentIndex: nextIndex };
      });
      persistSession(get());
    },

    removeFromQueue: (index) => {
      set((s) => {
        if (index === s.currentIndex) return s;
        const nextQueue = s.queue.filter((_, i) => i !== index);
        const nextIndex = index < s.currentIndex ? s.currentIndex - 1 : s.currentIndex;
        return { queue: nextQueue, currentIndex: nextIndex };
      });
      persistSession(get());
    },

    clearQueue: () => {
      set((s) => ({
        queue: s.currentTrack ? [s.currentTrack] : [],
        currentIndex: s.currentTrack ? 0 : -1,
        playbackContext: null,
      }));
      persistSession(get());
    },

    toggleShuffle: () => {
      hapticLight();
      set((s) => ({ shuffle: !s.shuffle }));
      persistSession(get());
    },

    cycleRepeat: () => {
      hapticLight();
      set((s) => ({
        repeat: s.repeat === "off" ? "all" : s.repeat === "all" ? "one" : "off",
      }));
      persistSession(get());
    },

    setVolume: (volume) => {
      const clamped = Math.max(0, Math.min(1, volume));
      sleepBaseVolume = null;
      useSettingsStore.getState().patch({ volume: clamped, muted: clamped === 0 });
      audioEngine.setVolume(clamped);
      audioEngine.setMuted(clamped === 0);
    },

    toggleMute: () => {
      hapticLight();
      const s = useSettingsStore.getState();
      const nextMuted = !s.muted;
      useSettingsStore.getState().patch({ muted: nextMuted });
      audioEngine.setMuted(nextMuted);
    },

    setPlaybackRate: (rate) => {
      const clamped = Math.max(0.5, Math.min(2.0, Math.round(rate * 20) / 20));
      const { isPitchLinked } = useSettingsStore.getState();
      useSettingsStore.getState().patch({ playbackRate: clamped });
      audioEngine.setPlaybackRate(clamped, isPitchLinked);
    },

    setIsPitchLinked: (linked) => {
      const { playbackRate } = useSettingsStore.getState();
      useSettingsStore.getState().patch({ isPitchLinked: linked });
      audioEngine.setPlaybackRate(playbackRate, linked);
    },

    resetSpeed: () => {
      useSettingsStore.getState().patch({ playbackRate: 1, isPitchLinked: true });
      audioEngine.setPlaybackRate(1, true);
    },

    setSleepTimer: (minutes) => {
      hapticLight();
      restoreSleepVolumeIfNeeded();
      stopSleepInterval();
      if (minutes === null) {
        set({ sleepTimerType: null, sleepTimerEnd: null });
        return;
      }
      if (minutes === "end_of_track") {
        set({ sleepTimerType: "end_of_track", sleepTimerEnd: null });
        return;
      }
      set({
        sleepTimerType: minutes,
        sleepTimerEnd: Date.now() + minutes * 60 * 1000,
      });
      ensureSleepWatcher();
    },

    selectLyricsCandidate: (candidateId) => {
      const current = get().lyrics;
      if (!current) return;
      const chosen = current.candidates.find((c) => c.id === candidateId);
      if (!chosen) return;
      set({
        lyrics: {
          ...current,
          synced: chosen.synced,
          lines: chosen.lines,
          plain: chosen.plain,
          source: chosen.source,
          activeCandidateId: chosen.id,
        },
      });
    },

    adjustLyricsOffset: (deltaMs) => {
      const trackId = get().currentTrack?.id;
      const next = Math.max(-10_000, Math.min(10_000, get().lyricsOffsetMs + deltaMs));
      set({ lyricsOffsetMs: next });
      if (trackId) useSettingsStore.getState().setTrackOffset(trackId, next);
    },

    resetLyricsOffset: () => {
      const trackId = get().currentTrack?.id;
      set({ lyricsOffsetMs: 0 });
      if (trackId) useSettingsStore.getState().setTrackOffset(trackId, 0);
    },

    openPlayerModal: () => set({ playerModalVisible: true }),
    closePlayerModal: () => set({ playerModalVisible: false }),
    openPlaylistModal: (track, options) =>
      set({
        playlistModalTrack: track,
        playlistModalRemoveLabel: options?.removeLabel ?? null,
        playlistModalOnRemove: options?.onRemove ?? null,
      }),
    closePlaylistModal: () =>
      set({
        playlistModalTrack: null,
        playlistModalRemoveLabel: null,
        playlistModalOnRemove: null,
      }),

    reset: (clearRecent = false) => {
      activePlayAbort?.abort();
      activePlayAbort = null;
      activeLyricsAbort?.abort();
      activeLyricsAbort = null;
      retriedStreamForTrackId = null;
      pendingResumeSeekMs = null;
      lastPersistedPosBucket = -1;
      stopSleepInterval();
      sleepBaseVolume = null;
      audioEngine.dispose();
      removeKeyDebounced(STORAGE_KEYS.PLAYER_SESSION);

      if (clearRecent) {
        removeKeyDebounced(STORAGE_KEYS.RECENT_TRACKS);
      }

      set((s) => ({
        currentTrack: null,
        queue: [],
        currentIndex: -1,
        playbackContext: null,
        recentTracks: clearRecent ? [] : s.recentTracks,
        streamExpiresAtMs: null,
        activeStreamCodec: null,
        activeStreamBitrate: null,
        isPlaying: false,
        isLoading: false,
        isBuffering: false,
        positionMs: 0,
        durationMs: 0,
        error: null,
        sleepTimerType: null,
        sleepTimerEnd: null,
        lyrics: null,
        lyricsLoading: false,
        lyricsOffsetMs: 0,
        playerModalVisible: false,
        playlistModalTrack: null,
        playlistModalRemoveLabel: null,
        playlistModalOnRemove: null,
      }));
    },
  };
});
