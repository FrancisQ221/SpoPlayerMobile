import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { getListBottomPadding, radii, spacing } from "@/theme";
import { searchMusic } from "@/services/innertube";
import { getOptimalArtworkUrl, isDataSaverActive } from "@/services/network";
import { useLibraryStore } from "@/store/libraryStore";
import { usePlayerStore } from "@/store/playerStore";
import { useSearchHistoryStore } from "@/store/searchHistoryStore";
import { useSettingsStore, useThemeColors } from "@/store/settingsStore";
import { TrackRow } from "@/components/TrackRow";
import { EmptyState } from "@/components/EmptyState";
import { ThemeBackground } from "@/components/ThemeBackground";
import type { SearchNavigationProp } from "@/navigation/types";
import type { SearchHistoryItem, SearchResult, SearchType, Track } from "@/types/models";

const FILTERS: { key: SearchType; label: string }[] = [
  { key: "all", label: "Todo" },
  { key: "track", label: "Canciones" },
  { key: "artist", label: "Artistas" },
  { key: "album", label: "Álbumes" },
  { key: "playlist", label: "Playlists" },
];

export function SearchScreen() {
  const c = useThemeColors();
  const navigation = useNavigation<SearchNavigationProp>();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<SearchType>("all");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const likedIds = useLibraryStore((s) => s.likedIds);
  const toggleLike = useLibraryStore((s) => s.toggleLike);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const openPlaylistModal = usePlayerStore((s) => s.openPlaylistModal);

  const historyItems = useSearchHistoryStore((s) => s.items);
  const addHistoryItem = useSearchHistoryStore((s) => s.addItem);
  const removeHistoryItem = useSearchHistoryStore((s) => s.removeItem);
  const clearHistory = useSearchHistoryStore((s) => s.clearHistory);
  const compactArtwork = useSettingsStore((s) => s.compactArtwork);
  const dataSaverMode = useSettingsStore((s) => s.dataSaverMode);
  const optArt = (url: string | undefined, px = 144) =>
    compactArtwork ? getOptimalArtworkUrl(url, px, isDataSaverActive(dataSaverMode)) : url;

  const handleQueryChange = (text: string) => {
    setQuery(text);
    if (!text.trim()) {
      abortRef.current?.abort();
      setResults([]);
      setError(null);
      setLoading(false);
    }
  };

  useEffect(() => {
    const clean = query.trim();
    if (!clean) {
      return;
    }

    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setLoading(true);
      setError(null);
      try {
        const items = await searchMusic(clean, filter, ctrl.signal);
        if (!ctrl.signal.aborted) {
          setResults(items);
          setLoading(false);
        }
      } catch (err) {
        if (!ctrl.signal.aborted) {
          setError(
            err instanceof Error ? err.message : "No se pudo completar la búsqueda.",
          );
          setLoading(false);
        }
      }
    }, 320);

    return () => clearTimeout(timer);
  }, [query, filter]);

  const tracksInResults = results.filter(
    (r): r is { type: "track" } & Track => r.type === "track",
  );

  const bottomPadding = getListBottomPadding(Boolean(currentTrack));

  const handleHistoryPress = (item: SearchHistoryItem) => {
    if (item.type === "query") {
      setQuery(item.title);
    } else if (item.type === "track" && item.track) {
      void playTrack(item.track, [item.track], 0);
    } else if (item.type === "artist") {
      navigation.navigate("Artist", { id: item.id, name: item.title });
    } else if (item.type === "album") {
      navigation.navigate("Playlist", { kind: "album", id: item.id, title: item.title });
    } else if (item.type === "playlist") {
      navigation.navigate("Playlist", { kind: "catalog", id: item.id, title: item.title });
    }
  };

  const renderItem = ({ item }: { item: SearchResult }) => {
    if (item.type === "track") {
      const idx = tracksInResults.findIndex((t) => t.id === item.id);
      return (
        <TrackRow
          track={item}
          isActive={currentTrack?.id === item.id}
          isLiked={likedIds.has(item.id)}
          onPress={() => {
            addHistoryItem({
              id: item.id,
              type: "track",
              title: item.title,
              subtitle: item.artists.map((a) => a.name).join(", "),
              coverUrl: item.cover?.url,
              explicit: item.explicit,
              durationMs: item.durationMs,
              track: item,
            });
            void playTrack(item, tracksInResults, Math.max(0, idx));
          }}
          onToggleLike={() =>
            void toggleLike(item).catch((e) =>
              Alert.alert("Inicia sesión", e instanceof Error ? e.message : "Error"),
            )
          }
          onMorePress={() => openPlaylistModal(item)}
        />
      );
    }

    if (item.type === "artist") {
      return (
        <Pressable
          style={({ pressed }) => [
            styles.entityRow,
            pressed && { backgroundColor: c.bgToolbox },
          ]}
          onPress={() => {
            addHistoryItem({
              id: item.id,
              type: "artist",
              title: item.name,
              subtitle: "Artista",
              coverUrl: item.cover?.url,
            });
            navigation.navigate("Artist", { id: item.id, name: item.name });
          }}
        >
          {item.cover?.url ? (
            <Image
              source={{ uri: optArt(item.cover.url) }}
              style={[
                styles.entityCover,
                { borderRadius: 25, backgroundColor: c.bgElevated },
              ]}
            />
          ) : (
            <View
              style={[
                styles.entityCover,
                styles.coverFallback,
                { borderRadius: 25, backgroundColor: c.bgElevated },
              ]}
            >
              <Ionicons name="person" size={22} color={c.textTertiary} />
            </View>
          )}
          <View style={styles.entityInfo}>
            <Text style={[styles.entityTitle, { color: c.textPrimary }]} numberOfLines={1}>
              {item.name}
            </Text>
            <Text style={[styles.entitySub, { color: c.textSecondary }]}>Artista</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={c.textTertiary} />
        </Pressable>
      );
    }

    if (item.type === "album") {
      const sub = `Álbum${
        item.artists.length > 0 ? ` · ${item.artists.map((a) => a.name).join(", ")}` : ""
      }${item.year ? ` · ${item.year}` : ""}`;
      return (
        <Pressable
          style={({ pressed }) => [
            styles.entityRow,
            pressed && { backgroundColor: c.bgToolbox },
          ]}
          onPress={() => {
            addHistoryItem({
              id: item.id,
              type: "album",
              title: item.title,
              subtitle: sub,
              coverUrl: item.cover?.url,
            });
            navigation.navigate("Playlist", {
              kind: "album",
              id: item.id,
              title: item.title,
            });
          }}
        >
          {item.cover?.url ? (
            <Image
              source={{ uri: optArt(item.cover.url) }}
              style={[styles.entityCover, { backgroundColor: c.bgElevated }]}
            />
          ) : (
            <View
              style={[
                styles.entityCover,
                styles.coverFallback,
                { backgroundColor: c.bgElevated },
              ]}
            >
              <Ionicons name="disc" size={22} color={c.textTertiary} />
            </View>
          )}
          <View style={styles.entityInfo}>
            <Text style={[styles.entityTitle, { color: c.textPrimary }]} numberOfLines={1}>
              {item.title}
            </Text>
            <Text style={[styles.entitySub, { color: c.textSecondary }]} numberOfLines={1}>
              {sub}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={c.textTertiary} />
        </Pressable>
      );
    }

    const sub = `Playlist${item.author ? ` · ${item.author}` : ""}`;
    return (
      <Pressable
        style={({ pressed }) => [
          styles.entityRow,
          pressed && { backgroundColor: c.bgToolbox },
        ]}
        onPress={() => {
          addHistoryItem({
            id: item.id,
            type: "playlist",
            title: item.title,
            subtitle: sub,
            coverUrl: item.cover?.url,
          });
          navigation.navigate("Playlist", {
            kind: "catalog",
            id: item.id,
            title: item.title,
          });
        }}
      >
        {item.cover?.url ? (
          <Image
            source={{ uri: optArt(item.cover.url) }}
            style={[styles.entityCover, { backgroundColor: c.bgElevated }]}
          />
        ) : (
          <View
            style={[
              styles.entityCover,
              styles.coverFallback,
              { backgroundColor: c.bgElevated },
            ]}
          >
            <Ionicons name="musical-notes" size={22} color={c.textTertiary} />
          </View>
        )}
        <View style={styles.entityInfo}>
          <Text style={[styles.entityTitle, { color: c.textPrimary }]} numberOfLines={1}>
            {item.title}
          </Text>
          <Text style={[styles.entitySub, { color: c.textSecondary }]} numberOfLines={1}>
            {sub}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={c.textTertiary} />
      </Pressable>
    );
  };

  return (
    <ThemeBackground variant="subtle">
      <SafeAreaView style={styles.container} edges={["top"]}>
      <Text style={[styles.headerTitle, { color: c.textPrimary }]}>Buscar</Text>

      <View
        style={[
          styles.searchBar,
          { backgroundColor: c.bgElevated, borderColor: c.borderPrimary },
        ]}
      >
        <Ionicons name="search" size={19} color={c.textTertiary} />
        <TextInput
          style={[styles.input, { color: c.textPrimary }]}
          placeholder="Canciones, artistas, álbumes..."
          placeholderTextColor={c.textTertiary}
          value={query}
          onChangeText={handleQueryChange}
          onSubmitEditing={() => {
            if (query.trim()) {
              addHistoryItem({
                id: `q:${query.trim().toLowerCase()}`,
                type: "query",
                title: query.trim(),
              });
            }
          }}
          returnKeyType="search"
          autoCorrect={false}
        />
        {query.length > 0 ? (
          <Pressable
            onPress={() => handleQueryChange("")}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Limpiar búsqueda"
          >
            <Ionicons name="close-circle" size={19} color={c.textTertiary} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterScroll}
        contentContainerStyle={styles.filterRow}
      >
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <Pressable
              key={f.key}
              style={[
                styles.pill,
                {
                  backgroundColor: active ? c.accentPrimary : c.bgSurface,
                  borderColor: active ? c.accentPrimary : c.borderPrimary,
                },
              ]}
              onPress={() => setFilter(f.key)}
            >
              <Text
                style={[
                  styles.pillText,
                  { color: active ? c.btnPrimaryText : c.textSecondary },
                ]}
              >
                {f.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={c.accentPrimary} size="large" />
        </View>
      ) : error ? (
        <EmptyState
          icon="cloud-offline-outline"
          title="Error de búsqueda"
          subtitle={error}
        />
      ) : !query.trim() ? (
        historyItems.length > 0 ? (
          <FlatList
            data={historyItems.slice(0, 12)}
            keyExtractor={(item) => `${item.type}:${item.id}`}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: bottomPadding }}
            ListHeaderComponent={
              <View style={styles.historyHeader}>
                <Text style={[styles.historyTitle, { color: c.textSecondary }]}>
                  Búsquedas recientes
                </Text>
                <Pressable onPress={clearHistory} hitSlop={8}>
                  <Text style={[styles.historyClear, { color: c.accentPrimary }]}>
                    Borrar
                  </Text>
                </Pressable>
              </View>
            }
            renderItem={({ item }) => (
              <Pressable
                style={({ pressed }) => [
                  styles.entityRow,
                  pressed && { backgroundColor: c.bgToolbox },
                ]}
                onPress={() => handleHistoryPress(item)}
              >
                {item.coverUrl ? (
                  <Image
                    source={{ uri: optArt(item.coverUrl) }}
                    style={[
                      styles.historyCover,
                      {
                        borderRadius: item.type === "artist" ? 21 : radii.md,
                        backgroundColor: c.bgElevated,
                      },
                    ]}
                  />
                ) : (
                  <View
                    style={[
                      styles.historyCover,
                      styles.coverFallback,
                      { backgroundColor: c.bgElevated, borderRadius: 21 },
                    ]}
                  >
                    <Ionicons
                      name={item.type === "query" ? "time-outline" : "musical-note"}
                      size={18}
                      color={c.textTertiary}
                    />
                  </View>
                )}
                <View style={styles.entityInfo}>
                  <Text
                    style={[styles.entityTitle, { color: c.textPrimary, fontSize: 14.5 }]}
                    numberOfLines={1}
                  >
                    {item.title}
                  </Text>
                  {item.subtitle ? (
                    <Text
                      style={[styles.entitySub, { color: c.textSecondary }]}
                      numberOfLines={1}
                    >
                      {item.subtitle}
                    </Text>
                  ) : null}
                </View>
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    removeHistoryItem(item.id);
                  }}
                  hitSlop={10}
                  style={styles.removeBtn}
                  accessibilityLabel="Quitar del historial"
                >
                  <Ionicons name="close" size={18} color={c.textTertiary} />
                </Pressable>
              </Pressable>
            )}
          />
        ) : (
          <EmptyState
            icon="musical-notes-outline"
            title="Busca en el catálogo completo"
            subtitle="Reproduce cualquier canción, álbum, artista o playlist al instante sin anuncios."
          />
        )
      ) : (
        <FlatList
          data={results}
          keyExtractor={(item) => `${item.type}:${item.id}`}
          renderItem={renderItem}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: bottomPadding }}
          ListEmptyComponent={
            <EmptyState
              icon="search-outline"
              title="Sin resultados"
              subtitle={`No encontramos coincidencias para "${query}".`}
            />
          }
        />
      )}
      </SafeAreaView>
    </ThemeBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 26,
    fontWeight: "800",
    paddingHorizontal: spacing.lg,
    paddingTop: 10,
    paddingBottom: 12,
    letterSpacing: -0.5,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: radii.xl,
    marginHorizontal: spacing.lg,
    paddingHorizontal: 14,
    height: 48,
  },
  input: {
    flex: 1,
    fontSize: 15,
  },
  filterScroll: {
    flexGrow: 0,
    marginTop: 12,
    marginBottom: 8,
  },
  filterRow: {
    paddingHorizontal: spacing.lg,
    gap: 8,
  },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  pillText: {
    fontSize: 13,
    fontWeight: "700",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  historyHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingTop: 10,
    paddingBottom: 6,
  },
  historyTitle: {
    fontSize: 12.5,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.7,
  },
  historyClear: {
    fontSize: 13,
    fontWeight: "700",
  },
  historyCover: {
    width: 42,
    height: 42,
  },
  entityRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: 9,
    gap: 12,
    minHeight: 60,
  },
  entityCover: {
    width: 50,
    height: 50,
    borderRadius: radii.lg,
  },
  coverFallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  entityInfo: {
    flex: 1,
    gap: 2,
  },
  entityTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  entitySub: {
    fontSize: 12.5,
  },
  removeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
});
