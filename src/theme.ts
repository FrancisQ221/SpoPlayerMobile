import type { ImageSourcePropType } from "react-native";
import type { AccentThemeId, DarkTonePreset } from "@/types/models";

export interface ThemeColors {
  bgCanvas: string;
  bgSurface: string;
  bgPrimary: string;
  bgElevated: string;
  bgPanel: string;
  bgOverlay: string;
  bgGlass: string;
  bgToolbox: string;
  bgToolboxActive: string;

  borderPrimary: string;
  borderSecondary: string;
  borderAccentSoft: string;

  textPrimary: string;
  textSecondary: string;
  textTertiary: string;

  accentPrimary: string;
  accentSecondary: string;
  accentTertiary: string;
  accentWarning: string;
  accentDanger: string;

  btnPrimaryBg: string;
  btnPrimaryText: string;
  gradientTop: string;
}

export interface AccentThemePreset {
  id: AccentThemeId;
  name: string;
  subtitle: string;
  accentPrimary: string;
  accentSecondary: string;
  accentTertiary: string;
  btnPrimaryText: string;
  gradientTop: string;
  tintSoft: string;
  borderSoft: string;
  wallpaper?: ImageSourcePropType;
  wallpaperBlur?: number;
}

export const ACCENT_THEMES: readonly AccentThemePreset[] = [
  {
    id: "spoplayer",
    name: "SpoPlayer",
    subtitle: "Verde esmeralda clásico",
    accentPrimary: "#00f59b",
    accentSecondary: "#39ffb4",
    accentTertiary: "#8effd4",
    btnPrimaryText: "#05120a",
    gradientTop: "#09271c",
    tintSoft: "rgba(0, 245, 155, 0.16)",
    borderSoft: "rgba(0, 245, 155, 0.25)",
  },
  {
    id: "nocturne-vinyl",
    name: "Nocturne Vinyl",
    subtitle: "Cobre cálido & ámbar",
    accentPrimary: "#F97316",
    accentSecondary: "#FB923C",
    accentTertiary: "#FED7AA",
    btnPrimaryText: "#120B07",
    gradientTop: "#2c1608",
    tintSoft: "rgba(249, 115, 22, 0.18)",
    borderSoft: "rgba(249, 115, 22, 0.28)",
    wallpaper: require("../assets/wallpapers/nocturne-vinyl.webp"),
  },
  {
    id: "cosmos",
    name: "Cosmos",
    subtitle: "Cristal espacial & cobalto",
    accentPrimary: "#3B82F6",
    accentSecondary: "#60A5FA",
    accentTertiary: "#DBEAFE",
    btnPrimaryText: "#FFFFFF",
    gradientTop: "#0d1f40",
    tintSoft: "rgba(59, 130, 246, 0.18)",
    borderSoft: "rgba(59, 130, 246, 0.28)",
    wallpaper: require("../assets/wallpapers/cosmos.webp"),
  },
  {
    id: "nebula",
    name: "Nébula",
    subtitle: "Obsidiana & violeta eléctrico",
    accentPrimary: "#8B5CF6",
    accentSecondary: "#C084FC",
    accentTertiary: "#F5D0FE",
    btnPrimaryText: "#FFFFFF",
    gradientTop: "#1f123d",
    tintSoft: "rgba(139, 92, 246, 0.18)",
    borderSoft: "rgba(139, 92, 246, 0.30)",
    wallpaper: require("../assets/wallpapers/nebula.webp"),
    wallpaperBlur: 1.5,
  },
  {
    id: "initial-d",
    name: "Initial D",
    subtitle: "Minimalista manga noir",
    accentPrimary: "#FFFFFF",
    accentSecondary: "#E4E4E7",
    accentTertiary: "#A1A1AA",
    btnPrimaryText: "#111113",
    gradientTop: "#232327",
    tintSoft: "rgba(255, 255, 255, 0.14)",
    borderSoft: "rgba(255, 255, 255, 0.24)",
    wallpaper: require("../assets/wallpapers/initial-d.webp"),
  },
  {
    id: "neo-tokyo",
    name: "Neo Tokyo",
    subtitle: "Ciruela oscuro & malva",
    accentPrimary: "#C89BB6",
    accentSecondary: "#E5C4D8",
    accentTertiary: "#F5E6EF",
    btnPrimaryText: "#120D11",
    gradientTop: "#2a1b25",
    tintSoft: "rgba(200, 155, 182, 0.18)",
    borderSoft: "rgba(200, 155, 182, 0.28)",
    wallpaper: require("../assets/wallpapers/neo-tokyo.webp"),
  },
];

export function getAccentTheme(accentId: AccentThemeId = "spoplayer"): AccentThemePreset {
  return ACCENT_THEMES.find((t) => t.id === accentId) ?? ACCENT_THEMES[0];
}

const DARK_TONES: Record<
  DarkTonePreset,
  {
    bgCanvas: string;
    bgSurface: string;
    bgPrimary: string;
    bgElevated: string;
    bgPanel: string;
    bgOverlay: string;
    bgGlass: string;
    borderPrimary: string;
    borderSecondary: string;
  }
> = {
  standard: {
    bgCanvas: "#0b0d0e",
    bgSurface: "#121417",
    bgPrimary: "#0e1012",
    bgElevated: "#171a1e",
    bgPanel: "#1c2025",
    bgOverlay: "rgba(12, 14, 17, 0.96)",
    bgGlass: "rgba(23, 26, 30, 0.94)",
    borderPrimary: "#22262b",
    borderSecondary: "#2d3239",
  },
  oled: {
    bgCanvas: "#000000",
    bgSurface: "#0a0a0c",
    bgPrimary: "#030304",
    bgElevated: "#111214",
    bgPanel: "#17181b",
    bgOverlay: "rgba(0, 0, 0, 0.97)",
    bgGlass: "rgba(12, 12, 15, 0.96)",
    borderPrimary: "#1b1d22",
    borderSecondary: "#262a31",
  },
  slate: {
    bgCanvas: "#0e141b",
    bgSurface: "#151d27",
    bgPrimary: "#111820",
    bgElevated: "#1c2633",
    bgPanel: "#222f3f",
    bgOverlay: "rgba(14, 20, 27, 0.96)",
    bgGlass: "rgba(24, 34, 46, 0.94)",
    borderPrimary: "#253344",
    borderSecondary: "#324459",
  },
};

export function resolveThemeColors(
  accentId: AccentThemeId = "spoplayer",
  darkTone: DarkTonePreset = "standard",
): ThemeColors {
  const accent = ACCENT_THEMES.find((t) => t.id === accentId) ?? ACCENT_THEMES[0];
  const base = DARK_TONES[darkTone] ?? DARK_TONES.standard;
  return {
    ...base,
    bgToolbox: "rgba(255, 255, 255, 0.06)",
    bgToolboxActive: accent.tintSoft,
    borderAccentSoft: accent.borderSoft,
    textPrimary: "#f4f7f5",
    textSecondary: "rgba(244, 247, 245, 0.72)",
    textTertiary: "rgba(244, 247, 245, 0.45)",
    accentPrimary: accent.accentPrimary,
    accentSecondary: accent.accentSecondary,
    accentTertiary: accent.accentTertiary,
    accentWarning: "#ffb84d",
    accentDanger: "#ff5c5c",
    btnPrimaryBg: accent.accentPrimary,
    btnPrimaryText: accent.btnPrimaryText,
    gradientTop: accent.gradientTop,
  };
}

// Default static palette (used for initial frame & static StyleSheet fallback)
export const colors: ThemeColors = resolveThemeColors("spoplayer", "standard");

export const radii = {
  xs: 4,
  sm: 6,
  md: 8,
  lg: 10,
  xl: 12,
  xxl: 16,
  pill: 999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const layout = {
  tabBarBaseHeight: 60,
  miniPlayerHeight: 64,
  miniPlayerGap: 8,
  headerIconSize: 40,
  minTouchTarget: 44,
} as const;

export function getListBottomPadding(hasMiniPlayer: boolean): number {
  return hasMiniPlayer
    ? layout.miniPlayerHeight + layout.miniPlayerGap + 24
    : 24;
}
