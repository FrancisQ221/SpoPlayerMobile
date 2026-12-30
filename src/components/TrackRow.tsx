import React from "react";
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { radii, spacing } from "@/theme";
import { useSettingsStore, useThemeColors } from "@/store/settingsStore";
import { useOfflineStore } from "@/store/offlineStore";
import { isLocalTrackId } from "@/store/localAudioStore";
import { getOptimalArtworkUrl, isDataSaverActive } from "@/services/network";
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

function TrackRowComponent({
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
  const compactArtwork = useSettingsStore((s) => s.compactArtwork);
  const dataSaverMode = useSettingsStore((s) => s.dataSaverMode);
  const isOffline = useOfflineStore((s) => Boolean(s.entries[track.id]));
  const isDownloading = useOfflineStore((s) => Boolean(s.downloadingIds[track.id]));
  const isLocal = isLocalTrackId(track.id);
  const coverSize = compact ? 42 : 48;
  const thumbUri = compactArtwork
    ? getOptimalArtworkUrl(track.cover?.url, 128, isDataSaverActive(dataSaverMode))
    : track.cover?.url;

  const handleDownloadPress = () => {
    const store = useOfflineStore.getState();
    if (isDownloading) return;
    if (isOffline) {
      Alert.alert(
        "Quitar descarga",
        `¿Eliminar «${track.title}» del caché offline?`,
        [
          { text: "Cancelar", style: "cancel" },
          { text: "Quitar", style: "destructive", onPress: () => store.removeTrack(track.id) },
        ],
      );
      return;
    }
    void store.downloadTrack(track).then((ok) => {
      if (!ok) {
        const reason = useOfflineStore.getState().lastError;
        Alert.alert(
          "Sin descargar",
          reason
            ? `${reason}\n\n¿Deseas intentar con datos móviles?`
            : "¿Deseas intentar descargar usando datos móviles?",
          [
            { text: "Cancelar", style: "cancel" },
            {
              text: "Usar datos",
              onPress: () => {
                void useOfflineStore
                  .getState()
                  .downloadTrack(track, { allowCellular: true })
                  .then((retryOk) => {
                    if (!retryOk) {
                      Alert.alert(
                        "Error de descarga",
                        useOfflineStore.getState().lastError ||
                          "No se pudo guardar en caché offline.",
                      );
                    }
                  });
              },
            },
          ],
        );
      }
    });
  };

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.container,
        {
          minHeight: compact ? 52 : 62,
          paddingVertical: compact ? 6 : 8,
          borderLeftWidth: isActive ? 3 : 0,
          borderLeftColor: isActive ? c.accentPrimary : "transparent",
          paddingLeft: isActive ? spacing.lg - 3 : spacing.lg,
        },
        isActive && { backgroundColor: c.bgToolboxActive },
        pressed && { backgroundColor: c.bgToolbox, opacity: 0.92 },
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
        {thumbUri ? (
          <Image
            source={{ uri: thumbUri }}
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
        <View style={styles.subtitleRow}>
          {isOffline ? (
            <Ionicons name="cloud-done" size={12} color={c.accentPrimary} />
          ) : null}
          <Text style={[styles.subtitle, { color: c.textSecondary }]} numberOfLines={1}>
            {formatArtists(track.artists)}
            {track.durationMs > 0 ? ` · ${formatDuration(track.durationMs)}` : ""}
          </Text>
        </View>
      </View>

      <View style={styles.actions}>
        {!isLocal ? (
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              handleDownloadPress();
            }}
            hitSlop={6}
            style={styles.iconBtn}
            accessibilityRole="button"
            accessibilityLabel={isOffline ? "Descargada offline" : "Descargar offline"}
          >
            {isDownloading ? (
              <ActivityIndicator size="small" color={c.accentPrimary} />
            ) : (
              <Ionicons
                name={isOffline ? "cloud-done" : "cloud-download-outline"}
                size={18}
                color={isOffline ? c.accentPrimary : c.textTertiary}
              />
            )}
          </Pressable>
        ) : null}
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

export const TrackRow = React.memo(TrackRowComponent);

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
  subtitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  subtitle: {
    fontSize: 12.5,
    flexShrink: 1,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 0,
  },
  iconBtn: {
    width: 32,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
});
