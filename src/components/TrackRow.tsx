import React from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { radii, spacing } from "@/theme";
import { useSettingsStore, useThemeColors } from "@/store/settingsStore";
import { formatArtists, formatDuration, type Track } from "@/types/models";

interface TrackRowProps {
  track: Track;
  isActive?: boolean;
  isLiked?: boolean;
  onPress: () => void;
  onToggleLike?: () => void;
  onMorePress?: () => void;
  indexLabel?: string;
}

export function TrackRow({
  track,
  isActive,
  isLiked,
  onPress,
  onToggleLike,
  onMorePress,
  indexLabel,
}: TrackRowProps) {
  const c = useThemeColors();
  const compact = useSettingsStore((s) => s.uiDensity === "compact");
  const coverSize = compact ? 42 : 48;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.container,
        {
          minHeight: compact ? 52 : 62,
          paddingVertical: compact ? 6 : 8,
        },
        isActive && { backgroundColor: c.bgToolboxActive },
        pressed && { backgroundColor: c.bgToolbox },
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${track.title}, ${formatArtists(track.artists)}`}
    >
      {indexLabel ? (
        <View style={styles.indexWrap}>
          <Text
            style={[
              styles.indexText,
              { color: isActive ? c.accentPrimary : c.textTertiary },
            ]}
          >
            {indexLabel}
          </Text>
        </View>
      ) : null}

      <View
        style={[
          styles.coverWrap,
          { width: coverSize, height: coverSize, borderRadius: radii.md },
        ]}
      >
        {track.cover?.url ? (
          <Image
            source={{ uri: track.cover.url }}
            style={{
              width: coverSize,
              height: coverSize,
              borderRadius: radii.md,
              backgroundColor: c.bgElevated,
            }}
          />
        ) : (
          <View
            style={[
              styles.coverFallback,
              {
                width: coverSize,
                height: coverSize,
                borderRadius: radii.md,
                backgroundColor: c.bgElevated,
              },
            ]}
          >
            <Ionicons name="musical-notes" size={18} color={c.textTertiary} />
          </View>
        )}
        {isActive ? (
          <View style={styles.activeOverlay}>
            <Ionicons name="volume-high" size={16} color={c.accentPrimary} />
          </View>
        ) : null}
      </View>

      <View style={styles.info}>
        <View style={styles.titleRow}>
          <Text
            style={[
              styles.title,
              {
                color: isActive ? c.accentPrimary : c.textPrimary,
                fontSize: compact ? 14 : 15,
              },
            ]}
            numberOfLines={1}
          >
            {track.title}
          </Text>
          {track.explicit ? (
            <View
              style={[
                styles.explicitBadge,
                { backgroundColor: c.bgToolbox, borderColor: c.borderSecondary },
              ]}
            >
              <Text style={[styles.explicitText, { color: c.textSecondary }]}>E</Text>
            </View>
          ) : null}
        </View>
        <Text style={[styles.subtitle, { color: c.textSecondary }]} numberOfLines={1}>
          {formatArtists(track.artists)}
          {track.durationMs > 0 ? ` · ${formatDuration(track.durationMs)}` : ""}
        </Text>
      </View>

      <View style={styles.actions}>
        {onToggleLike ? (
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              onToggleLike();
            }}
            hitSlop={8}
            style={styles.iconBtn}
            accessibilityRole="button"
            accessibilityLabel={isLiked ? "Quitar de favoritos" : "Agregar a favoritos"}
          >
            <Ionicons
              name={isLiked ? "heart" : "heart-outline"}
              size={20}
              color={isLiked ? c.accentPrimary : c.textTertiary}
            />
          </Pressable>
        ) : null}
        {onMorePress ? (
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              onMorePress();
            }}
            hitSlop={8}
            style={styles.iconBtn}
            accessibilityRole="button"
            accessibilityLabel="Más opciones"
          >
            <Ionicons name="ellipsis-vertical" size={18} color={c.textTertiary} />
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    gap: 12,
  },
  indexWrap: {
    width: 22,
    alignItems: "center",
  },
  indexText: {
    fontSize: 13,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  coverWrap: {
    position: "relative",
    overflow: "hidden",
  },
  coverFallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  activeOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0, 0, 0, 0.52)",
    alignItems: "center",
    justifyContent: "center",
  },
  info: {
    flex: 1,
    gap: 2,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  title: {
    fontWeight: "600",
    flexShrink: 1,
  },
  explicitBadge: {
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderWidth: 1,
  },
  explicitText: {
    fontSize: 9,
    fontWeight: "800",
  },
  subtitle: {
    fontSize: 12.5,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
});
