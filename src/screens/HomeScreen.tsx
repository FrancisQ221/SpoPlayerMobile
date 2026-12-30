import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import Ionicons from "@expo/vector-icons/Ionicons";
import { getListBottomPadding, radii, spacing } from "@/theme";
import { useAuthStore } from "@/store/authStore";
import { useLibraryStore } from "@/store/libraryStore";
import { usePlayerStore } from "@/store/playerStore";
import { useStatsStore } from "@/store/statsStore";
import { useSettingsStore, useThemeColors } from "@/store/settingsStore";
import { getRadioTracks, searchMusic } from "@/services/innertube";
import { getOptimalArtworkUrl, isDataSaverActive } from "@/services/network";
import { readJson, setJsonDebounced, STORAGE_KEYS } from "@/services/storage";
import { TrackRow } from "@/components/TrackRow";
import { ThemeBackground } from "@/components/ThemeBackground";
import type { HomeNavigationProp } from "@/navigation/types";
import type { Track, UserPlaylist } from "@/types/models";

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Buenos días";
  if (h < 19) return "Buenas tardes";
  return "Buenas noches";
}

const DISCOVERY_QUERIES = [
  "top hits 2026 music",
  "exitos latinos 2026",
  "indie rock favorites",
];
const HOME_CACHE_TTL_MS = 6 * 60 * 60_000;

interface CachedHomeDiscovery {
  updatedAt: number;
  tracks: Track[];
}

type QuickItem =
  | { key: "likes"; title: string; onPress: () => void; isLikes: true; coverUrl?: string }
  | { key: string; title: string; onPress: () => void; isLikes: false; coverUrl?: string };

export function HomeScreen() {
  const c = useThemeColors();
  const { width } = useWindowDimensions();
  const navigation = useNavigation<HomeNavigationProp>();
  const user = useAuthStore((s) => s.user);
  const likes = useLibraryStore((s) => s.likes);
  const likedIds = useLibraryStore((s) => s.likedIds);
  const playlists = useLibraryStore((s) => s.playlists);
  const refreshLibrary = useLibraryStore((s) => s.refresh);
  const toggleLike = useLibraryStore((s) => s.toggleLike);

  const showRecent = useSettingsStore((s) => s.homeShowShowcase);
  const showGlobal = useSettingsStore((s) => s.homeShowGlobalSections);
  const hiddenPlaylistIds = useSettingsStore((s) => s.hiddenPlaylistIds);
  const compactArtwork = useSettingsStore((s) => s.compactArtwork);
  const dataSaverMode = useSettingsStore((s) => s.dataSaverMode);
  const optArt = (url: string | undefined, px: number) =>
    compactArtwork ? getOptimalArtworkUrl(url, px, isDataSaverActive(dataSaverMode)) : url;

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const recentTracks = usePlayerStore((s) => s.recentTracks);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const openPlaylistModal = usePlayerStore((s) => s.openPlaylistModal);
  const statsRecords = useStatsStore((s) => s.records);

  const dailyMixes = useMemo(() => {
    const mixes: {
      key: string;
      title: string;
      subtitle: string;
      coverUrl?: string;
      onPress: () => void;
    }[] = [];

    if (likes.length >= 2) {
      mixes.push({
        key: "mix-likes",
        title: "Mix de Favoritos",
        subtitle: `${likes.length} canciones que te encantan`,
        coverUrl: likes[0]?.cover?.url,
        onPress: () => {
          const shuffled = [...likes].sort(() => Math.random() - 0.5);
          void playTrack(shuffled[0], shuffled, 0, { context: "Daily Mix · Favoritos" });
        },
      });
    }

    const artistCounts = new Map<string, { count: number; coverUrl?: string }>();
    for (const rec of statsRecords.slice(0, 120)) {
      if (!rec.artist || rec.artist === "Artista desconocido") continue;
      const prev = artistCounts.get(rec.artist);
      artistCounts.set(rec.artist, {
        count: (prev?.count ?? 0) + 1,
        coverUrl: prev?.coverUrl || rec.coverUrl,
      });
    }
    const topArtists = Array.from(artistCounts.entries())
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 2);

    for (const [artistName, meta] of topArtists) {
      const seedTrack =
        likes.find((t) => t.artists.some((a) => a.name === artistName)) ??
        recentTracks.find((t) => t.artists.some((a) => a.name === artistName));
      mixes.push({
        key: `mix-artist-${artistName}`,
        title: `Mix: ${artistName}`,
        subtitle: `${meta.count} escuchas · Radio similar`,
        coverUrl: meta.coverUrl || seedTrack?.cover?.url,
        onPress: () => {
          if (seedTrack) {
            void (async () => {
              try {
                const radio = await getRadioTracks(seedTrack.id, 18);
                await playTrack(seedTrack, [seedTrack, ...radio], 0, {
                  context: `Daily Mix · ${artistName}`,
                });
              } catch {
                await playTrack(seedTrack, [seedTrack], 0);
              }
            })();
          } else {
            void (async () => {
              const res = await searchMusic(artistName, "track").catch(() => []);
              const found: Track[] = [];
              for (const r of res) {
                if (r.type === "track") found.push(r);
              }
              if (found.length > 0) {
                await playTrack(found[0], found, 0, {
                  context: `Daily Mix · ${artistName}`,
                });
              }
            })();
          }
        },
      });
    }

    if (recentTracks.length >= 2) {
      mixes.push({
        key: "mix-recent",
        title: "Para volver a escuchar",
        subtitle: `${recentTracks.length} pistas recientes`,
        coverUrl: recentTracks[0]?.cover?.url,
        onPress: () => {
          void playTrack(recentTracks[0], recentTracks, 0, {
            context: "Daily Mix · Recientes",
          });
        },
      });
    }

    return mixes;
  }, [likes, statsRecords, recentTracks, playTrack]);

  const [discoverTracks, setDiscoverTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const cardSize = Math.min(144, Math.max(118, Math.round((width - 48) / 2.6)));

  const visiblePlaylists = useMemo<UserPlaylist[]>(
    () => playlists.filter((pl) => !hiddenPlaylistIds.includes(pl.id)),
    [playlists, hiddenPlaylistIds],
  );

  const quickRows = useMemo<QuickItem[][]>(() => {
    const items: QuickItem[] = [
      {
        key: "likes",
        title: `Favoritos (${likes.length})`,
        isLikes: true,
        onPress: () => navigation.navigate("Playlist", { kind: "likes" }),
      },
      ...visiblePlaylists.slice(0, 3).map((pl) => ({
        key: pl.id,
        title: pl.title,
        coverUrl: pl.coverUrl ?? undefined,
        isLikes: false as const,
        onPress: () =>
          navigation.navigate("Playlist", {
            kind: "user",
            id: pl.id,
            title: pl.title,
          }),
      })),
    ];

    const rows: QuickItem[][] = [];
    for (let i = 0; i < items.length; i += 2) {
      rows.push(items.slice(i, i + 2));
    }
    return rows;
  }, [likes.length, visiblePlaylists, navigation]);

  const loadDiscover = async (force = false) => {
    try {
      if (!force) {
        const cached = await readJson<CachedHomeDiscovery | null>(
          STORAGE_KEYS.HOME_CACHE,
          null,
        );
        if (
          cached &&
          Array.isArray(cached.tracks) &&
          cached.tracks.length > 0 &&
          Date.now() - (cached.updatedAt || 0) < HOME_CACHE_TTL_MS
        ) {
          setDiscoverTracks(cached.tracks);
          return;
        }
      }
      const q = DISCOVERY_QUERIES[Math.floor(Math.random() * DISCOVERY_QUERIES.length)];
      const res = await searchMusic(q, "track");
      const tracks: Track[] = [];
      for (const r of res) {
        if (r.type === "track") tracks.push(r);
      }
      const sliced = tracks.slice(0, 12);
      setDiscoverTracks(sliced);
      if (sliced.length > 0) {
        setJsonDebounced(STORAGE_KEYS.HOME_CACHE, {
          updatedAt: Date.now(),
          tracks: sliced,
        });
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const cached = await readJson<CachedHomeDiscovery | null>(
          STORAGE_KEYS.HOME_CACHE,
          null,
        );
        if (
          cached &&
          Array.isArray(cached.tracks) &&
          cached.tracks.length > 0 &&
          Date.now() - (cached.updatedAt || 0) < HOME_CACHE_TTL_MS
        ) {
          if (active) setDiscoverTracks(cached.tracks);
          return;
        }
        const q = DISCOVERY_QUERIES[Math.floor(Math.random() * DISCOVERY_QUERIES.length)];
        const res = await searchMusic(q, "track");
        if (!active) return;
        const tracks: Track[] = [];
        for (const r of res) {
          if (r.type === "track") tracks.push(r);
        }
        const sliced = tracks.slice(0, 12);
        setDiscoverTracks(sliced);
        if (sliced.length > 0) {
          setJsonDebounced(STORAGE_KEYS.HOME_CACHE, {
            updatedAt: Date.now(),
            tracks: sliced,
          });
        }
      } catch {
        // ignore initial discover error
      } finally {
        if (active) setLoading(false);
      }
    })();
    void refreshLibrary(false);
    return () => {
      active = false;
    };
  }, [refreshLibrary]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadDiscover(true), refreshLibrary(true)]);
    setRefreshing(false);
  };

  const handleToggleLike = async (track: Track) => {
    try {
      await toggleLike(track);
    } catch (err) {
      Alert.alert("Inicia sesión", err instanceof Error ? err.message : "Error");
    }
  };

  const bottomPadding = getListBottomPadding(Boolean(currentTrack));

  return (
    <ThemeBackground variant="gradient">
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScrollView
          contentContainerStyle={{ paddingBottom: bottomPadding }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={c.accentPrimary}
            />
          }
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={[styles.greeting, { color: c.accentPrimary }]}>
                {getGreeting()}
              </Text>
              <Text
                style={[styles.username, { color: c.textPrimary }]}
                numberOfLines={1}
              >
                {user ? user.displayName : "SpoPlayer"}
              </Text>
            </View>
            <View style={styles.headerActions}>
              <Pressable
                style={({ pressed }) => [
                  styles.headerBtn,
                  { backgroundColor: c.bgToolbox },
                  pressed && { opacity: 0.7 },
                ]}
                onPress={() => navigation.navigate("Stats")}
                accessibilityRole="button"
                accessibilityLabel="Cápsula Musical"
              >
                <Ionicons name="stats-chart" size={18} color={c.textPrimary} />
              </Pressable>
              <Pressable
                style={({ pressed }) => [
                  styles.headerBtn,
                  { backgroundColor: c.bgToolbox },
                  pressed && { opacity: 0.7 },
                ]}
                onPress={() => navigation.navigate("Settings")}
                accessibilityRole="button"
                accessibilityLabel="Ajustes"
              >
                <Ionicons name="settings-outline" size={20} color={c.textPrimary} />
              </Pressable>
            </View>
          </View>

          {/* Balanced 2-column Quick Grid */}
          <View style={styles.quickGrid}>
            {quickRows.map((row, rIdx) => (
              <View key={rIdx} style={styles.quickRow}>
                {row.map((item) => (
                  <Pressable
                    key={item.key}
                    style={({ pressed }) => [
                      styles.quickCard,
                      {
                        backgroundColor: c.bgElevated,
                        borderColor: item.isLikes ? c.borderAccentSoft : c.borderPrimary,
                      },
                      pressed && { opacity: 0.78, transform: [{ scale: 0.985 }] },
                    ]}
                    onPress={item.onPress}
                  >
                    {item.isLikes ? (
                      <LinearGradient
                        colors={[c.accentPrimary, c.gradientTop]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.quickIcon}
                      >
                        <Ionicons name="heart" size={19} color={c.btnPrimaryText} />
                      </LinearGradient>
                    ) : item.coverUrl ? (
                      <Image
                        source={{ uri: optArt(item.coverUrl, 120) }}
                        style={styles.quickIcon}
                      />
                    ) : (
                      <View
                        style={[
                          styles.quickIcon,
                          { backgroundColor: c.bgToolboxActive },
                        ]}
                      >
                        <Ionicons
                          name="musical-notes"
                          size={18}
                          color={c.accentPrimary}
                        />
                      </View>
                    )}
                    <Text
                      style={[styles.quickTitle, { color: c.textPrimary }]}
                      numberOfLines={2}
                    >
                      {item.title}
                    </Text>
                  </Pressable>
                ))}
                {row.length === 1 ? <View style={styles.quickSpacer} /> : null}
              </View>
            ))}
          </View>

          {/* Daily Mixes */}
          {showRecent && dailyMixes.length > 0 ? (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>
                Tus Daily Mixes
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalList}
              >
                {dailyMixes.map((mix) => (
                  <Pressable
                    key={mix.key}
                    style={({ pressed }) => [
                      { width: cardSize, gap: 6 },
                      pressed && { opacity: 0.8 },
                    ]}
                    onPress={mix.onPress}
                  >
                    <View
                      style={{
                        width: cardSize,
                        height: cardSize,
                        borderRadius: radii.xl,
                        overflow: "hidden",
                        backgroundColor: c.bgElevated,
                        borderWidth: 1,
                        borderColor: c.borderAccentSoft,
                      }}
                    >
                      {mix.coverUrl ? (
                        <Image
                          source={{ uri: optArt(mix.coverUrl, 280) }}
                          style={{ width: cardSize, height: cardSize }}
                        />
                      ) : (
                        <LinearGradient
                          colors={[c.accentPrimary, c.gradientTop]}
                          style={{
                            flex: 1,
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Ionicons name="sparkles" size={32} color={c.btnPrimaryText} />
                        </LinearGradient>
                      )}
                      <View
                        style={{
                          position: "absolute",
                          left: 8,
                          bottom: 8,
                          backgroundColor: c.accentPrimary,
                          borderRadius: radii.pill,
                          paddingHorizontal: 8,
                          paddingVertical: 2,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 10,
                            fontWeight: "800",
                            color: c.btnPrimaryText,
                          }}
                        >
                          MIX
                        </Text>
                      </View>
                    </View>
                    <Text style={[styles.cardTitle, { color: c.textPrimary }]} numberOfLines={1}>
                      {mix.title}
                    </Text>
                    <Text style={[styles.cardSub, { color: c.textSecondary }]} numberOfLines={1}>
                      {mix.subtitle}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {/* Recent */}
          {showRecent && recentTracks.length > 0 ? (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>
                Escuchado recientemente
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalList}
              >
                {recentTracks.slice(0, 10).map((track, idx) => (
                  <Pressable
                    key={`${track.id}-${idx}`}
                    style={({ pressed }) => [
                      { width: cardSize, gap: 6 },
                      pressed && { opacity: 0.8 },
                    ]}
                    onPress={() => void playTrack(track, recentTracks, idx)}
                  >
                    {track.cover?.url ? (
                      <Image
                        source={{ uri: optArt(track.cover.url, 280) }}
                        style={{
                          width: cardSize,
                          height: cardSize,
                          borderRadius: radii.xl,
                          backgroundColor: c.bgElevated,
                        }}
                      />
                    ) : (
                      <View
                        style={[
                          styles.coverFallback,
                          {
                            width: cardSize,
                            height: cardSize,
                            borderRadius: radii.xl,
                            backgroundColor: c.bgElevated,
                          },
                        ]}
                      >
                        <Ionicons
                          name="musical-note"
                          size={28}
                          color={c.textTertiary}
                        />
                      </View>
                    )}
                    <Text
                      style={[styles.cardTitle, { color: c.textPrimary }]}
                      numberOfLines={1}
                    >
                      {track.title}
                    </Text>
                    <Text
                      style={[styles.cardSub, { color: c.textSecondary }]}
                      numberOfLines={1}
                    >
                      {track.artists.map((a) => a.name).join(", ")}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {/* Discover */}
          {showGlobal ? (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>
                  Para descubrir
                </Text>
                <Pressable
                  onPress={() => {
                    setLoading(true);
                    void loadDiscover();
                  }}
                  hitSlop={8}
                  style={styles.refreshBtn}
                >
                  <Ionicons name="refresh" size={14} color={c.accentPrimary} />
                  <Text style={[styles.seeAll, { color: c.accentPrimary }]}>
                    Actualizar
                  </Text>
                </Pressable>
              </View>

              {loading ? (
                <View style={styles.loader}>
                  <ActivityIndicator color={c.accentPrimary} />
                </View>
              ) : (
                discoverTracks.map((track, idx) => (
                  <TrackRow
                    key={track.id}
                    track={track}
                    isActive={currentTrack?.id === track.id}
                    isLiked={likedIds.has(track.id)}
                    onPress={() => void playTrack(track, discoverTracks, idx)}
                    onToggleLike={() => void handleToggleLike(track)}
                    onMorePress={() => openPlaylistModal(track)}
                  />
                ))
              )}
            </View>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </ThemeBackground>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingTop: 10,
    paddingBottom: 16,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  greeting: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  username: {
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: -0.4,
    marginTop: 2,
  },
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  quickGrid: {
    paddingHorizontal: spacing.lg,
    gap: 8,
    marginBottom: 22,
  },
  quickRow: {
    flexDirection: "row",
    gap: 8,
  },
  quickCard: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: radii.lg,
    overflow: "hidden",
    borderWidth: 1,
    height: 54,
  },
  quickSpacer: {
    flex: 1,
  },
  quickIcon: {
    width: 52,
    height: 54,
    alignItems: "center",
    justifyContent: "center",
  },
  quickTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: "700",
    paddingHorizontal: 10,
    lineHeight: 16,
  },
  section: {
    marginBottom: 22,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingRight: spacing.lg,
    marginBottom: 4,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "800",
    paddingHorizontal: spacing.lg,
    marginBottom: 10,
    letterSpacing: -0.3,
  },
  refreshBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginBottom: 10,
  },
  seeAll: {
    fontSize: 13,
    fontWeight: "700",
  },
  horizontalList: {
    paddingHorizontal: spacing.lg,
    gap: 12,
  },
  coverFallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  cardSub: {
    fontSize: 12,
  },
  loader: {
    paddingVertical: 32,
    alignItems: "center",
  },
});
