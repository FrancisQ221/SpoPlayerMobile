import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { getListBottomPadding, radii, spacing } from "@/theme";
import { useAuthStore } from "@/store/authStore";
import { useLibraryStore } from "@/store/libraryStore";
import { usePlayerStore } from "@/store/playerStore";
import { useSettingsStore, useThemeColors } from "@/store/settingsStore";
import { EmptyState } from "@/components/EmptyState";
import { ImportPlaylistModal } from "@/components/ImportPlaylistModal";
import { ThemeBackground } from "@/components/ThemeBackground";
import type { LibraryNavigationProp } from "@/navigation/types";
import type { UserPlaylist } from "@/types/models";

export function LibraryScreen() {
  const c = useThemeColors();
  const navigation = useNavigation<LibraryNavigationProp>();
  const user = useAuthStore((s) => s.user);
  const likes = useLibraryStore((s) => s.likes);
  const playlists = useLibraryStore((s) => s.playlists);
  const refresh = useLibraryStore((s) => s.refresh);
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);
  const updatePlaylist = useLibraryStore((s) => s.updatePlaylist);
  const deletePlaylist = useLibraryStore((s) => s.deletePlaylist);
  const currentTrack = usePlayerStore((s) => s.currentTrack);

  const hiddenPlaylistIds = useSettingsStore((s) => s.hiddenPlaylistIds);
  const showHiddenInLibrary = useSettingsStore((s) => s.showHiddenInLibrary);
  const toggleHiddenPlaylist = useSettingsStore((s) => s.toggleHiddenPlaylist);

  const [refreshing, setRefreshing] = useState(false);
  const [createVisible, setCreateVisible] = useState(false);
  const [importVisible, setImportVisible] = useState(false);
  const [query, setQuery] = useState("");
  const [editingPlaylist, setEditingPlaylist] = useState<UserPlaylist | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  useEffect(() => {
    void refresh();
  }, [user?.id, refresh]);

  const visiblePlaylists = useMemo(() => {
    const q = query.trim().toLowerCase();
    return playlists.filter((pl) => {
      if (!showHiddenInLibrary && hiddenPlaylistIds.includes(pl.id)) return false;
      if (!q) return true;
      return (
        pl.title.toLowerCase().includes(q) ||
        (pl.description || "").toLowerCase().includes(q)
      );
    });
  }, [playlists, hiddenPlaylistIds, showHiddenInLibrary, query]);

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  const handleCreate = async () => {
    if (!title.trim()) return;
    try {
      const pl = await createPlaylist(title.trim(), description.trim() || undefined);
      setTitle("");
      setDescription("");
      setCreateVisible(false);
      navigation.navigate("Playlist", { kind: "user", id: pl.id, title: pl.title });
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "No se pudo crear la playlist.",
      );
    }
  };

  const handleSaveEdit = async () => {
    if (!editingPlaylist || !editTitle.trim()) return;
    try {
      await updatePlaylist(editingPlaylist.id, {
        title: editTitle.trim(),
        description: editDescription.trim() || null,
      });
      setEditingPlaylist(null);
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "No se pudo editar la playlist.",
      );
    }
  };

  const openPlaylistActions = (pl: UserPlaylist) => {
    const isHidden = hiddenPlaylistIds.includes(pl.id);
    Alert.alert(pl.title, "¿Qué deseas hacer con esta playlist?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Editar nombre / descripción",
        onPress: () => {
          setEditingPlaylist(pl);
          setEditTitle(pl.title);
          setEditDescription(pl.description || "");
        },
      },
      {
        text: isHidden ? "Mostrar en Biblioteca" : "Ocultar de Inicio",
        onPress: () => toggleHiddenPlaylist(pl.id),
      },
      {
        text: "Eliminar",
        style: "destructive",
        onPress: () =>
          Alert.alert("Eliminar playlist", `¿Seguro que quieres eliminar "${pl.title}"?`, [
            { text: "Cancelar", style: "cancel" },
            {
              text: "Eliminar",
              style: "destructive",
              onPress: () => void deletePlaylist(pl.id),
            },
          ]),
      },
    ]);
  };

  const bottomPadding = getListBottomPadding(Boolean(currentTrack));

  return (
    <ThemeBackground variant="subtle">
      <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: c.textPrimary }]}>Biblioteca</Text>
          {user ? (
            <Text style={[styles.countSub, { color: c.textSecondary }]}>
              {playlists.length} playlist{playlists.length === 1 ? "" : "s"} · {likes.length} favoritos
            </Text>
          ) : null}
        </View>
        {user ? (
          <View style={styles.headerActions}>
            <Pressable
              style={({ pressed }) => [
                styles.importBtn,
                {
                  backgroundColor: c.bgElevated,
                  borderColor: c.borderPrimary,
                },
                pressed && { opacity: 0.8 },
              ]}
              onPress={() => setImportVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Importar playlist desde otra app"
            >
              <Ionicons
                name="cloud-download-outline"
                size={19}
                color={c.accentPrimary}
              />
            </Pressable>
            <Pressable
              style={({ pressed }) => [
                styles.addBtn,
                { backgroundColor: c.accentPrimary },
                pressed && { opacity: 0.85 },
              ]}
              onPress={() => setCreateVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Crear nueva playlist"
            >
              <Ionicons name="add" size={22} color={c.btnPrimaryText} />
            </Pressable>
          </View>
        ) : null}
      </View>

      {!user ? (
        <EmptyState
          icon="cloud-outline"
          title="Sincroniza tu biblioteca"
          subtitle="Inicia sesión con tu misma cuenta de SpoPlayer para ver tus favoritos y playlists de escritorio."
          actionLabel="Iniciar sesión"
          onAction={() => void useAuthStore.getState().logout()}
        />
      ) : (
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: spacing.lg,
            paddingBottom: bottomPadding,
            gap: 8,
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={c.accentPrimary}
            />
          }
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {playlists.length > 0 ? (
            <View
              style={[
                styles.searchRow,
                { backgroundColor: c.bgElevated, borderColor: c.borderPrimary },
              ]}
            >
              <Ionicons name="search-outline" size={16} color={c.textTertiary} />
              <TextInput
                style={[styles.searchInput, { color: c.textPrimary }]}
                placeholder="Filtrar playlists..."
                placeholderTextColor={c.textTertiary}
                value={query}
                onChangeText={setQuery}
              />
              {query ? (
                <Pressable onPress={() => setQuery("")} hitSlop={8}>
                  <Ionicons name="close-circle" size={16} color={c.textTertiary} />
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {/* Favoritos */}
          <Pressable
            style={({ pressed }) => [
              styles.row,
              {
                backgroundColor: c.bgSurface,
                borderColor: c.borderPrimary,
              },
              pressed && { backgroundColor: c.bgElevated },
            ]}
            onPress={() => navigation.navigate("Playlist", { kind: "likes" })}
          >
            <LinearGradient
              colors={[c.accentPrimary, c.gradientTop]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.cover}
            >
              <Ionicons name="heart" size={23} color={c.btnPrimaryText} />
            </LinearGradient>
            <View style={styles.info}>
              <Text style={[styles.rowTitle, { color: c.textPrimary }]}>
                Tus Me Gusta
              </Text>
              <Text style={[styles.rowSub, { color: c.textSecondary }]}>
                Playlist · {likes.length} canciones
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={c.textTertiary} />
          </Pressable>

          {/* User playlists */}
          {visiblePlaylists.map((pl) => {
            const isHidden = hiddenPlaylistIds.includes(pl.id);
            return (
              <Pressable
                key={pl.id}
                style={({ pressed }) => [
                  styles.row,
                  {
                    backgroundColor: c.bgSurface,
                    borderColor: c.borderPrimary,
                    opacity: isHidden ? 0.65 : 1,
                  },
                  pressed && { backgroundColor: c.bgElevated },
                ]}
                onPress={() =>
                  navigation.navigate("Playlist", {
                    kind: "user",
                    id: pl.id,
                    title: pl.title,
                  })
                }
                onLongPress={() => openPlaylistActions(pl)}
              >
                <View
                  style={[
                    styles.cover,
                    {
                      backgroundColor: c.bgToolboxActive,
                      borderWidth: 1,
                      borderColor: c.borderAccentSoft,
                    },
                  ]}
                >
                  <Ionicons
                    name={isHidden ? "eye-off-outline" : "musical-notes"}
                    size={22}
                    color={c.accentPrimary}
                  />
                </View>
                <View style={styles.info}>
                  <Text
                    style={[styles.rowTitle, { color: c.textPrimary }]}
                    numberOfLines={1}
                  >
                    {pl.title}
                  </Text>
                  <Text
                    style={[styles.rowSub, { color: c.textSecondary }]}
                    numberOfLines={1}
                  >
                    {isHidden
                      ? "Oculta"
                      : pl.description || (pl.isPublic ? "Pública" : "Privada")}
                  </Text>
                </View>
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    openPlaylistActions(pl);
                  }}
                  hitSlop={8}
                  style={styles.moreBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Opciones de playlist"
                >
                  <Ionicons
                    name="ellipsis-vertical"
                    size={18}
                    color={c.textTertiary}
                  />
                </Pressable>
              </Pressable>
            );
          })}

          {visiblePlaylists.length === 0 ? (
            <Text style={[styles.hint, { color: c.textTertiary }]}>
              Toca el botón + arriba para crear una playlist sincronizada con Supabase.
            </Text>
          ) : null}
        </ScrollView>
      )}

      <Modal
        visible={createVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setCreateVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setCreateVisible(false)}
          />
          <View
            style={[
              styles.modalCard,
              { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
            ]}
          >
            <Text style={[styles.modalTitle, { color: c.textPrimary }]}>
              Nueva playlist
            </Text>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: c.bgElevated,
                  borderColor: c.borderPrimary,
                  color: c.textPrimary,
                },
              ]}
              placeholder="Nombre de la playlist"
              placeholderTextColor={c.textTertiary}
              value={title}
              onChangeText={setTitle}
              autoFocus
            />
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: c.bgElevated,
                  borderColor: c.borderPrimary,
                  color: c.textPrimary,
                },
              ]}
              placeholder="Descripción (opcional)"
              placeholderTextColor={c.textTertiary}
              value={description}
              onChangeText={setDescription}
            />
            <View style={styles.modalActions}>
              <Pressable
                style={styles.cancelBtn}
                onPress={() => setCreateVisible(false)}
              >
                <Text style={[styles.cancelText, { color: c.textSecondary }]}>
                  Cancelar
                </Text>
              </Pressable>
              <Pressable
                style={[
                  styles.saveBtn,
                  { backgroundColor: c.accentPrimary },
                  !title.trim() && { opacity: 0.45 },
                ]}
                disabled={!title.trim()}
                onPress={handleCreate}
              >
                <Text style={[styles.saveText, { color: c.btnPrimaryText }]}>
                  Crear
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      <ImportPlaylistModal
        visible={importVisible}
        onClose={() => setImportVisible(false)}
        onImported={(pl) =>
          navigation.navigate("Playlist", {
            kind: "user",
            id: pl.id,
            title: pl.title,
          })
        }
      />

      <Modal
        visible={Boolean(editingPlaylist)}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingPlaylist(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setEditingPlaylist(null)}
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
                styles.input,
                {
                  backgroundColor: c.bgElevated,
                  borderColor: c.borderPrimary,
                  color: c.textPrimary,
                },
              ]}
              placeholder="Nombre de la playlist"
              placeholderTextColor={c.textTertiary}
              value={editTitle}
              onChangeText={setEditTitle}
              autoFocus
            />
            <TextInput
              style={[
                styles.input,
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
                style={styles.cancelBtn}
                onPress={() => setEditingPlaylist(null)}
              >
                <Text style={[styles.cancelText, { color: c.textSecondary }]}>
                  Cancelar
                </Text>
              </Pressable>
              <Pressable
                style={[
                  styles.saveBtn,
                  { backgroundColor: c.accentPrimary },
                  !editTitle.trim() && { opacity: 0.45 },
                ]}
                disabled={!editTitle.trim()}
                onPress={() => void handleSaveEdit()}
              >
                <Text style={[styles.saveText, { color: c.btnPrimaryText }]}>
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
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingTop: 10,
    paddingBottom: 14,
  },
  title: {
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  countSub: {
    fontSize: 12.5,
    fontWeight: "600",
    marginTop: 2,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  importBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: radii.xl,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginBottom: 4,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    paddingVertical: 2,
  },
  addBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    borderRadius: radii.xxl,
    borderWidth: 1,
  },
  cover: {
    width: 52,
    height: 52,
    borderRadius: radii.xl,
    alignItems: "center",
    justifyContent: "center",
  },
  info: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontSize: 15.5,
    fontWeight: "700",
  },
  rowSub: {
    fontSize: 12.5,
  },
  moreBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  hint: {
    fontSize: 12.5,
    textAlign: "center",
    marginTop: 18,
    paddingHorizontal: spacing.lg,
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
    marginBottom: 2,
  },
  input: {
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
    marginTop: 6,
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  cancelText: {
    fontSize: 14,
    fontWeight: "600",
  },
  saveBtn: {
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: radii.pill,
  },
  saveText: {
    fontSize: 14,
    fontWeight: "800",
  },
});
