import React from "react";
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { layout, radii } from "@/theme";
import { useLibraryStore } from "@/store/libraryStore";
import { usePlayerStore } from "@/store/playerStore";
import { useThemeColors, useSettingsStore } from "@/store/settingsStore";
import { useArtworkPalette } from "@/services/palette";
import { getOptimalArtworkUrl, isDataSaverActive } from "@/services/network";
import { formatArtists } from "@/types/models";

interface MiniPlayerProps {
  bottomOffset: number;
}

export function MiniPlayer({ bottomOffset }: MiniPlayerProps) {
  const c = useThemeColors();
  const dynamicPlayerTint = useSettingsStore((s) => s.dynamicPlayerTint);
  const compactArtwork = useSettingsStore((s) => s.compactArtwork);
  const dataSaverMode = useSettingsStore((s) => s.dataSaverMode);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const palette = useArtworkPalette(currentTrack?.cover?.url, dynamicPlayerTint);
  const thumbUri = compactArtwork
    ? getOptimalArtworkUrl(currentTrack?.cover?.url, 144, isDataSaverActive(dataSaverMode))
    : currentTrack?.cover?.url;
  const accent = palette?.accent ?? c.accentPrimary;
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isLoading = usePlayerStore((s) => s.isLoading);
  const isBuffering = usePlayerStore((s) => s.isBuffering);
  const positionMs = usePlayerStore((s) => s.positionMs);
  const durationMs = usePlayerStore((s) => s.durationMs);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const next = usePlayerStore((s) => s.next);
  const openPlayerModal = usePlayerStore((s) => s.openPlayerModal);
  const isLiked = useLibraryStore((s) =>
    currentTrack ? s.likedIds.has(currentTrack.id) : false,
  );
  const toggleLike = useLibraryStore((s) => s.toggleLike);

  if (!currentTrack) return null;

  const progress =
    durationMs > 0 ? Math.min(1, Math.max(0, positionMs / durationMs)) : 0;

  return (
    <Pressable
      onPress={openPlayerModal}
      style={({ pressed }) => [
        styles.wrapper,
        {
          bottom: bottomOffset + layout.miniPlayerGap,
          backgroundColor: palette ? `${palette.darkBg}F2` : c.bgGlass,
          borderColor: palette ? `${palette.accent}66` : c.borderSecondary,
          shadowColor: palette ? palette.accent : "#000",
          opacity: pressed ? 0.94 : 1,
        },
      ]}
    >
      <View style={styles.content}>
        {thumbUri ? (
          <Image
            source={{ uri: thumbUri }}
            style={[
              styles.cover,
              {
                backgroundColor: c.bgPanel,
                borderColor: palette ? `${palette.accent}44` : "rgba(255,255,255,0.08)",
              },
            ]}
          />
        ) : (
          <View
            style={[
              styles.cover,
              styles.coverFallback,
              {
                backgroundColor: c.bgPanel,
                borderColor: "rgba(255,255,255,0.08)",
              },
            ]}
          >
            <Ionicons name="musical-note" size={18} color={accent} />
          </View>
        )}

        <View style={styles.meta}>
          <Text style={[styles.title, { color: c.textPrimary }]} numberOfLines={1}>
            {currentTrack.title}
          </Text>
          <Text style={[styles.artist, { color: c.textSecondary }]} numberOfLines={1}>
            {formatArtists(currentTrack.artists)}
          </Text>
        </View>

        <View style={styles.controls}>
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              void toggleLike(currentTrack).catch((err) =>
                Alert.alert("Inicia sesión", err instanceof Error ? err.message : "Error"),
              );
            }}
            hitSlop={8}
            style={styles.iconBtn}
            accessibilityRole="button"
            accessibilityLabel={isLiked ? "Quitar de favoritos" : "Agregar a favoritos"}
          >
            <Ionicons
              name={isLiked ? "heart" : "heart-outline"}
              size={19}
              color={isLiked ? accent : c.textSecondary}
            />
          </Pressable>

          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              togglePlay();
            }}
            hitSlop={8}
            style={[styles.playBtn, { backgroundColor: accent }]}
            accessibilityRole="button"
            accessibilityLabel={isPlaying ? "Pausar" : "Reproducir"}
          >
            {isLoading || isBuffering ? (
              <ActivityIndicator size="small" color={c.btnPrimaryText} />
            ) : (
              <Ionicons
                name={isPlaying ? "pause" : "play"}
                size={18}
                color={c.btnPrimaryText}
                style={!isPlaying ? { marginLeft: 2 } : undefined}
              />
            )}
          </Pressable>

          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              void next(false);
            }}
            hitSlop={8}
            style={styles.iconBtn}
            accessibilityRole="button"
            accessibilityLabel="Siguiente canción"
          >
            <Ionicons name="play-skip-forward" size={19} color={c.textPrimary} />
          </Pressable>
        </View>
      </View>

      <View style={styles.progressTrack}>
        <View
          style={[
            styles.progressFill,
            { width: `${progress * 100}%`, backgroundColor: accent },
          ]}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: "absolute",
    left: 10,
    right: 10,
    borderRadius: 18,
    borderWidth: 1,
    overflow: "hidden",
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 8,
    minHeight: layout.miniPlayerHeight - 3,
    gap: 10,
  },
  cover: {
    width: 45,
    height: 45,
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  coverFallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  meta: {
    flex: 1,
    gap: 1,
  },
  title: {
    fontSize: 14,
    fontWeight: "700",
    letterSpacing: -0.1,
  },
  artist: {
    fontSize: 12,
  },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  playBtn: {
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  progressTrack: {
    height: 2.5,
    backgroundColor: "rgba(255,255,255,0.10)",
  },
  progressFill: {
    height: "100%",
  },
});
