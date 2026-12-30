import { AppState, DeviceEventEmitter, NativeModules, Platform } from "react-native";
import { usePlayerStore } from "@/store/playerStore";
import { useLibraryStore } from "@/store/libraryStore";
import { useSettingsStore } from "@/store/settingsStore";
import { getAccentTheme } from "@/theme";
import { formatArtists, type WidgetStylePreset } from "@/types/models";

interface NativeWidgetsModule {
  updateWidgetState?: (payloadJson: string) => void;
  setWidgetStyle?: (style: string) => void;
  refreshWidgets?: () => void;
}

const nativeWidgets: NativeWidgetsModule | undefined =
  Platform.OS === "android"
    ? (NativeModules.SpoPlayerWidgets as NativeWidgetsModule | undefined)
    : undefined;

let lastPayloadKey = "";
let lastPushAtMs = 0;
let lastPosBucket = -1;
let pushTimer: ReturnType<typeof setTimeout> | null = null;
const POSITION_PUSH_INTERVAL_MS = 10_000;

function computeLyricSnippet(): { prev: string; cur: string; next: string } {
  const { lyrics, positionMs, lyricsOffsetMs, currentTrack } = usePlayerStore.getState();
  if (!currentTrack) {
    return { prev: "", cur: "Toca para abrir tus letras sincronizadas", next: "" };
  }
  if (!lyrics) {
    return { prev: "", cur: "Sin letra cargada aún", next: "" };
  }
  if (lyrics.synced && lyrics.lines.length > 0) {
    const effective = positionMs + 150 - lyricsOffsetMs;
    let idx = 0;
    for (let i = 0; i < lyrics.lines.length; i++) {
      if (lyrics.lines[i].timeMs <= effective) idx = i;
      else break;
    }
    return {
      prev: idx > 0 ? lyrics.lines[idx - 1].text : "",
      cur: lyrics.lines[idx]?.text || "",
      next: idx + 1 < lyrics.lines.length ? lyrics.lines[idx + 1].text : "",
    };
  }
  if (lyrics.plain) {
    const rows = lyrics.plain
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    return {
      prev: "",
      cur: rows[0] || currentTrack.title,
      next: rows[1] || "",
    };
  }
  return { prev: "", cur: currentTrack.title, next: formatArtists(currentTrack.artists) };
}

export function pushWidgetState(force = false): void {
  if (!nativeWidgets?.updateWidgetState) return;

  const player = usePlayerStore.getState();
  const library = useLibraryStore.getState();
  const settings = useSettingsStore.getState();

  const track = player.currentTrack;
  const snippet = computeLyricSnippet();
  const theme = getAccentTheme(settings.accentTheme);
  const posBucket = Math.floor((player.positionMs || 0) / POSITION_PUSH_INTERVAL_MS);

  const structuralKey = [
    track?.id ?? "",
    track?.cover?.url ?? "",
    player.isPlaying ? "1" : "0",
    track && library.likedIds.has(track.id) ? "1" : "0",
    player.shuffle ? "1" : "0",
    settings.widgetStyle,
    snippet.cur,
  ].join("|");

  const now = Date.now();
  if (!force && structuralKey === lastPayloadKey) {
    if (!player.isPlaying) return;
    if (posBucket === lastPosBucket || now - lastPushAtMs < POSITION_PUSH_INTERVAL_MS) {
      return;
    }
  }

  lastPayloadKey = structuralKey;
  lastPushAtMs = now;
  lastPosBucket = posBucket;

  const payload = {
    title: track?.title || "SpoPlayer",
    artist: track ? formatArtists(track.artists) : "Toca para abrir",
    coverUrl: track?.cover?.url || "",
    isPlaying: player.isPlaying,
    isLiked: track ? library.likedIds.has(track.id) : false,
    shuffle: player.shuffle,
    positionMs: Math.round(player.positionMs || 0),
    durationMs: Math.round(player.durationMs || 0),
    lyricPrev: snippet.prev,
    lyricCur: snippet.cur,
    lyricNext: snippet.next,
    fallbackAccent: theme.accentPrimary,
    style: settings.widgetStyle,
  };

  try {
    nativeWidgets.updateWidgetState(JSON.stringify(payload));
  } catch {
    // Ignore native widget errors in unsupported environments
  }
}

export function applyWidgetStyle(style: WidgetStylePreset): void {
  useSettingsStore.getState().patch({ widgetStyle: style });
  try {
    nativeWidgets?.setWidgetStyle?.(style);
  } catch {
    // Ignore
  }
  pushWidgetState(true);
}

function handleWidgetAction(action: string): void {
  const player = usePlayerStore.getState();
  const library = useLibraryStore.getState();

  switch (action) {
    case "play_pause":
      player.togglePlay();
      break;
    case "play":
      if (!player.isPlaying) player.togglePlay();
      break;
    case "pause":
      if (player.isPlaying) player.togglePlay();
      break;
    case "next":
      void player.next(false);
      break;
    case "prev":
      void player.previous();
      break;
    case "toggle_like":
      if (player.currentTrack) {
        void library.toggleLike(player.currentTrack).catch(() => {});
      }
      break;
    case "toggle_shuffle":
      player.toggleShuffle();
      break;
    default:
      break;
  }
}

function scheduleWidgetPush(force = false): void {
  if (force) {
    if (pushTimer) {
      clearTimeout(pushTimer);
      pushTimer = null;
    }
    pushWidgetState(true);
    return;
  }
  if (pushTimer) return;
  pushTimer = setTimeout(() => {
    pushTimer = null;
    pushWidgetState(false);
  }, 150);
}

export function initWidgetBridge(): () => void {
  if (Platform.OS !== "android" || !nativeWidgets) {
    return () => {};
  }

  pushWidgetState(true);

  const unsubPlayer = usePlayerStore.subscribe(() => {
    scheduleWidgetPush(false);
  });
  const unsubLibrary = useLibraryStore.subscribe(() => {
    scheduleWidgetPush(false);
  });
  const unsubSettings = useSettingsStore.subscribe(() => {
    scheduleWidgetPush(false);
  });
  const appStateSub = AppState.addEventListener("change", (nextState) => {
    if (nextState === "background" || nextState === "inactive") {
      scheduleWidgetPush(true);
    }
  });
  const actionSub = DeviceEventEmitter.addListener(
    "spoplayer_widget_action",
    (action: string) => handleWidgetAction(action),
  );

  return () => {
    if (pushTimer) {
      clearTimeout(pushTimer);
      pushTimer = null;
    }
    unsubPlayer();
    unsubLibrary();
    unsubSettings();
    appStateSub.remove();
    actionSub.remove();
  };
}
