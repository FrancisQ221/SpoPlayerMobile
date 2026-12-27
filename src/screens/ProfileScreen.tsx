import React, { useEffect, useState } from "react";
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { getListBottomPadding, radii, spacing } from "@/theme";
import { useAuthStore } from "@/store/authStore";
import { useLibraryStore } from "@/store/libraryStore";
import { usePlayerStore } from "@/store/playerStore";
import { useStatsStore } from "@/store/statsStore";
import { useThemeColors } from "@/store/settingsStore";
import { SUPABASE_URL } from "@/services/supabase";
import { ThemeBackground } from "@/components/ThemeBackground";
import type { ProfileNavigationProp } from "@/navigation/types";

export function ProfileScreen() {
  const c = useThemeColors();
  const navigation = useNavigation<ProfileNavigationProp>();
  const user = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const logout = useAuthStore((s) => s.logout);
  const likesCount = useLibraryStore((s) => s.likes.length);
  const playlistsCount = useLibraryStore((s) => s.playlists.length);
  const pendingSyncCount = useLibraryStore((s) => s.pendingSyncCount);
  const playsCount = useStatsStore((s) => s.records.length);
  const currentTrack = usePlayerStore((s) => s.currentTrack);

  const [serverOk, setServerOk] = useState<boolean | null>(null);
  const [editVisible, setEditVisible] = useState(false);
  const [editDisplayName, setEditDisplayName] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [editBio, setEditBio] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`${SUPABASE_URL}/auth/v1/health`)
      .then((res) => {
        if (active) setServerOk(res.ok || res.status === 401);
      })
      .catch(() => {
        if (active) setServerOk(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const openEdit = () => {
    setEditDisplayName(user?.displayName || "");
    setEditUsername(user?.username || "");
    setEditBio(user?.bio || "");
    setEditVisible(true);
  };

  const handleSaveProfile = async () => {
    if (!editDisplayName.trim() || !editUsername.trim()) {
      Alert.alert("Campos requeridos", "Ingresa nombre visible y usuario.");
      return;
    }
    setSaving(true);
    try {
      await updateProfile({
        displayName: editDisplayName.trim(),
        username: editUsername.trim().toLowerCase(),
        bio: editBio.trim() || null,
      });
      setEditVisible(false);
    } catch (err) {
      Alert.alert("Error", err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = () => {
    Alert.alert("Cerrar sesión", "¿Deseas salir de tu cuenta de SpoPlayer?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Salir",
        style: "destructive",
        onPress: () => {
          void logout();
        },
      },
    ]);
  };

  return (
    <ThemeBackground variant="subtle">
      <SafeAreaView style={styles.container} edges={["top"]}>
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: getListBottomPadding(Boolean(currentTrack)),
          gap: 14,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <Text style={[styles.headerTitle, { color: c.textPrimary }]}>Perfil</Text>
          <Pressable
            style={[styles.iconCircle, { backgroundColor: c.bgElevated }]}
            onPress={() => navigation.navigate("Settings")}
          >
            <Ionicons name="settings-outline" size={20} color={c.textPrimary} />
          </Pressable>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
          ]}
        >
          <View style={styles.avatarWrap}>
            {user?.avatarUrl ? (
              <Image source={{ uri: user.avatarUrl }} style={styles.avatar} />
            ) : (
              <View
                style={[
                  styles.avatar,
                  styles.avatarFallback,
                  {
                    backgroundColor: c.bgToolboxActive,
                    borderColor: c.borderAccentSoft,
                  },
                ]}
              >
                <Ionicons name="person" size={34} color={c.accentPrimary} />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={[styles.name, { color: c.textPrimary }]}>
                {user ? user.displayName : "Modo invitado"}
              </Text>
              <Text style={[styles.handle, { color: c.accentPrimary }]}>
                {user ? `@${user.username}` : "Sin sesión sincronizada"}
              </Text>
              {user?.email ? (
                <Text style={[styles.email, { color: c.textTertiary }]}>
                  {user.email}
                </Text>
              ) : null}
            </View>
            {user ? (
              <Pressable
                onPress={openEdit}
                style={[styles.editBtn, { backgroundColor: c.bgElevated }]}
              >
                <Ionicons name="pencil" size={16} color={c.textPrimary} />
              </Pressable>
            ) : null}
          </View>

          {user?.bio ? (
            <Text style={[styles.bio, { color: c.textSecondary }]}>{user.bio}</Text>
          ) : null}

          <View style={[styles.statsRow, { backgroundColor: c.bgElevated }]}>
            <View style={styles.statBox}>
              <Text style={[styles.statValue, { color: c.textPrimary }]}>
                {likesCount}
              </Text>
              <Text style={[styles.statLabel, { color: c.textSecondary }]}>
                Favoritos
              </Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: c.borderPrimary }]} />
            <View style={styles.statBox}>
              <Text style={[styles.statValue, { color: c.textPrimary }]}>
                {playlistsCount}
              </Text>
              <Text style={[styles.statLabel, { color: c.textSecondary }]}>
                Playlists
              </Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: c.borderPrimary }]} />
            <View style={styles.statBox}>
              <Text style={[styles.statValue, { color: c.textPrimary }]}>
                {playsCount}
              </Text>
              <Text style={[styles.statLabel, { color: c.textSecondary }]}>
                Plays
              </Text>
            </View>
          </View>
        </View>

        {/* Quick Navigation */}
        <View
          style={[
            styles.card,
            { backgroundColor: c.bgSurface, borderColor: c.borderPrimary, gap: 4 },
          ]}
        >
          <Pressable
            style={styles.menuRow}
            onPress={() => navigation.navigate("Stats")}
          >
            <Ionicons name="stats-chart" size={20} color={c.accentPrimary} />
            <Text style={[styles.menuLabel, { color: c.textPrimary }]}>
              Cápsula Musical
            </Text>
            <Ionicons name="chevron-forward" size={18} color={c.textTertiary} />
          </Pressable>
          <Pressable
            style={styles.menuRow}
            onPress={() => navigation.navigate("Settings", { initialTab: "playback" })}
          >
            <Ionicons name="musical-notes-outline" size={20} color={c.accentPrimary} />
            <Text style={[styles.menuLabel, { color: c.textPrimary }]}>
              Calidad de audio y reproducción
            </Text>
            <Ionicons name="chevron-forward" size={18} color={c.textTertiary} />
          </Pressable>
          <Pressable
            style={styles.menuRow}
            onPress={() => navigation.navigate("Settings", { initialTab: "appearance" })}
          >
            <Ionicons name="color-palette-outline" size={20} color={c.accentPrimary} />
            <Text style={[styles.menuLabel, { color: c.textPrimary }]}>
              Temas y apariencia
            </Text>
            <Ionicons name="chevron-forward" size={18} color={c.textTertiary} />
          </Pressable>
          <Pressable
            style={styles.menuRow}
            onPress={() => navigation.navigate("Settings", { initialTab: "lastfm" })}
          >
            <Ionicons name="radio-outline" size={20} color={c.accentPrimary} />
            <Text style={[styles.menuLabel, { color: c.textPrimary }]}>
              Last.fm Scrobbling
            </Text>
            <Ionicons name="chevron-forward" size={18} color={c.textTertiary} />
          </Pressable>
        </View>

        {/* Server sync card */}
        <View
          style={[
            styles.card,
            { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
          ]}
        >
          <View style={styles.rowBetween}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Ionicons name="server-outline" size={20} color={c.accentPrimary} />
              <Text style={[styles.cardTitle, { color: c.textPrimary }]}>
                Servidor compartido
              </Text>
            </View>
            <View
              style={[
                styles.statusPill,
                {
                  backgroundColor:
                    serverOk === false
                      ? "rgba(255,92,92,0.16)"
                      : c.bgToolboxActive,
                },
              ]}
            >
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor:
                      serverOk === false ? c.accentDanger : c.accentPrimary,
                  },
                ]}
              />
              <Text
                style={[
                  styles.statusText,
                  {
                    color: serverOk === false ? c.accentDanger : c.accentPrimary,
                  },
                ]}
              >
                {serverOk === null ? "Verificando" : serverOk ? "Conectado" : "Offline"}
              </Text>
            </View>
          </View>
          <Text style={[styles.serverHost, { color: c.textSecondary }]} numberOfLines={1}>
            {SUPABASE_URL}
          </Text>
          {pendingSyncCount > 0 ? (
            <Text style={{ color: c.accentWarning, fontSize: 12.5, fontWeight: "600" }}>
              {pendingSyncCount} cambio(s) pendiente(s) de sincronizar
            </Text>
          ) : null}
          <Text style={[styles.serverNote, { color: c.textTertiary }]}>
            SpoPlayer Mobile v0.1.55 · Sincronizado en tiempo real con escritorio.
          </Text>
        </View>

        <Pressable
          style={[
            styles.logoutBtn,
            {
              backgroundColor: user ? c.bgElevated : c.btnPrimaryBg,
              borderColor: user ? c.borderPrimary : c.btnPrimaryBg,
            },
          ]}
          onPress={user ? handleLogout : () => void logout()}
        >
          <Ionicons
            name={user ? "log-out-outline" : "log-in-outline"}
            size={20}
            color={user ? c.accentDanger : c.btnPrimaryText}
          />
          <Text
            style={[
              styles.logoutText,
              { color: user ? c.accentDanger : c.btnPrimaryText },
            ]}
          >
            {user ? "Cerrar sesión" : "Iniciar sesión"}
          </Text>
        </Pressable>
      </ScrollView>

      {/* Edit Profile Modal */}
      <Modal
        visible={editVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setEditVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setEditVisible(false)}
        >
          <Pressable
            style={[
              styles.modalCard,
              { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
            ]}
            onPress={() => {}}
          >
            <Text style={[styles.modalTitle, { color: c.textPrimary }]}>
              Editar perfil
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
              placeholder="Nombre visible"
              placeholderTextColor={c.textTertiary}
              value={editDisplayName}
              onChangeText={setEditDisplayName}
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
              placeholder="Usuario"
              placeholderTextColor={c.textTertiary}
              autoCapitalize="none"
              value={editUsername}
              onChangeText={setEditUsername}
            />
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: c.bgElevated,
                  borderColor: c.borderPrimary,
                  color: c.textPrimary,
                  minHeight: 72,
                },
              ]}
              placeholder="Bio (opcional)"
              placeholderTextColor={c.textTertiary}
              multiline
              value={editBio}
              onChangeText={setEditBio}
            />
            <View style={styles.modalActions}>
              <Pressable onPress={() => setEditVisible(false)} style={{ padding: 10 }}>
                <Text style={{ color: c.textSecondary, fontWeight: "600" }}>
                  Cancelar
                </Text>
              </Pressable>
              <Pressable
                style={[styles.saveBtn, { backgroundColor: c.accentPrimary }]}
                disabled={saving}
                onPress={handleSaveProfile}
              >
                <Text style={{ color: c.btnPrimaryText, fontWeight: "800" }}>
                  {saving ? "Guardando..." : "Guardar"}
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
      </SafeAreaView>
    </ThemeBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 2,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    borderRadius: 20,
    padding: spacing.lg,
    borderWidth: 1,
    gap: 12,
  },
  avatarWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
  },
  avatarFallback: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  editBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  name: {
    fontSize: 19,
    fontWeight: "800",
  },
  handle: {
    fontSize: 13.5,
    fontWeight: "600",
  },
  email: {
    fontSize: 12,
    marginTop: 2,
  },
  bio: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  statsRow: {
    flexDirection: "row",
    borderRadius: radii.xl,
    paddingVertical: 12,
  },
  statBox: {
    flex: 1,
    alignItems: "center",
  },
  statValue: {
    fontSize: 20,
    fontWeight: "800",
  },
  statLabel: {
    fontSize: 12,
    marginTop: 2,
  },
  statDivider: {
    width: 1,
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 11,
  },
  menuLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: "600",
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cardTitle: {
    fontSize: 15.5,
    fontWeight: "700",
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  statusText: {
    fontSize: 12,
    fontWeight: "700",
  },
  serverHost: {
    fontSize: 12,
    fontFamily: "monospace",
  },
  serverNote: {
    fontSize: 12,
    lineHeight: 18,
  },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingVertical: 14,
  },
  logoutText: {
    fontSize: 15,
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
  input: {
    borderWidth: 1,
    borderRadius: radii.xl,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14.5,
  },
  modalActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 4,
  },
  saveBtn: {
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: radii.pill,
  },
});
