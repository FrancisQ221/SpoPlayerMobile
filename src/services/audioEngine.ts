import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioMetadata,
  type AudioPlayer,
} from "expo-audio";

export interface PlaybackStatusSnapshot {
  isPlaying: boolean;
  isBuffering: boolean;
  positionMs: number;
  durationMs: number;
  didJustFinish: boolean;
  error: string | null;
}

export interface LoadAndPlayOptions {
  startPositionMs?: number;
  volume?: number;
  muted?: boolean;
  playbackRate?: number;
  shouldCorrectPitch?: boolean;
}

type StatusListener = (snapshot: PlaybackStatusSnapshot) => void;

const LOCK_SCREEN_OPTIONS = {
  showNextTrack: true,
  showPreviousTrack: true,
  showSeekForward: false,
  showSeekBackward: false,
};

class NativeAudioEngine {
  private player: AudioPlayer | null = null;
  private listener: StatusListener | null = null;
  private subscription: { remove: () => void } | null = null;
  private configured = false;
  private wasPlayingAtEnd = false;
  private lockScreenActive = false;

  async ensureAudioMode(): Promise<void> {
    if (this.configured) return;
    try {
      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: true,
        interruptionMode: "doNotMix",
      });
      this.configured = true;
    } catch {
      // Fallback: continue without failing playback
    }
  }

  setStatusListener(cb: StatusListener): void {
    this.listener = cb;
  }

  private attachListener(player: AudioPlayer): void {
    try {
      this.subscription?.remove();
    } catch {
      // ignore
    }

    this.subscription = player.addListener("playbackStatusUpdate", (status) => {
      const positionMs = Math.max(0, Math.round((status.currentTime ?? 0) * 1000));
      const durationMs = Math.max(0, Math.round((status.duration ?? 0) * 1000));
      const finished = Boolean(status.didJustFinish);
      const error = status.error ? String(status.error) : null;

      if (finished && this.wasPlayingAtEnd) return;
      if (finished) this.wasPlayingAtEnd = true;
      if (status.playing && !finished) this.wasPlayingAtEnd = false;

      this.listener?.({
        isPlaying: Boolean(status.playing),
        isBuffering: Boolean(status.isBuffering),
        positionMs,
        durationMs,
        didJustFinish: finished,
        error,
      });
    });
  }

  private lastMetadataKey = "";

  private normalizeMetadata(metadata?: AudioMetadata): AudioMetadata | undefined {
    if (!metadata) return undefined;
    let artworkUrl = metadata.artworkUrl;
    if (artworkUrl && /(?:googleusercontent\.com|yt3\.ggpht\.com)/i.test(artworkUrl)) {
      const suffix = "=w256-h256-l85-rj";
      if (/=w\d+-h\d+/.test(artworkUrl)) {
        artworkUrl = artworkUrl.replace(/=w\d+-h\d+(?:-[a-zA-Z0-9_-]+)*/, suffix);
      } else if (/=s\d+/.test(artworkUrl)) {
        artworkUrl = artworkUrl.replace(/=s\d+(?:-[a-zA-Z0-9_-]+)*/, suffix);
      } else {
        artworkUrl = `${artworkUrl}${suffix}`;
      }
    }
    return { ...metadata, artworkUrl };
  }

  private syncLockScreen(player: AudioPlayer, metadata?: AudioMetadata): void {
    const cleanMeta = this.normalizeMetadata(metadata);
    const metaKey = cleanMeta
      ? `${cleanMeta.title ?? ""}|${cleanMeta.artist ?? ""}|${cleanMeta.albumTitle ?? ""}|${cleanMeta.artworkUrl ?? ""}`
      : "";
    try {
      if (!this.lockScreenActive) {
        player.setActiveForLockScreen(true, cleanMeta, LOCK_SCREEN_OPTIONS);
        this.lockScreenActive = true;
        this.lastMetadataKey = metaKey;
      } else if (cleanMeta && metaKey !== this.lastMetadataKey) {
        player.updateLockScreenMetadata(cleanMeta);
        this.lastMetadataKey = metaKey;
      }
    } catch {
      // Lock screen controls may be unavailable in some environments
    }
  }

  private applyAudioParams(player: AudioPlayer, opts: LoadAndPlayOptions): void {
    if (typeof opts.volume === "number") {
      try {
        player.volume = Math.max(0, Math.min(1, opts.volume));
      } catch {
        // ignore
      }
    }
    if (typeof opts.muted === "boolean") {
      try {
        player.muted = opts.muted;
      } catch {
        // ignore
      }
    }
    if (typeof opts.playbackRate === "number") {
      this.applyRateOnPlayer(player, opts.playbackRate, opts.shouldCorrectPitch ?? true);
    }
  }

  private applyRateOnPlayer(
    player: AudioPlayer,
    rate: number,
    shouldCorrectPitch: boolean,
  ): void {
    const clamped = Math.max(0.5, Math.min(2.0, rate));
    try {
      player.shouldCorrectPitch = shouldCorrectPitch;
      player.setPlaybackRate(clamped, shouldCorrectPitch ? "high" : undefined);
    } catch {
      // ignore on platforms without pitch/rate support
    }
  }

  async loadAndPlay(
    url: string,
    metadata?: AudioMetadata,
    options: LoadAndPlayOptions = {},
  ): Promise<void> {
    await this.ensureAudioMode();
    this.wasPlayingAtEnd = false;
    const startPositionMs = options.startPositionMs ?? 0;

    if (this.player) {
      try {
        this.player.replace({ uri: url });
        this.applyAudioParams(this.player, options);
        this.syncLockScreen(this.player, metadata);
        if (startPositionMs > 0) {
          await this.player.seekTo(startPositionMs / 1000);
        }
        this.player.play();
        return;
      } catch {
        this.dispose();
      }
    }

    const player = createAudioPlayer({ uri: url }, { updateInterval: 500 });
    this.player = player;
    this.attachListener(player);
    this.applyAudioParams(player, options);
    this.syncLockScreen(player, metadata);

    if (startPositionMs > 0) {
      try {
        await player.seekTo(startPositionMs / 1000);
      } catch {
        // ignore initial seek error
      }
    }

    player.play();
  }

  updateMetadata(metadata: AudioMetadata): void {
    if (!this.player || !this.lockScreenActive) return;
    const cleanMeta = this.normalizeMetadata(metadata);
    if (!cleanMeta) return;
    try {
      this.player.updateLockScreenMetadata(cleanMeta);
    } catch {
      // ignore
    }
  }

  setVolume(volume: number): void {
    if (!this.player) return;
    try {
      this.player.volume = Math.max(0, Math.min(1, volume));
    } catch {
      // ignore
    }
  }

  setMuted(muted: boolean): void {
    if (!this.player) return;
    try {
      this.player.muted = muted;
    } catch {
      // ignore
    }
  }

  setPlaybackRate(rate: number, shouldCorrectPitch: boolean): void {
    if (!this.player) return;
    this.applyRateOnPlayer(this.player, rate, shouldCorrectPitch);
  }

  play(): void {
    try {
      this.player?.play();
    } catch {
      // ignore
    }
  }

  pause(): void {
    try {
      this.player?.pause();
    } catch {
      // ignore
    }
  }

  async seekTo(ms: number): Promise<void> {
    if (!this.player) return;
    try {
      await this.player.seekTo(Math.max(0, ms / 1000));
      this.wasPlayingAtEnd = false;
    } catch {
      // ignore
    }
  }

  dispose(): void {
    try {
      this.subscription?.remove();
    } catch {
      // ignore
    }
    this.subscription = null;

    if (this.player) {
      try {
        if (this.lockScreenActive) {
          this.player.clearLockScreenControls();
        }
      } catch {
        // ignore
      }
      try {
        this.player.pause();
      } catch {
        // ignore
      }
      try {
        this.player.remove();
      } catch {
        // ignore
      }
    }

    this.player = null;
    this.lockScreenActive = false;
    this.wasPlayingAtEnd = false;
  }
}

export const audioEngine = new NativeAudioEngine();
