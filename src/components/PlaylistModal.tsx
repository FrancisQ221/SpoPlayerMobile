import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { radii, spacing } from "@/theme";
import { useLibraryStore } from "@/store/libraryStore";
import { usePlayerStore } from "@/store/playerStore";
import { useAuthStore } from "@/store/authStore";
import { useThemeColors } from "@/store/settingsStore";
import { useOfflineStore } from "@/store/offlineStore";
import { getRadioTracks } from "@/services/innertube";
import { navigateToSharedEntity } from "@/navigation/navigationRef";
import { formatArtists } from "@/types/models";

import type { Track } from "@/types/models";

export function PlaylistModal() {
  const track = usePlayerStore((s) => s.playlistModalTrack);
  if (!track) return null;
  return <PlaylistModalContent track={track} />;
}

function PlaylistModalContent({ track }: { track: Track }) {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const removeLabel = usePlayerStore((s) => s.playlistModalRemoveLabel);
  const onRemove = usePlayerStore((s) => s.playlistModalOnRemove);
  const close = usePlayerStore((s) => s.closePlaylistModal);
  const addToQueue = usePlayerStore((s) => s.addToQueue);
  const playNext = usePlayerStore((s) => s.playNext);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const closePlayerModal = usePlayerStore((s) => s.closePlayerModal);
  const playlists = useLibraryStore((s) => s.playlists);
  const isLiked = useLibraryStore((s) => s.likedIds.has(track.id));
  const isOffline = useOfflineStore((s) => Boolean(s.entries[track.id]));
  const isDownloading = useOfflineStore((s) => Boolean(s.downloadingIds[track.id]));
  const downloadTrack = useOfflineStore((s) => s.downloadTrack);
  const removeOfflineTrack = useOfflineStore((s) => s.removeTrack);
  const toggleLike = useLibraryStore((s) => s.toggleLike);
  const addTrackToPlaylist = useLibraryStore((s) => s.addTrackToPlaylist);
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);
  const user = useAuthStore((s) => s.user);

  const [newTitle, setNewTitle] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleAdd = async (playlistId: string, title: string) => {
    setBusyId(playlistId);
    try {
      await addTrackToPlaylist(playlistId, track);
      Alert.alert("Agregada", `"${track.title}" se añadió a "${title}".`);
      close();
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "No se pudo agregar la canción.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateAndAdd = async () => {
    if (!newTitle.trim()) return;
    setBusyId("create");
    try {
      const pl = await createPlaylist(newTitle.trim());
      await addTrackToPlaylist(pl.id, track);
      setNewTitle("");
      Alert.alert("Playlist creada", `Se agregó "${track.title}" a "${pl.title}".`);
      close();
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "No se pudo crear la playlist.",
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close}>
        <Pressable
          style={[
            styles.sheet,
            {
              backgroundColor: c.bgSurface,
              borderColor: c.borderPrimary,
              paddingBottom: Math.max(insets.bottom, 16) + 12,
            },
          ]}
          onPress={() => {}}
        >
          <View style={[styles.handle, { backgroundColor: c.borderSecondary }]} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.trackTitle, { color: c.textPrimary }]} numberOfLines={1}>
                {track.title}
              </Text>
              <Text style={[styles.trackArtist, { color: c.textSecondary }]} numberOfLines={1}>
                {formatArtists(track.artists)}
              </Text>
            </View>
            <Pressable onPress={close} hitSlop={10}>
              <Ionicons name="close" size={24} color={c.textSecondary} />
            </Pressable>
          </View>

          <View style={styles.quickActions}>
            <Pressable
              style={styles.quickRow}
              onPress={async () => {
                try {
                  await toggleLike(track);
                } catch (err) {
                  Alert.alert(
                    "Inicia sesión",
                    err instanceof Error ? err.message : "Necesitas una cuenta.",
                  );
                }
              }}
            >
              <Ionicons
                name={isLiked ? "heart" : "heart-outline"}
                size={22}
                color={isLiked ? c.accentPrimary : c.textPrimary}
              />
              <Text style={[styles.quickText, { color: c.textPrimary }]}>
                {isLiked ? "Quitar de Favoritos" : "Guardar en Favoritos"}
              </Text>
            </Pressable>

            <Pressable
              style={styles.quickRow}
              onPress={() => {
                playNext(track);
                Alert.alert("Siguiente", `"${track.title}" sonará a continuación.`);
                close();
              }}
            >
              <Ionicons name="play-skip-forward-outline" size={22} color={c.textPrimary} />
              <Text style={[styles.quickText, { color: c.textPrimary }]}>
                Reproducir siguiente
              </Text>
            </Pressable>

            <Pressable
              style={styles.quickRow}
              onPress={() => {
                addToQueue(track);
                Alert.alert("Cola", `"${track.title}" se añadió a la cola.`);
                close();
              }}
            >
              <Ionicons name="list" size={22} color={c.textPrimary} />
              <Text style={[styles.quickText, { color: c.textPrimary }]}>
                Agregar a la cola
              </Text>
            </Pressable>

            <Pressable
              style={styles.quickRow}
              onPress={() => {
                const target = track;
                close();
                void (async () => {
                  try {
                    const radio = await getRadioTracks(target.id, 20);
                    await playTrack(target, [target, ...radio], 0, {
                      context: `Radio · ${target.title}`,
                    });
                  } catch {
                    Alert.alert("Radio", "No se pudo iniciar la radio para esta canción.");
                  }
                })();
              }}
            >
              <Ionicons name="radio-outline" size={22} color={c.accentPrimary} />
              <Text style={[styles.quickText, { color: c.textPrimary }]}>
                Iniciar radio similar
              </Text>
            </Pressable>

            {track.artists?.[0]?.id && track.artists[0].id !== "unknown" ? (
              <Pressable
                style={styles.quickRow}
                onPress={() => {
                  const artistId = track.artists[0].id;
                  close();
                  closePlayerModal();
                  navigateToSharedEntity({ type: "artist", id: artistId });
                }}
              >
                <Ionicons name="person-outline" size={22} color={c.textPrimary} />
                <Text style={[styles.quickText, { color: c.textPrimary }]}>
                  Ir a {track.artists[0].name}
                </Text>
              </Pressable>
            ) : null}

            {track.album?.id && /^MPRE/i.test(track.album.id) ? (
              <Pressable
                style={styles.quickRow}
                onPress={() => {
                  const albumId = track.album!.id;
                  close();
                  closePlayerModal();
                  navigateToSharedEntity({ type: "album", id: albumId });
                }}
              >
                <Ionicons name="disc-outline" size={22} color={c.textPrimary} />
                <Text style={[styles.quickText, { color: c.textPrimary }]}>
                  Ir al álbum
                </Text>
              </Pressable>
            ) : null}

            <Pressable
              style={styles.quickRow}
              disabled={isDownloading}
              onPress={() => {
                const target = track;
                if (isOffline) {
                  removeOfflineTrack(target.id);
                  close();
                  return;
                }
                close();
                void (async () => {
                  const ok = await downloadTrack(target);
                  if (!ok) {
                    const reason = useOfflineStore.getState().lastError;
                    Alert.alert(
                      "Sin descargar",
                      reason
                        ? `${reason}\n\n¿Deseas intentar con datos móviles?`
                        : "Puede que «Solo en Wi-Fi» esté activo o no haya conexión. ¿Deseas intentar con datos móviles?",
                      [
                        { text: "Cancelar", style: "cancel" },
                        {
                          text: "Usar datos",
                          onPress: () => {
                            void downloadTrack(target, { allowCellular: true }).then((retryOk) => {
                              if (!retryOk) {
                                Alert.alert(
                                  "Error de descarga",
                                  useOfflineStore.getState().lastError ||
                                    "No se pudo guardar la canción en caché offline.",
                                );
                              }
                            });
                          },
                        },
                      ],
                    );
                  }
                })();
              }}
            >
              {isDownloading ? (
                <ActivityIndicator size="small" color={c.accentPrimary} />
              ) : (
                <Ionicons
                  name={isOffline ? "cloud-done" : "cloud-download-outline"}
                  size={22}
                  color={isOffline ? c.accentPrimary : c.textPrimary}
                />
              )}
              <Text
                style={[
                  styles.quickText,
                  { color: isOffline ? c.accentPrimary : c.textPrimary },
                ]}
              >
                {isDownloading
                  ? "Guardando en caché offline…"
                  : isOffline
                    ? "Quitar del caché offline"
                    : "Guardar para escuchar offline"}
              </Text>
            </Pressable>

            <Pressable
              style={styles.quickRow}
              onPress={() => {
                const url = `spoplayer://track?id=${encodeURIComponent(track.id)}`;
                const ytUrl = `https://music.youtube.com/watch?v=${encodeURIComponent(track.id)}`;
                void Share.share({
                  title: track.title,
                  message: `${track.title} — ${formatArtists(track.artists)}\n${ytUrl}\n${url}`,
                }).catch(() => {});
                close();
              }}
            >
              <Ionicons name="share-social-outline" size={22} color={c.textPrimary} />
              <Text style={[styles.quickText, { color: c.textPrimary }]}>
                Compartir canción
              </Text>
            </Pressable>

            {onRemove ? (
              <Pressable
                style={styles.quickRow}
                onPress={() => {
                  const action = onRemove;
                  close();
                  action();
                }}
              >
                <Ionicons name="trash-outline" size={22} color={c.accentDanger} />
                <Text style={[styles.quickText, { color: c.accentDanger }]}>
                  {removeLabel || "Quitar de esta playlist"}
                </Text>
              </Pressable>
            ) : null}
          </View>

          <View style={[styles.divider, { backgroundColor: c.borderPrimary }]} />
          <Text style={[styles.sectionLabel, { color: c.textSecondary }]}>
            Agregar a una playlist
          </Text>

          {user ? (
            <>
              <View style={styles.createRow}>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: c.bgElevated,
                      borderColor: c.borderPrimary,
                      color: c.textPrimary,
                    },
                  ]}
                  placeholder="Nueva playlist..."
                  placeholderTextColor={c.textTertiary}
                  value={newTitle}
                  onChangeText={setNewTitle}
                />
                <Pressable
                  style={[
                    styles.createBtn,
                    { backgroundColor: c.accentPrimary },
                    !newTitle.trim() && { opacity: 0.4 },
                  ]}
                  disabled={!newTitle.trim() || busyId === "create"}
                  onPress={handleCreateAndAdd}
                >
                  {busyId === "create" ? (
                    <ActivityIndicator size="small" color={c.btnPrimaryText} />
                  ) : (
                    <Ionicons name="add" size={20} color={c.btnPrimaryText} />
                  )}
                </Pressable>
              </View>

              <FlatList
                data={playlists}
                keyExtractor={(item) => item.id}
                style={{ maxHeight: 220 }}
                ListEmptyComponent={
                  <Text style={[styles.empty, { color: c.textTertiary }]}>
                    Aún no tienes playlists. Crea una arriba.
                  </Text>
                }
                renderItem={({ item }) => (
                  <Pressable
                    style={styles.playlistRow}
                    disabled={busyId !== null}
                    onPress={() => handleAdd(item.id, item.title)}
                  >
                    <View
                      style={[
                        styles.playlistIcon,
                        { backgroundColor: c.bgToolboxActive },
                      ]}
                    >
                      <Ionicons name="musical-notes" size={18} color={c.accentPrimary} />
                    </View>
                    <Text
                      style={[styles.playlistTitle, { color: c.textPrimary }]}
                      numberOfLines={1}
                    >
                      {item.title}
                    </Text>
                    {busyId === item.id ? (
                      <ActivityIndicator size="small" color={c.accentPrimary} />
                    ) : (
                      <Ionicons
                        name="add-circle-outline"
                        size={22}
                        color={c.textSecondary}
                      />
                    )}
                  </Pressable>
                )}
              />
            </>
          ) : (
            <Text style={[styles.empty, { color: c.textTertiary }]}>
              Inicia sesión con tu cuenta de SpoPlayer para sincronizar tus playlists.
            </Text>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    justifyContent: "flex-end",
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: spacing.lg,
    paddingBottom: 32,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    marginBottom: 14,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 12,
  },
  trackTitle: {
    fontSize: 16,
    fontWeight: "700",
  },
  trackArtist: {
    fontSize: 13,
    marginTop: 2,
  },
  quickActions: {
    gap: 2,
  },
  quickRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
  },
  quickText: {
    fontSize: 15,
    fontWeight: "500",
  },
  divider: {
    height: 1,
    marginVertical: 12,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  createRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 12,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: radii.xl,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
  },
  createBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.xl,
    alignItems: "center",
    justifyContent: "center",
  },
  playlistRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
  },
  playlistIcon: {
    width: 40,
    height: 40,
    borderRadius: radii.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  playlistTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: "600",
  },
  empty: {
    fontSize: 13.5,
    textAlign: "center",
    paddingVertical: 20,
  },
});
