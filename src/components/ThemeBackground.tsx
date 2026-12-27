import React, { type ReactNode } from "react";
import { Image, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { getAccentTheme } from "@/theme";
import { useSettingsStore, useThemeColors } from "@/store/settingsStore";

interface ThemeBackgroundProps {
  children: ReactNode;
  variant?: "gradient" | "subtle" | "player";
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return `rgba(11, 13, 14, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function ThemeBackground({
  children,
  variant = "gradient",
}: ThemeBackgroundProps) {
  const c = useThemeColors();
  const accentTheme = useSettingsStore((s) => s.accentTheme);
  const showWallpaper = useSettingsStore((s) => s.showWallpaper);
  const wallpaperOpacity = useSettingsStore((s) => s.wallpaperOpacity);
  const lowPower = useSettingsStore((s) => s.lowPowerVisuals);

  const preset = getAccentTheme(accentTheme);
  const hasWallpaper = Boolean(showWallpaper && preset.wallpaper);

  const effectiveOpacity = hasWallpaper
    ? variant === "subtle"
      ? wallpaperOpacity * 0.55
      : variant === "player"
        ? Math.min(0.85, wallpaperOpacity * 1.15)
        : wallpaperOpacity
    : 0;

  return (
    <View style={[styles.container, { backgroundColor: c.bgCanvas }]}>
      {hasWallpaper && preset.wallpaper ? (
        <Image
          source={preset.wallpaper}
          resizeMode="cover"
          blurRadius={lowPower ? 0 : (preset.wallpaperBlur ?? 0)}
          style={[styles.wallpaper, { opacity: effectiveOpacity }]}
        />
      ) : null}

      {hasWallpaper ? (
        <LinearGradient
          pointerEvents="none"
          colors={
            variant === "player"
              ? [
                  hexToRgba(c.bgCanvas, 0.55),
                  hexToRgba(c.bgCanvas, 0.62),
                  hexToRgba(c.bgCanvas, 0.90),
                ]
              : variant === "subtle"
                ? [
                    hexToRgba(c.bgCanvas, 0.72),
                    hexToRgba(c.bgCanvas, 0.84),
                    hexToRgba(c.bgCanvas, 0.95),
                  ]
                : [
                    hexToRgba(c.bgCanvas, 0.52),
                    hexToRgba(c.bgCanvas, 0.72),
                    hexToRgba(c.bgCanvas, 0.94),
                  ]
          }
          locations={[0, 0.45, 1]}
          style={StyleSheet.absoluteFill}
        />
      ) : variant === "subtle" ? null : (
        <LinearGradient
          pointerEvents="none"
          colors={
            variant === "player"
              ? [c.gradientTop, c.bgPrimary, c.bgCanvas]
              : [c.gradientTop, c.bgCanvas, c.bgCanvas]
          }
          locations={variant === "player" ? [0, 0.45, 1] : [0, 0.3, 1]}
          style={StyleSheet.absoluteFill}
        />
      )}

      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  wallpaper: {
    ...StyleSheet.absoluteFill,
    width: "100%",
    height: "100%",
  },
});
