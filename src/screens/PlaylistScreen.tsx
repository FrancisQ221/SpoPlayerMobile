import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { getListBottomPadding, radii, spacing } from "@/theme";
import { getAlbumDetails, getCatalogPlaylistDetails } from "@/services/innertube";
import { supabaseBackend } from "@/services/supabaseBackend";
import { useLibraryStore } from "@/store/libraryStore";
import { usePlayerStore } from "@/store/playerStore";
import { useThemeColors } from "@/store/settingsStore";
import { TrackRow } from "@/components/TrackRow";
import { EmptyState } from "@/components/EmptyState";
import { ThemeBackground } from "@/components/ThemeBackground";
import type { SharedStackNavigationProp, SharedStackParamList } from "@/navigation/types";
import type { Track } from "@/types/models";

export function PlaylistScreen() {
  const c = useThemeColors();
  const { width } = useWindowDimensions();
  const navigation = useNavigation<SharedStackNavigationProp>();
  const route = useRoute<RouteProp<SharedStackParamList, "Playlist">>();
  const params = route.params;

  const likes = useLibraryStore((s) => s.likes);
  const likedIds = useLibraryStore((s) => s.likedIds);
  const toggleLike = useLibraryStore((s) => s.toggleLike);
  const removeTrackFromPlaylist = useLibraryStore((s) => s.removeTrackFromPlaylist);

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const openPlaylistModal = usePlayerStore((s) => s.openPlaylistModal);

  const coverSize = Math.min(Math.round(width * 0.46), 184);
  const bottomPadding = getListBottomPadding(Boolean(currentTrack));

  const loadKey = `${params.kind}:${params.id ?? ""}`;
  const [loaded, setLoaded] = useState<{
    key: string | null;
    title: string;
    subtitle: string;
    coverUrl: string | null;
    tracks: Track[];
    itemIdsByIndex: string[];
    error: string | null;
  }>({
    key: null,
    title: params.title || "Playlist",
    subtitle: "",
    coverUrl: null,
    tracks: [],
    itemIdsByIndex: [],
    error: null,
  });

  useEffect(() => {
    if (params.kind === "likes" || !params.id) {
      return;
    }

    let active = true;
    const targetId = params.id;

    const load = async () => {
      try {
        if (params.kind === "user") {
          const res = await supabaseBackend.getPlaylistDetails(targetId);
          if (!active) return;
          setLoaded({
            key: loadKey,
            title: res.playlist.title,
            subtitle: res.playlist.description || `${res.items.length} canciones`,
            coverUrl: res.playlist.coverUrl || res.items[0]?.track.cover?.url || null,
            tracks: res.items.map((i) => i.track),
            itemIdsByIndex: res.items.map((i) => i.id),
            error: null,
          });
        } else if (params.kind === "album") {
          const album = await getAlbumDetails(targetId);
          if (!active) return;
          setLoaded({
            key: loadKey,
            title: album.title,
            subtitle: `${album.artists.map((a) => a.name).join(", ")}${album.year ? ` · ${album.year}` : ""}`,
            coverUrl: album.cover?.url || null,
            tracks: album.tracks,
            itemIdsByIndex: [],
            error: null,
          });
        } else {
          const pl = await getCatalogPlaylistDetails(targetId);
          if (!active) return;
          setLoaded({
            key: loadKey,
            title: pl.title,
            subtitle: pl.description || `${pl.tracks.length} canciones`,
            coverUrl: pl.cover?.url || null,
            tracks: pl.tracks,
            itemIdsByIndex: [],
            error: null,
          });
        }
      } catch (err) {
        if (!active) return;
        setLoaded({
          key: loadKey,
          title: params.title || "Playlist",
          subtitle: "",
          coverUrl: null,
          tracks: [],
          itemIdsByIndex: [],
          error: err instanceof Error ? err.message : "No se pudo cargar.",
        });
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [loadKey, params.kind, params.id, params.title]);

  const isLikes = params.kind === "likes";
  const hasInvalidId = !isLikes && !params.id;
  const title = isLikes
    ? "Tus Me Gusta"
    : loaded.key === loadKey
      ? loaded.title
      : params.title || "Playlist";
  const subtitle = isLikes
    ? `${likes.length} canciones guardadas`
    : loaded.key === loadKey
      ? loaded.subtitle
      : "";
  const coverUrl = isLikes ? null : loaded.key === loadKey ? loaded.coverUrl : null;
  const tracks = isLikes ? likes : loaded.key === loadKey ? loaded.tracks : [];
  const itemIdsByIndex =
    !isLikes && loaded.key === loadKey ? loaded.itemIdsByIndex : [];
  const loading = !isLikes && !hasInvalidId && loaded.key !== loadKey;
  const error = hasInvalidId
    ? "ID inválido."
    : !isLikes && loaded.key === loadKey
      ? loaded.error
      : null;

  const handlePlayAll = (shuffle = false) => {
    if (tracks.length === 0) return;
    if (shuffle) {
      const idx = Math.floor(Math.random() * tracks.length);
      void playTrack(tracks[idx], tracks, idx);
    } else {
      void playTrack(tracks[0], tracks, 0);
    }
  };

  const handleRemoveUserTrack = (index: number) => {
    const itemId = itemIdsByIndex[index];
    if (!itemId || !params.id) return;
    Alert.alert("Quitar canción", `¿Quitar "${tracks[index]?.title}" de la playlist?`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Quitar",
        style: "destructive",
        onPress: async () => {
          try {
            await removeTrackFromPlaylist(params.id!, itemId);
            setLoaded((prev) =>
              prev.key !== loadKey
                ? prev
                : {
                    ...prev,
                    tracks: prev.tracks.filter((_, i) => i !== index),
                    itemIdsByIndex: prev.itemIdsByIndex.filter((_, i) => i !== index),
                    subtitle: `${Math.max(0, prev.tracks.length - 1)} canciones`,
                  },
            );
          } catch (err) {
            Alert.alert("Error", err instanceof Error ? err.message : "Error");
          }
        },
      },
    ]);
  };

  return (
    <ThemeBackground variant="gradient">
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <View style={styles.topBar}>
          <Pressable
            onPress={() => navigation.goBack()}
            hitSlop={10}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Volver"
          >
            <Ionicons name="arrow-back" size={22} color={c.textPrimary} />
          </Pressable>
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={c.accentPrimary} size="large" />
          </View>
        ) : error ? (
          <EmptyState icon="alert-circle-outline" title="Error" subtitle={error} />
        ) : (
          <FlatList
            data={tracks}
            keyExtractor={(item, idx) => `${item.id}-${idx}`}
            contentContainerStyle={{ paddingBottom: bottomPadding }}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={
              <View style={styles.header}>
                {params.kind === "likes" ? (
                  <LinearGradient
                    colors={[c.accentPrimary, c.gradientTop]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[
                      styles.bigCover,
                      { width: coverSize, height: coverSize },
                    ]}
                  >
                    <Ionicons
                      name="heart"
                      size={Math.round(coverSize * 0.34)}
                      color={c.btnPrimaryText}
                    />
                  </LinearGradient>
                ) : coverUrl ? (
                  <Image
                    source={{ uri: coverUrl }}
                    style={[
                      styles.bigCover,
                      {
                        width: coverSize,
                        height: coverSize,
                        backgroundColor: c.bgElevated,
                      },
                    ]}
                  />
                ) : (
                  <View
                    style={[
                      styles.bigCover,
                      styles.coverFallback,
                      {
                        width: coverSize,
                        height: coverSize,
                        backgroundColor: c.bgElevated,
                        borderColor: c.borderPrimary,
                      },
                    ]}
                  >
                    <Ionicons
                      name="musical-notes"
                      size={Math.round(coverSize * 0.3)}
                      color={c.accentPrimary}
                    />
                  </View>
                )}

                <Text
                  style={[styles.title, { color: c.textPrimary }]}
                  numberOfLines={2}
                >
                  {title}
                </Text>
                {subtitle ? (
                  <Text
                    style={[styles.subtitle, { color: c.textSecondary }]}
                    numberOfLines={2}
                  >
                    {subtitle}
                  </Text>
                ) : null}

                <View style={styles.actions}>
                  <Pressable
                    style={({ pressed }) => [
                      styles.actionBtn,
                      {
                        backgroundColor: c.btnPrimaryBg,
                        opacity: tracks.length === 0 ? 0.45 : pressed ? 0.85 : 1,
                      },
                    ]}
                    onPress={() => handlePlayAll(false)}
                    disabled={tracks.length === 0}
                  >
                    <Ionicons name="play" size={19} color={c.btnPrimaryText} />
                    <Text style={[styles.actionText, { color: c.btnPrimaryText }]}>
                      Reproducir
                    </Text>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [
                      styles.actionBtn,
                      {
                        backgroundColor: c.bgElevated,
                        borderWidth: 1,
                        borderColor: c.borderSecondary,
                        opacity: tracks.length === 0 ? 0.45 : pressed ? 0.8 : 1,
                      },
                    ]}
                    onPress={() => handlePlayAll(true)}
                    disabled={tracks.length === 0}
                  >
                    <Ionicons name="shuffle" size={19} color={c.textPrimary} />
                    <Text style={[styles.actionText, { color: c.textPrimary }]}>
                      Aleatorio
                    </Text>
                  </Pressable>
                </View>
              </View>
            }
            ListEmptyComponent={
              <EmptyState
                icon="musical-notes-outline"
                title="Lista vacía"
                subtitle="Agrega canciones desde Buscar o Inicio."
              />
            }
            renderItem={({ item, index }) => (
              <TrackRow
                track={item}
                indexLabel={params.kind === "album" ? String(index + 1) : undefined}
                isActive={currentTrack?.id === item.id}
                isLiked={likedIds.has(item.id)}
                onPress={() => void playTrack(item, tracks, index)}
                onToggleLike={() =>
                  void toggleLike(item).catch((e) =>
                    Alert.alert("Inicia sesión", e instanceof Error ? e.message : "Error"),
                  )
                }
                onMorePress={() =>
                  params.kind === "user"
                    ? openPlaylistModal(item, {
                        removeLabel: "Quitar de esta playlist",
                        onRemove: () => handleRemoveUserTrack(index),
                      })
                    : openPlaylistModal(item)
                }
              />
            )}
          />
        )}
      </SafeAreaView>
    </ThemeBackground>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: 8,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.34)",
    alignItems: "center",
    justifyContent: "center",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  header: {
    alignItems: "center",
    paddingHorizontal: spacing.xl,
    paddingBottom: 18,
    gap: 8,
  },
  bigCover: {
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  coverFallback: {
    borderWidth: 1,
  },
  title: {
    fontSize: 22,
    fontWeight: "800",
    textAlign: "center",
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 13,
    textAlign: "center",
  },
  actions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
    width: "100%",
    maxWidth: 340,
  },
  actionBtn: {
    flex: 1,
    height: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderRadius: radii.pill,
  },
  actionText: {
    fontSize: 14.5,
    fontWeight: "800",
  },
});
