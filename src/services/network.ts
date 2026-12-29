import { useEffect, useState } from "react";
import { NativeModules, Platform } from "react-native";
import { useSettingsStore } from "@/store/settingsStore";
import type { AudioCodec, AudioQuality, DataSaverMode } from "@/types/models";

export type NetworkKind = "wifi" | "cellular" | "offline" | "unknown";

export interface NetworkSnapshot {
  type: NetworkKind;
  isMetered: boolean;
  systemDataSaver: boolean;
}

interface NativeNetworkModule {
  getNetworkInfo?: () => Promise<string>;
}

const nativeModule: NativeNetworkModule | undefined =
  Platform.OS === "android"
    ? (NativeModules.SpoPlayerWidgets as NativeNetworkModule | undefined)
    : undefined;

const UNKNOWN_SNAPSHOT: NetworkSnapshot = {
  type: "unknown",
  isMetered: false,
  systemDataSaver: false,
};

let cachedSnapshot: NetworkSnapshot = UNKNOWN_SNAPSHOT;
let cachedAtMs = 0;
const SNAPSHOT_TTL_MS = 15_000;

export async function getNetworkSnapshot(force = false): Promise<NetworkSnapshot> {
  if (!force && Date.now() - cachedAtMs < SNAPSHOT_TTL_MS) {
    return cachedSnapshot;
  }
  if (!nativeModule?.getNetworkInfo) {
    return cachedSnapshot;
  }
  try {
    const raw = await nativeModule.getNetworkInfo();
    const parsed = JSON.parse(raw) as Partial<NetworkSnapshot>;
    const type: NetworkKind =
      parsed.type === "wifi" ||
      parsed.type === "cellular" ||
      parsed.type === "offline"
        ? parsed.type
        : "unknown";
    cachedSnapshot = {
      type,
      isMetered: Boolean(parsed.isMetered),
      systemDataSaver: Boolean(parsed.systemDataSaver),
    };
    cachedAtMs = Date.now();
    return cachedSnapshot;
  } catch {
    return cachedSnapshot;
  }
}

export function getCachedNetworkSnapshot(): NetworkSnapshot {
  return cachedSnapshot;
}

export function useNetworkSnapshot(): NetworkSnapshot {
  const [snap, setSnap] = useState<NetworkSnapshot>(cachedSnapshot);

  useEffect(() => {
    let active = true;
    void getNetworkSnapshot(true).then((res) => {
      if (active) setSnap(res);
    });
    return () => {
      active = false;
    };
  }, []);

  return snap;
}

export function isDataSaverActive(
  mode: DataSaverMode,
  snap: NetworkSnapshot = cachedSnapshot,
): boolean {
  if (mode === "always") return true;
  if (mode === "off") return false;
  return snap.type === "cellular" || snap.isMetered || snap.systemDataSaver;
}

export async function resolveEffectiveStreamPrefs(): Promise<{
  quality: AudioQuality;
  preferredCodec: AudioCodec;
  dataSaverActive: boolean;
  network: NetworkSnapshot;
}> {
  const settings = useSettingsStore.getState();
  const network = await getNetworkSnapshot();
  const dataSaverActive = isDataSaverActive(settings.dataSaverMode, network);

  if (dataSaverActive) {
    return {
      quality: "low",
      // HE-AAC (itag 139, ~48 kbps) uses ~same bytes as Opus but is hardware-decoded on Android
      // for instant startup and zero choppy playback/stutters.
      preferredCodec: "aac",
      dataSaverActive: true,
      network,
    };
  }

  return {
    quality: settings.audioQuality,
    preferredCodec: settings.preferredCodec,
    dataSaverActive: false,
    network,
  };
}

const GOOGLE_ART_HOST = /(?:[a-zA-Z0-9_-]+\.googleusercontent\.com|yt3\.ggpht\.com)/i;

/**
 * Rewrites cover artwork URLs to match actual display size on mobile,
 * cutting image downloads by ~70–85% on lists and cards.
 */
export function getOptimalArtworkUrl(
  url: string | undefined,
  targetPx: number,
  saveData = false,
): string | undefined {
  if (!url) return undefined;
  const effectivePx = saveData ? Math.min(targetPx, Math.max(96, Math.round(targetPx * 0.65))) : targetPx;
  const quality = saveData ? 70 : 82;

  if (GOOGLE_ART_HOST.test(url)) {
    const suffix = `=w${effectivePx}-h${effectivePx}-l${quality}-rj`;
    if (/=w\d+-h\d+/.test(url)) {
      return url.replace(/=w\d+-h\d+(?:-[a-zA-Z0-9_-]+)*/, suffix);
    }
    if (/=s\d+/.test(url)) {
      return url.replace(/=s\d+(?:-[a-zA-Z0-9_-]+)*/, suffix);
    }
    return `${url}${suffix}`;
  }

  if (url.includes("i.ytimg.com/vi/")) {
    const thumb = effectivePx <= 160 ? "default.jpg" : effectivePx <= 320 ? "mqdefault.jpg" : "hqdefault.jpg";
    return url.replace(/\/(maxresdefault|sddefault|hqdefault|mqdefault)\.jpg/, `/${thumb}`);
  }

  return url;
}
