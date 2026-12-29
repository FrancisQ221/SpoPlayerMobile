import React, { useEffect, useState } from "react";
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import Ionicons from "@expo/vector-icons/Ionicons";
import { getListBottomPadding, radii, spacing } from "@/theme";
import { useAuthStore } from "@/store/authStore";
import { useLibraryStore } from "@/store/libraryStore";
import { useOfflineStore } from "@/store/offlineStore";
import { usePlayerStore } from "@/store/playerStore";
import { useStatsStore } from "@/store/statsStore";
import { useThemeColors } from "@/store/settingsStore";
import { SUPABASE_URL } from "@/services/supabase";
import { EditProfileModal } from "@/components/EditProfileModal";
import { ThemeBackground } from "@/components/ThemeBackground";
import type { ProfileNavigationProp } from "@/navigation/types";

export function ProfileScreen() {
  const c = useThemeColors();
  const navigation = useNavigation<ProfileNavigationProp>();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const likesCount = useLibraryStore((s) => s.likes.length);
  const playlistsCount = useLibraryStore((s) => s.playlists.length);
  const offlineCount = useOfflineStore((s) => s.entryCount);
  const pendingSyncCount = useLibraryStore((s) => s.pendingSyncCount);
  const playsCount = useStatsStore((s) => s.records.length);
  const currentTrack = usePlayerStore((s) => s.currentTrack);

  const [serverOk, setServerOk] = useState<boolean | null>(null);
  const [editVisible, setEditVisible] = useState(false);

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
              accessibilityRole="button"
              accessibilityLabel="Abrir ajustes"
            >
              <Ionicons name="settings-outline" size={20} color={c.textPrimary} />
            </Pressable>
          </View>

          {/* Hero card with custom Banner, Avatar & Bio (matches PC) */}
          <View
            style={[
              styles.heroCard,
              { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
            ]}
          >
            <View style={styles.bannerArea}>
              {user?.bannerUrl ? (
                <Image
                  source={{ uri: user.bannerUrl }}
                  style={styles.bannerImg}
                  resizeMode="cover"
                />
              ) : (
                <LinearGradient
                  colors={[c.gradientTop, c.bgCanvas]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.bannerImg}
                />
              )}
              <LinearGradient
                colors={["rgba(0,0,0,0.08)", "rgba(10,12,14,0.82)"]}
                style={styles.bannerImg}
              />

              {user ? (
                <Pressable
                  style={[
                    styles.editBannerBtn,
                    { backgroundColor: "rgba(0,0,0,0.55)", borderColor: "rgba(255,255,255,0.22)" },
                  ]}
                  onPress={() => setEditVisible(true)}
                >
                  <Ionicons name="camera-outline" size={14} color="#FFFFFF" />
                  <Text style={styles.editBannerText}>Personalizar</Text>
                </Pressable>
              ) : null}
            </View>

            <View style={styles.heroBody}>
              <View style={styles.avatarRow}>
                <Pressable
                  disabled={!user}
                  onPress={() => setEditVisible(true)}
                  style={[
                    styles.avatarRing,
                    { borderColor: c.accentPrimary, backgroundColor: c.bgElevated },
                  ]}
                >
                  {user?.avatarUrl ? (
                    <Image source={{ uri: user.avatarUrl }} style={styles.avatarImg} />
                  ) : (
                    <Ionicons name="person" size={34} color={c.accentPrimary} />
                  )}
                </Pressable>

                <View style={{ flex: 1, paddingTop: 22 }}>
                  <Text style={[styles.name, { color: c.textPrimary }]} numberOfLines={1}>
                    {user ? user.displayName : "Modo invitado"}
                  </Text>
                  <Text style={[styles.handle, { color: c.accentPrimary }]} numberOfLines={1}>
                    {user ? `@${user.username}` : "Sin sesión sincronizada"}
                  </Text>
                </View>
              </View>

              <Text style={[styles.bio, { color: c.textSecondary }]}>
                {user?.bio || "Disfrutando de la mejor música en SpoPlayer."}
              </Text>

              {user?.email ? (
                <Text style={[styles.email, { color: c.textTertiary }]}>
                  {user.email}
                </Text>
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
                    {offlineCount}
                  </Text>
                  <Text style={[styles.statLabel, { color: c.textSecondary }]}>
                    Offline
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
          </View>

          {/* Quick Navigation */}
          <View
            style={[
              styles.card,
              { backgroundColor: c.bgSurface, borderColor: c.borderPrimary, gap: 4 },
            ]}
          >
            <Pressable style={styles.menuRow} onPress={() => navigation.navigate("Stats")}>
              <Ionicons name="stats-chart" size={20} color={c.accentPrimary} />
              <Text style={[styles.menuLabel, { color: c.textPrimary }]}>
                Cápsula Musical
              </Text>
              <Ionicons name="chevron-forward" size={18} color={c.textTertiary} />
            </Pressable>
            <Pressable
              style={styles.menuRow}
              onPress={() => navigation.navigate("Settings")}
            >
              <Ionicons name="settings-outline" size={20} color={c.accentPrimary} />
              <Text style={[styles.menuLabel, { color: c.textPrimary }]}>
                Todos los ajustes
              </Text>
              <Ionicons name="chevron-forward" size={18} color={c.textTertiary} />
            </Pressable>
            <Pressable
              style={styles.menuRow}
              onPress={() => navigation.navigate("Settings", { initialTab: "appearance" })}
            >
              <Ionicons name="color-palette-outline" size={20} color={c.accentPrimary} />
              <Text style={[styles.menuLabel, { color: c.textPrimary }]}>
                Temas, wallpapers y widgets
              </Text>
              <Ionicons name="chevron-forward" size={18} color={c.textTertiary} />
            </Pressable>
            <Pressable
              style={styles.menuRow}
              onPress={() => navigation.navigate("Settings", { initialTab: "library" })}
            >
              <Ionicons name="cloud-done-outline" size={20} color={c.accentPrimary} />
              <Text style={[styles.menuLabel, { color: c.textPrimary }]}>
                Caché offline y respaldo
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
                      serverOk === false ? "rgba(255,92,92,0.16)" : c.bgToolboxActive,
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

        {editVisible ? (
          <EditProfileModal visible onClose={() => setEditVisible(false)} />
        ) : null}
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
  heroCard: {
    borderRadius: 22,
    borderWidth: 1,
    overflow: "hidden",
  },
  bannerArea: {
    height: 112,
    width: "100%",
    position: "relative",
    justifyContent: "flex-start",
    alignItems: "flex-end",
    padding: 12,
  },
  bannerImg: {
    ...StyleSheet.absoluteFill,
    width: "100%",
    height: "100%",
  },
  editBannerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  editBannerText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  heroBody: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    gap: 10,
    marginTop: -36,
  },
  avatarRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 12,
  },
  avatarRing: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 3,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImg: {
    width: "100%",
    height: "100%",
  },
  name: {
    fontSize: 20,
    fontWeight: "800",
  },
  handle: {
    fontSize: 13,
    fontWeight: "700",
  },
  bio: {
    fontSize: 13,
    lineHeight: 18,
  },
  email: {
    fontSize: 11.5,
  },
  statsRow: {
    flexDirection: "row",
    borderRadius: radii.xl,
    paddingVertical: 12,
    marginTop: 2,
  },
  statBox: {
    flex: 1,
    alignItems: "center",
  },
  statValue: {
    fontSize: 18,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  statLabel: {
    fontSize: 11,
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    marginVertical: 4,
  },
  card: {
    borderRadius: 20,
    padding: spacing.lg,
    borderWidth: 1,
    gap: 12,
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 11,
  },
  menuLabel: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: "600",
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cardTitle: {
    fontSize: 15.5,
    fontWeight: "800",
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  serverHost: {
    fontSize: 12,
    fontFamily: "monospace",
  },
  serverNote: {
    fontSize: 11.5,
  },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  logoutText: {
    fontSize: 14.5,
    fontWeight: "800",
  },
});
