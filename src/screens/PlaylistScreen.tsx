import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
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
import { useAuthStore } from "@/store/authStore";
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

  const user = useAuthStore((s) => s.user);
  const likes = useLibraryStore((s) => s.likes);
  const likedIds = useLibraryStore((s) => s.likedIds);
  const toggleLike = useLibraryStore((s) => s.toggleLike);
  const updatePlaylist = useLibraryStore((s) => s.updatePlaylist);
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
    isPublic: boolean;
    shareCode: string | null;
    ownerId: string | null;
    error: string | null;
  }>({
    key: null,
    title: params.title || "Playlist",
    subtitle: "",
    coverUrl: null,
    tracks: [],
    itemIdsByIndex: [],
    isPublic: false,
    shareCode: null,
    ownerId: null,
    error: null,
  });
  const [sharing, setSharing] = useState(false);
  const [filterQuery, setFilterQuery] = useState("");
  const [sortBy, setSortBy] = useState<"default" | "title" | "artist" | "duration">("default");
  const [editVisible, setEditVisible] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");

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
            isPublic: Boolean(res.playlist.isPublic),
            shareCode: res.playlist.shareCode || null,
            ownerId: res.playlist.ownerId || null,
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
            isPublic: true,
            shareCode: null,
            ownerId: null,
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
            isPublic: true,
            shareCode: null,
            ownerId: null,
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
          isPublic: false,
          shareCode: null,
          ownerId: null,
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

  const isUserPlaylist = params.kind === "user" && Boolean(params.id);
  const isOwner =
    isUserPlaylist &&
    Boolean(user?.id) &&
    (loaded.ownerId === user?.id || loaded.ownerId === "local_user");
  const isPublic = loaded.key === loadKey ? loaded.isPublic : false;
  const shareCode = loaded.key === loadKey ? loaded.shareCode : null;

  const handleToggleVisibility = async () => {
    if (!params.id || !isOwner) return;
    const nextPublic = !isPublic;
    try {
      await updatePlaylist(params.id, { isPublic: nextPublic });
      setLoaded((prev) =>
        prev.key !== loadKey ? prev : { ...prev, isPublic: nextPublic },
      );
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "No se pudo actualizar la privacidad.",
      );
    }
  };

  const doSharePlaylist = async () => {
    if (!params.id) return;
    setSharing(true);
    try {
      const code = shareCode || (await supabaseBackend.ensureShareCode(params.id));
      if (!shareCode) {
        setLoaded((prev) =>
          prev.key !== loadKey ? prev : { ...prev, shareCode: code },
        );
      }
      const deepLink = `spoplayer://playlist?id=${encodeURIComponent(code)}`;
      await Share.share({
        title,
        message: `Escucha mi playlist "${title}" en SpoPlayer:\n${deepLink}\nCódigo: ${code}`,
      });
    } catch {
      // User dismissed share sheet or share failed
    } finally {
      setSharing(false);
    }
  };

  const handleSharePress = () => {
    if (!params.id || sharing) return;
    if (params.kind === "user") {
      if (!isPublic) {
        if (!isOwner) {
          Alert.alert("Playlist privada", "Esta playlist no está configurada como pública.");
          return;
        }
        Alert.alert(
          "Hacer pública para compartir",
          "Para que otras personas puedan abrirla, primero debemos marcarla como pública. ¿Continuar?",
          [
            { text: "Cancelar", style: "cancel" },
            {
              text: "Hacer pública y compartir",
              onPress: () => {
                void (async () => {
                  try {
                    await updatePlaylist(params.id!, { isPublic: true });
                    setLoaded((prev) =>
                      prev.key !== loadKey ? prev : { ...prev, isPublic: true },
                    );
                    await doSharePlaylist();
                  } catch (err) {
                    Alert.alert(
                      "Error",
                      err instanceof Error ? err.message : "No se pudo compartir.",
                    );
                  }
                })();
              },
            },
          ],
        );
        return;
      }
      void doSharePlaylist();
      return;
    }

    const entity = params.kind === "album" ? "album" : "playlist";
    void Share.share({
      title,
      message: `${title}\nspoplayer://${entity}?id=${encodeURIComponent(params.id)}`,
    }).catch(() => {});
  };

  const handleSaveEdit = async () => {
    if (!params.id || !editTitle.trim()) return;
    try {
      await updatePlaylist(params.id, {
        title: editTitle.trim(),
        description: editDescription.trim() || null,
      });
      setLoaded((prev) =>
        prev.key !== loadKey
          ? prev
          : {
              ...prev,
              title: editTitle.trim(),
              subtitle:
                editDescription.trim() || `${prev.tracks.length} canciones`,
            },
      );
      setEditVisible(false);
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "No se pudo editar la playlist.",
      );
    }
  };

  const displayEntries = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    const entries = tracks.map((track, originalIndex) => ({ track, originalIndex }));
    const filtered = q
      ? entries.filter(
          ({ track }) =>
            track.title.toLowerCase().includes(q) ||
            track.artists.some((a) => a.name.toLowerCase().includes(q)),
        )
      : entries;

    if (sortBy === "title") {
      return [...filtered].sort((a, b) => a.track.title.localeCompare(b.track.title));
    }
    if (sortBy === "artist") {
      return [...filtered].sort((a, b) =>
        (a.track.artists[0]?.name || "").localeCompare(b.track.artists[0]?.name || ""),
      );
    }
    if (sortBy === "duration") {
      return [...filtered].sort(
        (a, b) => (b.track.durationMs || 0) - (a.track.durationMs || 0),
      );
    }
    return filtered;
  }, [tracks, filterQuery, sortBy]);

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
          <View style={styles.topBarRight}>
            {isOwner && !loading && !error ? (
              <Pressable
                onPress={() => {
                  setEditTitle(title);
                  setEditDescription(
                    loaded.subtitle.endsWith("canciones") ? "" : loaded.subtitle,
                  );
                  setEditVisible(true);
                }}
                hitSlop={10}
                style={styles.backBtn}
                accessibilityRole="button"
                accessibilityLabel="Editar playlist"
              >
                <Ionicons name="create-outline" size={20} color={c.textPrimary} />
              </Pressable>
            ) : null}
            {!isLikes && params.id && !loading && !error ? (
              <Pressable
                onPress={handleSharePress}
                hitSlop={10}
                disabled={sharing}
                style={[styles.backBtn, sharing && { opacity: 0.5 }]}
                accessibilityRole="button"
                accessibilityLabel="Compartir playlist"
              >
                <Ionicons name="share-social-outline" size={20} color={c.textPrimary} />
              </Pressable>
            ) : null}
          </View>
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={c.accentPrimary} size="large" />
          </View>
        ) : error ? (
          <EmptyState icon="alert-circle-outline" title="Error" subtitle={error} />
        ) : (
          <FlatList
            data={displayEntries}
            keyExtractor={(entry) => `${entry.track.id}-${entry.originalIndex}`}
            contentContainerStyle={{ paddingBottom: bottomPadding }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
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

                {isOwner ? (
                  <Pressable
                    onPress={() => void handleToggleVisibility()}
                    style={({ pressed }) => [
                      styles.visibilityPill,
                      {
                        backgroundColor: isPublic ? c.bgToolboxActive : c.bgElevated,
                        borderColor: isPublic ? c.borderAccentSoft : c.borderSecondary,
                        opacity: pressed ? 0.8 : 1,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Cambiar visibilidad de la playlist"
                  >
                    <Ionicons
                      name={isPublic ? "globe-outline" : "lock-closed-outline"}
                      size={14}
                      color={isPublic ? c.accentPrimary : c.textSecondary}
                    />
                    <Text
                      style={[
                        styles.visibilityText,
                        { color: isPublic ? c.accentPrimary : c.textSecondary },
                      ]}
                    >
                      {isPublic ? "Pública · Se puede compartir" : "Privada · Solo tú"}
                    </Text>
                  </Pressable>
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

                {tracks.length > 0 ? (
                  <View style={styles.filterWrap}>
                    <View
                      style={[
                        styles.filterBox,
                        { backgroundColor: c.bgElevated, borderColor: c.borderPrimary },
                      ]}
                    >
                      <Ionicons name="search-outline" size={15} color={c.textTertiary} />
                      <TextInput
                        style={[styles.filterInput, { color: c.textPrimary }]}
                        placeholder="Buscar en esta lista..."
                        placeholderTextColor={c.textTertiary}
                        value={filterQuery}
                        onChangeText={setFilterQuery}
                      />
                      {filterQuery ? (
                        <Pressable onPress={() => setFilterQuery("")} hitSlop={8}>
                          <Ionicons name="close-circle" size={16} color={c.textTertiary} />
                        </Pressable>
                      ) : null}
                    </View>
                    <View style={styles.sortRow}>
                      {(
                        [
                          { key: "default", label: "Original" },
                          { key: "title", label: "A → Z" },
                          { key: "artist", label: "Artista" },
                          { key: "duration", label: "Duración" },
                        ] as const
                      ).map((opt) => {
                        const active = sortBy === opt.key;
                        return (
                          <Pressable
                            key={opt.key}
                            onPress={() => setSortBy(opt.key)}
                            style={[
                              styles.sortChip,
                              {
                                backgroundColor: active ? c.bgToolboxActive : c.bgElevated,
                                borderColor: active ? c.borderAccentSoft : c.borderPrimary,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.sortChipText,
                                { color: active ? c.accentPrimary : c.textSecondary },
                              ]}
                            >
                              {opt.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ) : null}
              </View>
            }
            ListEmptyComponent={
              <EmptyState
                icon={filterQuery ? "search-outline" : "musical-notes-outline"}
                title={filterQuery ? "Sin resultados" : "Lista vacía"}
                subtitle={
                  filterQuery
                    ? `No hay canciones que coincidan con "${filterQuery}".`
                    : "Agrega canciones desde Buscar o Inicio."
                }
              />
            }
            renderItem={({ item: { track: item, originalIndex }, index }) => (
              <TrackRow
                track={item}
                indexLabel={params.kind === "album" ? String(originalIndex + 1) : undefined}
                isActive={currentTrack?.id === item.id}
                isLiked={likedIds.has(item.id)}
                onPress={() =>
                  void playTrack(
                    item,
                    displayEntries.map((e) => e.track),
                    index,
                  )
                }
                onToggleLike={() =>
                  void toggleLike(item).catch((e) =>
                    Alert.alert("Inicia sesión", e instanceof Error ? e.message : "Error"),
                  )
                }
                onMorePress={() =>
                  params.kind === "user"
                    ? openPlaylistModal(item, {
                        removeLabel: "Quitar de esta playlist",
                        onRemove: () => handleRemoveUserTrack(originalIndex),
                      })
                    : openPlaylistModal(item)
                }
              />
            )}
          />
        )}

        <Modal
          visible={editVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setEditVisible(false)}
        >
          <KeyboardAvoidingView
            style={styles.modalBackdrop}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
          >
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => setEditVisible(false)}
            />
            <View
              style={[
                styles.modalCard,
                { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
              ]}
            >
              <Text style={[styles.modalTitle, { color: c.textPrimary }]}>
                Editar playlist
              </Text>
              <TextInput
                style={[
                  styles.modalInput,
                  {
                    backgroundColor: c.bgElevated,
                    borderColor: c.borderPrimary,
                    color: c.textPrimary,
                  },
                ]}
                placeholder="Nombre"
                placeholderTextColor={c.textTertiary}
                value={editTitle}
                onChangeText={setEditTitle}
                autoFocus
              />
              <TextInput
                style={[
                  styles.modalInput,
                  {
                    backgroundColor: c.bgElevated,
                    borderColor: c.borderPrimary,
                    color: c.textPrimary,
                  },
                ]}
                placeholder="Descripción (opcional)"
                placeholderTextColor={c.textTertiary}
                value={editDescription}
                onChangeText={setEditDescription}
              />
              <View style={styles.modalActions}>
                <Pressable
                  style={styles.modalCancelBtn}
                  onPress={() => setEditVisible(false)}
                >
                  <Text style={[styles.modalCancelText, { color: c.textSecondary }]}>
                    Cancelar
                  </Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.modalSaveBtn,
                    { backgroundColor: c.accentPrimary },
                    !editTitle.trim() && { opacity: 0.45 },
                  ]}
                  disabled={!editTitle.trim()}
                  onPress={() => void handleSaveEdit()}
                >
                  <Text style={[styles.modalSaveText, { color: c.btnPrimaryText }]}>
                    Guardar
                  </Text>
                </Pressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      </SafeAreaView>
    </ThemeBackground>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingVertical: 8,
  },
  topBarRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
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
  visibilityPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
    marginTop: 2,
  },
  visibilityText: {
    fontSize: 12,
    fontWeight: "700",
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
  filterWrap: {
    width: "100%",
    gap: 8,
    marginTop: 8,
  },
  filterBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: radii.xl,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  filterInput: {
    flex: 1,
    fontSize: 13.5,
    paddingVertical: 2,
  },
  sortRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    justifyContent: "center",
  },
  sortChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  sortChipText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.68)",
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xxl,
  },
  modalCard: {
    width: "100%",
    borderRadius: 20,
    padding: spacing.xl,
    borderWidth: 1,
    gap: 12,
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: "800",
  },
  modalInput: {
    borderWidth: 1,
    borderRadius: radii.xl,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
  },
  modalActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 4,
  },
  modalCancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  modalCancelText: {
    fontSize: 14,
    fontWeight: "600",
  },
  modalSaveBtn: {
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: radii.pill,
  },
  modalSaveText: {
    fontSize: 14,
    fontWeight: "800",
  },
});
