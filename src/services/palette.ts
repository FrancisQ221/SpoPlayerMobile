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
  const [state, setState] = useState<{ url?: string; palette: ArtworkPalette | null }>(() => ({
    url: coverUrl,
    palette: coverUrl ? paletteCache.get(coverUrl) ?? null : null,
  }));

  useEffect(() => {
    if (!enabled || !coverUrl) return;
    if (paletteCache.has(coverUrl)) return;
    let active = true;
    void getArtworkPalette(coverUrl).then((res) => {
      if (active) setState({ url: coverUrl, palette: res });
    });
    return () => {
      active = false;
    };
  }, [coverUrl, enabled]);

  if (!enabled || !coverUrl) return null;
  const cached = paletteCache.get(coverUrl);
  if (cached) return cached;
  return state.url === coverUrl ? state.palette : null;
}
