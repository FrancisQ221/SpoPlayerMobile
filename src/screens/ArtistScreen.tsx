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
import Ionicons from "@expo/vector-icons/Ionicons";
import { getListBottomPadding, radii, spacing } from "@/theme";
import { getArtistDetails } from "@/services/innertube";
import { useLibraryStore } from "@/store/libraryStore";
import { usePlayerStore } from "@/store/playerStore";
import { useThemeColors } from "@/store/settingsStore";
import { TrackRow } from "@/components/TrackRow";
import { EmptyState } from "@/components/EmptyState";
import { ThemeBackground } from "@/components/ThemeBackground";
import type { SharedStackNavigationProp, SharedStackParamList } from "@/navigation/types";
import type { ArtistDetails } from "@/types/models";

export function ArtistScreen() {
  const c = useThemeColors();
  const { width } = useWindowDimensions();
  const navigation = useNavigation<SharedStackNavigationProp>();
  const route = useRoute<RouteProp<SharedStackParamList, "Artist">>();
  const { id, name } = route.params;

  const likedIds = useLibraryStore((s) => s.likedIds);
  const toggleLike = useLibraryStore((s) => s.toggleLike);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const openPlaylistModal = usePlayerStore((s) => s.openPlaylistModal);

  const avatarSize = Math.min(Math.round(width * 0.38), 152);
  const bottomPadding = getListBottomPadding(Boolean(currentTrack));

  const [result, setResult] = useState<{
    loadedId: string | null;
    artist: ArtistDetails | null;
    error: string | null;
  }>({ loadedId: null, artist: null, error: null });

  const loading = result.loadedId !== id;
  const artist = result.loadedId === id ? result.artist : null;
  const error = result.loadedId === id ? result.error : null;

  useEffect(() => {
    let active = true;
    getArtistDetails(id)
      .then((data) => {
        if (active) setResult({ loadedId: id, artist: data, error: null });
      })
      .catch((err) => {
        if (active) {
          setResult({
            loadedId: id,
            artist: null,
            error: err instanceof Error ? err.message : "Error",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [id]);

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
        ) : error || !artist ? (
          <EmptyState
            icon="person-outline"
            title="Artista no disponible"
            subtitle={error || "Intenta más tarde."}
          />
        ) : (
          <FlatList
            data={artist.tracks}
            keyExtractor={(item, idx) => `${item.id}-${idx}`}
            contentContainerStyle={{ paddingBottom: bottomPadding }}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={
              <View style={styles.header}>
                {artist.cover?.url ? (
                  <Image
                    source={{ uri: artist.cover.url }}
                    style={{
                      width: avatarSize,
                      height: avatarSize,
                      borderRadius: avatarSize / 2,
                      backgroundColor: c.bgElevated,
                      marginBottom: 12,
                    }}
                  />
                ) : (
                  <View
                    style={[
                      styles.fallback,
                      {
                        width: avatarSize,
                        height: avatarSize,
                        borderRadius: avatarSize / 2,
                        backgroundColor: c.bgElevated,
                        marginBottom: 12,
                      },
                    ]}
                  >
                    <Ionicons
                      name="person"
                      size={Math.round(avatarSize * 0.36)}
                      color={c.textTertiary}
                    />
                  </View>
                )}
                <Text
                  style={[styles.name, { color: c.textPrimary }]}
                  numberOfLines={2}
                >
                  {artist.name || name}
                </Text>
                {artist.tracks.length > 0 ? (
                  <Pressable
                    style={({ pressed }) => [
                      styles.playBtn,
                      { backgroundColor: c.btnPrimaryBg },
                      pressed && { opacity: 0.85 },
                    ]}
                    onPress={() => void playTrack(artist.tracks[0], artist.tracks, 0)}
                  >
                    <Ionicons name="play" size={19} color={c.btnPrimaryText} />
                    <Text style={[styles.playText, { color: c.btnPrimaryText }]}>
                      Reproducir populares
                    </Text>
                  </Pressable>
                ) : null}
                <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>
                  Canciones populares
                </Text>
              </View>
            }
            renderItem={({ item, index }) => (
              <TrackRow
                track={item}
                indexLabel={String(index + 1)}
                isActive={currentTrack?.id === item.id}
                isLiked={likedIds.has(item.id)}
                onPress={() => void playTrack(item, artist.tracks, index)}
                onToggleLike={() =>
                  void toggleLike(item).catch((e) =>
                    Alert.alert("Inicia sesión", e instanceof Error ? e.message : "Error"),
                  )
                }
                onMorePress={() => openPlaylistModal(item)}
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
    paddingHorizontal: spacing.lg,
    paddingBottom: 10,
  },
  fallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  name: {
    fontSize: 25,
    fontWeight: "800",
    textAlign: "center",
    letterSpacing: -0.5,
  },
  playBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 24,
    height: 46,
    borderRadius: radii.pill,
    marginTop: 12,
  },
  playText: {
    fontSize: 14.5,
    fontWeight: "800",
  },
  sectionTitle: {
    alignSelf: "flex-start",
    fontSize: 17.5,
    fontWeight: "800",
    marginTop: 20,
  },
});
