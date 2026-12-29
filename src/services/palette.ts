import { useEffect, useState } from "react";
import { NativeModules, Platform } from "react-native";

export interface ArtworkPalette {
  accent: string;
  darkBg: string;
}

interface NativeWidgetsColorModule {
  extractArtworkColor?: (url: string) => Promise<string | null>;
}

const nativeModule: NativeWidgetsColorModule | undefined =
  Platform.OS === "android"
    ? (NativeModules.SpoPlayerWidgets as NativeWidgetsColorModule | undefined)
    : undefined;

const paletteCache = new Map<string, ArtworkPalette>();

export async function getArtworkPalette(url: string | undefined): Promise<ArtworkPalette | null> {
  if (!url) return null;
  const cached = paletteCache.get(url);
  if (cached) return cached;
  if (!nativeModule?.extractArtworkColor) return null;
  try {
    const raw = await nativeModule.extractArtworkColor(url);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ArtworkPalette>;
    if (typeof parsed.accent === "string" && typeof parsed.darkBg === "string") {
      const palette: ArtworkPalette = { accent: parsed.accent, darkBg: parsed.darkBg };
      if (paletteCache.size > 80) {
        const first = paletteCache.keys().next().value;
        if (first) paletteCache.delete(first);
      }
      paletteCache.set(url, palette);
      return palette;
    }
    return null;
  } catch {
    return null;
  }
}

export function useArtworkPalette(
  coverUrl: string | undefined,
  enabled: boolean,
): ArtworkPalette | null {
  const [palette, setPalette] = useState<ArtworkPalette | null>(() =>
    coverUrl ? paletteCache.get(coverUrl) ?? null : null,
  );

  useEffect(() => {
    if (!enabled || !coverUrl) {
      setPalette(null);
      return;
    }
    const cached = paletteCache.get(coverUrl);
    if (cached) {
      setPalette(cached);
      return;
    }
    let active = true;
    void getArtworkPalette(coverUrl).then((res) => {
      if (active) setPalette(res);
    });
    return () => {
      active = false;
    };
  }, [coverUrl, enabled]);

  return enabled ? palette : null;
}
