import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useShallow } from "zustand/react/shallow";
import { ACCENT_THEMES, getAccentTheme, getListBottomPadding, radii, spacing } from "@/theme";
import { useAuthStore } from "@/store/authStore";
import { useSettingsStore, useThemeColors } from "@/store/settingsStore";
import { usePlayerStore } from "@/store/playerStore";
import { useLibraryStore } from "@/store/libraryStore";
import { useSearchHistoryStore } from "@/store/searchHistoryStore";
import { useStatsStore } from "@/store/statsStore";
import { formatBytes, useOfflineStore } from "@/store/offlineStore";
import { pingInnertube } from "@/services/innertube";
import { clearLyricsCache, getLyricsCacheCount } from "@/services/lyrics";
import { useNetworkSnapshot } from "@/services/network";
import { applyWidgetStyle } from "@/services/widgetBridge";
import { SUPABASE_URL } from "@/services/supabase";
import { EditProfileModal } from "@/components/EditProfileModal";
import { ThemeBackground } from "@/components/ThemeBackground";
import type {
  SharedStackNavigationProp,
  SharedStackParamList,
} from "@/navigation/types";
import type {
  AppLanguage,
  AudioCodec,
  AudioQuality,
  DarkTonePreset,
  DataSaverMode,
  LyricsAlignPreset,
  LyricsSizePreset,
  LyricsViewMode,
  UiDensityPreset,
  WidgetStylePreset,
} from "@/types/models";

type SettingsTab =
  | "account"
  | "playback"
  | "lyrics"
  | "appearance"
  | "lastfm"
  | "library"
  | "about";

interface CategoryDef {
  id: SettingsTab;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  keywords: string;
}

const SETTINGS_GROUPS: { heading: string; items: CategoryDef[] }[] = [
  {
    heading: "Mi Cuenta",
    items: [
      {
        id: "account",
        title: "Cuenta & Perfil",
        subtitle: "Banner, foto de perfil, biografía, sesión y sincronización.",
        icon: "person-circle-outline",
        keywords: "cuenta perfil banner foto avatar bio biografia correo sesion supabase",
      },
    ],
  },
  {
    heading: "Reproducción & Sonido",
    items: [
      {
        id: "playback",
        title: "Audio, Datos & Wi-Fi",
        subtitle: "Calidad, ahorro de datos móviles, descargas solo en Wi-Fi y códec.",
        icon: "headset-outline",
        keywords: "audio calidad streaming aac opus radio autoplay velocidad slowed hapticos datos ahorro wifi movil internet prefetch miniaturas",
      },
      {
        id: "lyrics",
        title: "Letras & Karaoke",
        subtitle: "Estilo cinemático, tamaño, alineación y contraste.",
        icon: "text-outline",
        keywords: "letras lyrics karaoke cinematico tamano alineacion offset",
      },
      {
        id: "lastfm",
        title: "Last.fm Scrobbling",
        subtitle: "Envía 'Ahora suena' y scrobbles automáticos.",
        icon: "radio-outline",
        keywords: "lastfm scrobble scrobbles usuario session key",
      },
    ],
  },
  {
    heading: "Estilo & Apariencia",
    items: [
      {
        id: "appearance",
        title: "Temas, Wallpapers & Widgets",
        subtitle: "Colores de acento, fondo vertical, tono oscuro y widgets.",
        icon: "color-palette-outline",
        keywords: "tema temas colores wallpaper fondo oled densidad widgets tinte glass inicio",
      },
    ],
  },
  {
    heading: "Sistema & Almacenamiento",
    items: [
      {
        id: "library",
        title: "Biblioteca & Caché Offline",
        subtitle: "Caché privado sin MP3, playlists ocultas y respaldo JSON.",
        icon: "cloud-done-outline",
        keywords: "offline cache almacenamiento espacio respaldo backup json ocultas historial estadisticas",
      },
      {
        id: "about",
        title: "Sistema & Diagnóstico",
        subtitle: "Prueba de conexión con Supabase, YouTube Music y LRCLIB.",
        icon: "pulse-outline",
        keywords: "diagnostico conexion supabase youtube lrclib sistema version acerca code ia",
      },
    ],
  },
];

const ALL_CATEGORIES = SETTINGS_GROUPS.flatMap((g) => g.items);

export function SettingsScreen() {
  const c = useThemeColors();
  const navigation = useNavigation<SharedStackNavigationProp>();
  const route = useRoute<RouteProp<SharedStackParamList, "Settings">>();
  const user = useAuthStore((st) => st.user);
  const logout = useAuthStore((st) => st.logout);
  const currentTrack = usePlayerStore((st) => st.currentTrack);
  const likesCount = useLibraryStore((st) => st.likes.length);
  const playlistsCount = useLibraryStore((st) => st.playlists.length);

  const [activeTab, setActiveTab] = useState<SettingsTab | null>(
    route.params?.initialTab ?? null,
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [editProfileVisible, setEditProfileVisible] = useState(false);
  const [diagLoading, setDiagLoading] = useState(false);
  const [diagResult, setDiagResult] = useState<{
    supabase: string;
    innertube: string;
    lrclib: string;
  } | null>(null);

  const s = useSettingsStore(
    useShallow((st) => ({
      accentTheme: st.accentTheme,
      audioQuality: st.audioQuality,
      autoplaySimilar: st.autoplaySimilar,
      compactArtwork: st.compactArtwork,
      crossfadeSeconds: st.crossfadeSeconds,
      darkTone: st.darkTone,
      dataSaverMode: st.dataSaverMode,
      defaultPlaybackContext: st.defaultPlaybackContext,
      disconnectLastFm: st.disconnectLastFm,
      dynamicPlayerTint: st.dynamicPlayerTint,
      eqEnabled: st.eqEnabled,
      eqGains: st.eqGains,
      eqPreset: st.eqPreset,
      hapticsEnabled: st.hapticsEnabled,
      hiddenPlaylistIds: st.hiddenPlaylistIds,
      homeShowGlobalSections: st.homeShowGlobalSections,
      homeShowShowcase: st.homeShowShowcase,
      keepSpeedAcrossTracks: st.keepSpeedAcrossTracks,
      language: st.language,
      lastFmEnabled: st.lastFmEnabled,
      lastFmMessage: st.lastFmMessage,
      lastFmSessionKey: st.lastFmSessionKey,
      lastFmStatus: st.lastFmStatus,
      lastFmThreshold: st.lastFmThreshold,
      lastFmUsername: st.lastFmUsername,
      lowPowerVisuals: st.lowPowerVisuals,
      lyricsAlign: st.lyricsAlign,
      lyricsBlurInactive: st.lyricsBlurInactive,
      lyricsSize: st.lyricsSize,
      lyricsViewMode: st.lyricsViewMode,
      patch: st.patch,
      preferredCodec: st.preferredCodec,
      prefetchNextTrack: st.prefetchNextTrack,
      resetAll: st.resetAll,
      showHiddenInLibrary: st.showHiddenInLibrary,
      showWallpaper: st.showWallpaper,
      uiDensity: st.uiDensity,
      wallpaperOpacity: st.wallpaperOpacity,
      widgetStyle: st.widgetStyle,
      wifiOnlyDownloads: st.wifiOnlyDownloads,
    })),
  );
  const network = useNetworkSnapshot();
  const offlineCount = useOfflineStore((st) => st.entryCount);
  const offlineBytes = useOfflineStore((st) => st.totalBytes);
  const clearOfflineCache = useOfflineStore((st) => st.clearAll);

  const activeCategory = activeTab
    ? ALL_CATEGORIES.find((item) => item.id === activeTab) ?? null
    : null;

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return SETTINGS_GROUPS;
    return SETTINGS_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.keywords.includes(q),
      ),
    })).filter((g) => g.items.length > 0);
  }, [searchQuery]);

  const badgeFor = (id: SettingsTab): string => {
    switch (id) {
      case "account":
        return user ? `@${user.username}` : "Invitado";
      case "playback":
        return s.dataSaverMode === "always"
          ? "Ahorro ON"
          : `${s.audioQuality === "high" ? "Alta" : s.audioQuality === "standard" ? "Media" : "Baja"} · ${s.preferredCodec.toUpperCase()}`;
      case "lyrics":
        return s.lyricsViewMode === "cinematic" ? "Cinemático" : "Estándar";
      case "appearance":
        return getAccentTheme(s.accentTheme).name;
      case "lastfm":
        return s.lastFmEnabled ? "Activo" : "Off";
      case "library":
        return formatBytes(offlineBytes);
      case "about":
        return "v0.1.55";
    }
  };

  const runDiagnostics = async () => {
    setDiagLoading(true);
    const checkUrl = async (url: string) => {
      const start = Date.now();
      try {
        const res = await fetch(url);
        const ms = Date.now() - start;
        return res.ok || res.status === 401 ? `OK (${ms} ms)` : `HTTP ${res.status}`;
      } catch {
        return "Sin conexión";
      }
    };

    const [supa, yt, lrc] = await Promise.all([
      checkUrl(`${SUPABASE_URL}/auth/v1/health`),
      pingInnertube().then((r) => (r.ok ? `OK (${r.latencyMs} ms)` : "Error")),
      checkUrl("https://lrclib.net/api/search?q=test"),
    ]);

    setDiagResult({ supabase: supa, innertube: yt, lrclib: lrc });
    setDiagLoading(false);
  };

  const chipRow = <T extends string>(
    options: { key: T; label: string }[],
    value: T,
    onSelect: (v: T) => void,
  ) => (
    <View style={styles.chipsRow}>
      {options.map((opt) => {
        const active = opt.key === value;
        return (
          <Pressable
            key={opt.key}
            onPress={() => onSelect(opt.key)}
            style={[
              styles.chip,
              {
                backgroundColor: active ? c.accentPrimary : c.bgElevated,
                borderColor: active ? c.accentPrimary : c.borderPrimary,
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                { color: active ? c.btnPrimaryText : c.textPrimary },
              ]}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  const toggleRow = (
    title: string,
    subtitle: string,
    value: boolean,
    onValueChange: (v: boolean) => void,
  ) => (
    <View style={styles.switchRow}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, { color: c.textPrimary }]}>{title}</Text>
        <Text style={[styles.rowSub, { color: c.textSecondary }]}>{subtitle}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: c.borderSecondary, true: c.accentPrimary }}
      />
    </View>
  );

  const handleBack = () => {
    if (activeTab && !route.params?.initialTab) {
      setActiveTab(null);
      return;
    }
    if (activeTab && route.params?.initialTab) {
      navigation.goBack();
      return;
    }
    navigation.goBack();
  };

  return (
    <ThemeBackground variant="subtle">
      <SafeAreaView style={styles.container} edges={["top"]}>
        <View style={styles.topBar}>
          <Pressable
            onPress={handleBack}
            hitSlop={10}
            style={[styles.backBtn, { backgroundColor: c.bgElevated }]}
          >
            <Ionicons name="arrow-back" size={22} color={c.textPrimary} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: c.textPrimary }]} numberOfLines={1}>
            {activeCategory ? activeCategory.title : "Ajustes"}
          </Text>
          <View style={{ width: 38 }} />
        </View>

        <ScrollView
          contentContainerStyle={{
            padding: spacing.lg,
            paddingTop: 6,
            paddingBottom: getListBottomPadding(Boolean(currentTrack)),
            gap: 14,
          }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {!activeTab ? (
            <>
              {/* Profile Hero (PC-style) */}
              <Pressable
                onPress={() => (user ? setEditProfileVisible(true) : undefined)}
                style={[
                  styles.heroCard,
                  { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
                ]}
              >
                {user?.bannerUrl ? (
                  <Image
                    source={{ uri: user.bannerUrl }}
                    style={styles.heroBanner}
                    resizeMode="cover"
                  />
                ) : (
                  <LinearGradient
                    colors={[c.gradientTop, c.bgCanvas]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.heroBanner}
                  />
                )}
                <LinearGradient
                  colors={["rgba(0,0,0,0.12)", "rgba(10,12,14,0.88)"]}
                  style={styles.heroBanner}
                />

                <View style={styles.heroContent}>
                  <View
                    style={[
                      styles.heroAvatar,
                      { borderColor: c.accentPrimary, backgroundColor: c.bgElevated },
                    ]}
                  >
                    {user?.avatarUrl ? (
                      <Image source={{ uri: user.avatarUrl }} style={styles.heroAvatarImg} />
                    ) : (
                      <Ionicons name="person" size={26} color={c.accentPrimary} />
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.heroName} numberOfLines={1}>
                      {user ? user.displayName : "Modo invitado"}
                    </Text>
                    <Text
                      style={[styles.heroHandle, { color: c.accentPrimary }]}
                      numberOfLines={1}
                    >
                      {user
                        ? `@${user.username} · ${likesCount} likes · ${playlistsCount} playlists`
                        : "Inicia sesión para sincronizar"}
                    </Text>
                    {user?.bio ? (
                      <Text style={styles.heroBio} numberOfLines={1}>
                        {user.bio}
                      </Text>
                    ) : null}
                  </View>
                  {user ? (
                    <View
                      style={[
                        styles.heroEditPill,
                        { backgroundColor: "rgba(0,0,0,0.52)", borderColor: "rgba(255,255,255,0.22)" },
                      ]}
                    >
                      <Ionicons name="pencil" size={14} color="#FFFFFF" />
                    </View>
                  ) : null}
                </View>
              </Pressable>

              {/* Search bar */}
              <View
                style={[
                  styles.searchBox,
                  { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
                ]}
              >
                <Ionicons name="search-outline" size={18} color={c.textTertiary} />
                <TextInput
                  style={[styles.searchInput, { color: c.textPrimary }]}
                  placeholder="Buscar ajustes (tema, offline, widgets, letras…)"
                  placeholderTextColor={c.textTertiary}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                />
                {searchQuery ? (
                  <Pressable onPress={() => setSearchQuery("")} hitSlop={8}>
                    <Ionicons name="close-circle" size={18} color={c.textTertiary} />
                  </Pressable>
                ) : null}
              </View>

              {/* Grouped intuitive categories */}
              {filteredGroups.map((group) => (
                <View key={group.heading} style={{ gap: 8 }}>
                  <Text style={[styles.groupHeading, { color: c.textSecondary }]}>
                    {group.heading}
                  </Text>
                  <View
                    style={[
                      styles.groupCard,
                      { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
                    ]}
                  >
                    {group.items.map((item, idx) => (
                      <Pressable
                        key={item.id}
                        style={({ pressed }) => [
                          styles.catRow,
                          idx > 0 && {
                            borderTopWidth: 1,
                            borderTopColor: c.borderPrimary,
                          },
                          pressed && { backgroundColor: c.bgToolbox },
                        ]}
                        onPress={() => setActiveTab(item.id)}
                      >
                        <View
                          style={[
                            styles.catIconBox,
                            {
                              backgroundColor: c.bgToolboxActive,
                              borderColor: c.borderAccentSoft,
                            },
                          ]}
                        >
                          <Ionicons name={item.icon} size={20} color={c.accentPrimary} />
                        </View>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={[styles.catTitle, { color: c.textPrimary }]}>
                            {item.title}
                          </Text>
                          <Text
                            style={[styles.catSub, { color: c.textSecondary }]}
                            numberOfLines={2}
                          >
                            {item.subtitle}
                          </Text>
                        </View>
                        <View style={styles.catRight}>
                          <Text
                            style={[
                              styles.catBadge,
                              {
                                color: c.accentPrimary,
                                backgroundColor: c.bgToolboxActive,
                              },
                            ]}
                          >
                            {badgeFor(item.id)}
                          </Text>
                          <Ionicons
                            name="chevron-forward"
                            size={16}
                            color={c.textTertiary}
                          />
                        </View>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ))}

              {filteredGroups.length === 0 ? (
                <Text style={[styles.rowSub, { color: c.textTertiary, textAlign: "center", paddingVertical: 24 }]}>
                  No encontramos ajustes que coincidan con &ldquo;{searchQuery}&rdquo;.
                </Text>
              ) : null}
            </>
          ) : (
            <>
              {activeCategory ? (
                <Text style={[styles.detailDesc, { color: c.textSecondary }]}>
                  {activeCategory.subtitle}
                </Text>
              ) : null}

              {activeTab === "account" ? (
                <View
                  style={[
                    styles.card,
                    { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
                  ]}
                >
                  <Text style={[styles.cardTitle, { color: c.textPrimary }]}>
                    Perfil público (PC & Móvil)
                  </Text>
                  <Text style={[styles.rowSub, { color: c.textSecondary }]}>
                    Tu banner, foto de perfil, nombre visible y biografía se sincronizan en Supabase y aparecen en ambas apps.
                  </Text>
                  <Pressable
                    style={[styles.primaryBtn, { backgroundColor: c.accentPrimary }]}
                    disabled={!user}
                    onPress={() => setEditProfileVisible(true)}
                  >
                    <Text style={{ color: c.btnPrimaryText, fontWeight: "800" }}>
                      {user ? "Personalizar perfil, banner y foto" : "Inicia sesión primero"}
                    </Text>
                  </Pressable>
                  {user ? (
                    <Pressable
                      style={[styles.outlineBtn, { borderColor: c.accentDanger }]}
                      onPress={() =>
                        Alert.alert("Cerrar sesión", "¿Salir de tu cuenta?", [
                          { text: "Cancelar", style: "cancel" },
                          { text: "Salir", style: "destructive", onPress: () => void logout() },
                        ])
                      }
                    >
                      <Text style={{ color: c.accentDanger, fontWeight: "700" }}>
                        Cerrar sesión ({user.email || user.username})
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : activeTab === "playback" ? (
                <>
                  <View
                    style={[
                      styles.card,
                      { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
                    ]}
                  >
                    <Text style={[styles.cardTitle, { color: c.textPrimary }]}>
                      Calidad de streaming
                    </Text>
                    {chipRow<AudioQuality>(
                      [
                        { key: "low", label: "Baja (ahorro)" },
                        { key: "standard", label: "Estándar" },
                        { key: "high", label: "Alta" },
                      ],
                      s.audioQuality,
                      (v) => s.patch({ audioQuality: v }),
                    )}
                    <Text style={[styles.cardSubLabel, { color: c.textSecondary }]}>
                      Códec preferido
                    </Text>
                    {chipRow<AudioCodec>(
                      [
                        { key: "aac", label: "AAC (recomendado)" },
                        { key: "opus", label: "Opus" },
                      ],
                      s.preferredCodec,
                      (v) => s.patch({ preferredCodec: v }),
                    )}
                  </View>

                  <View
                    style={[
                      styles.card,
                      { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
                    ]}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                      <Text style={[styles.cardTitle, { color: c.textPrimary }]}>
                        Ahorro de datos & Wi-Fi
                      </Text>
                      <Text
                        style={[
                          styles.catBadge,
                          {
                            color: c.accentPrimary,
                            backgroundColor: c.bgToolboxActive,
                          },
                        ]}
                      >
                        {network.type === "wifi"
                          ? "Wi-Fi"
                          : network.type === "cellular"
                            ? "Datos móviles"
                            : network.type === "offline"
                              ? "Offline"
                              : "Red"}
                      </Text>
                    </View>
                    <Text style={[styles.rowSub, { color: c.textSecondary }]}>
                      Reduce consumo de internet usando HE-AAC eficiente (rápido por hardware en Android) y carátulas compactas en listas.
                    </Text>
                    {chipRow<DataSaverMode>(
                      [
                        { key: "cellular", label: "Auto en datos" },
                        { key: "always", label: "Siempre" },
                        { key: "off", label: "Off" },
                      ],
                      s.dataSaverMode,
                      (v) => s.patch({ dataSaverMode: v }),
                    )}
                    {toggleRow(
                      "Descargar offline solo en Wi-Fi",
                      "Bloquea descargas pesadas en datos móviles y pregunta antes de continuar.",
                      s.wifiOnlyDownloads,
                      (v) => s.patch({ wifiOnlyDownloads: v }),
                    )}
                    {toggleRow(
                      "Precargar siguiente canción",
                      "Inicio instantáneo en Wi-Fi; se desactiva automáticamente en modo ahorro.",
                      s.prefetchNextTrack,
                      (v) => s.patch({ prefetchNextTrack: v }),
                    )}
                    {toggleRow(
                      "Carátulas compactas en listas",
                      "Pide miniaturas ajustadas al tamaño real en pantalla (~70-85% menos datos).",
                      s.compactArtwork,
                      (v) => s.patch({ compactArtwork: v }),
                    )}
                  </View>

                  <View
                    style={[
                      styles.card,
                      { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
                    ]}
                  >
                    {toggleRow(
                      "Reproducción automática similar",
                      "Rellena la cola con canciones relacionadas (Radio) cuando reproduces una sola pista.",
                      s.autoplaySimilar,
                      (v) => s.patch({ autoplaySimilar: v }),
                    )}
                    {toggleRow(
                      "Reanudar última sesión al abrir",
                      "Muestra la última canción y posición (en pausa) inmediatamente al abrir la app.",
                      s.defaultPlaybackContext === "resume",
                      (v) => s.patch({ defaultPlaybackContext: v ? "resume" : "empty" }),
                    )}
                    {toggleRow(
                      "Mantener velocidad entre canciones",
                      "Conserva el valor Slowed/Nightcore o velocidad rápida al cambiar de pista.",
                      s.keepSpeedAcrossTracks,
                      (v) => s.patch({ keepSpeedAcrossTracks: v }),
                    )}
                    <Text style={[styles.cardSubLabel, { color: c.textSecondary }]}>
                      Mezcla continua (Crossfade)
                    </Text>
                    <Text style={[styles.rowSub, { color: c.textTertiary }]}>
                      Suaviza la transición con desvanecimiento al cambiar de canción.
                    </Text>
                    {chipRow<"0" | "2" | "4" | "6" | "8">(
                      [
                        { key: "0", label: "Off" },
                        { key: "2", label: "2 s" },
                        { key: "4", label: "4 s" },
                        { key: "6", label: "6 s" },
                        { key: "8", label: "8 s" },
                      ],
                      String(s.crossfadeSeconds) as "0" | "2" | "4" | "6" | "8",
                      (v) => s.patch({ crossfadeSeconds: Number(v) }),
                    )}
                    {toggleRow(
                      "Respuesta háptica",
                      "Vibración sutil al pausar, saltar canción o activar aleatorio/repetir.",
                      s.hapticsEnabled,
                      (v) => s.patch({ hapticsEnabled: v }),
                    )}
                  </View>
                </>
              ) : activeTab === "lyrics" ? (
                <View
                  style={[
                    styles.card,
                    { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
                  ]}
                >
                  <Text style={[styles.cardTitle, { color: c.textPrimary }]}>
                    Estilo de letras
                  </Text>
                  {chipRow<LyricsViewMode>(
                    [
                      { key: "cinematic", label: "Cinemático" },
                      { key: "standard", label: "Estándar" },
                    ],
                    s.lyricsViewMode,
                    (v) => s.patch({ lyricsViewMode: v }),
                  )}

                  <Text style={[styles.cardSubLabel, { color: c.textSecondary }]}>
                    Tamaño de texto
                  </Text>
                  {chipRow<LyricsSizePreset>(
                    [
                      { key: "compact", label: "Compacto" },
                      { key: "normal", label: "Normal" },
                      { key: "large", label: "Grande" },
                    ],
                    s.lyricsSize,
                    (v) => s.patch({ lyricsSize: v }),
                  )}

                  <Text style={[styles.cardSubLabel, { color: c.textSecondary }]}>
                    Alineación
                  </Text>
                  {chipRow<LyricsAlignPreset>(
                    [
                      { key: "left", label: "Izquierda" },
                      { key: "center", label: "Centro" },
                    ],
                    s.lyricsAlign,
                    (v) => s.patch({ lyricsAlign: v }),
                  )}

                  {toggleRow(
                    "Atenuar líneas inactivas",
                    "Destaca aún más la línea que suena en modo karaoke.",
                    s.lyricsBlurInactive,
                    (v) => s.patch({ lyricsBlurInactive: v }),
                  )}
                </View>
              ) : activeTab === "appearance" ? (
                <>
                  <View
                    style={[
                      styles.card,
                      { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
                    ]}
                  >
                    <Text style={[styles.cardTitle, { color: c.textPrimary }]}>
                      Tono oscuro
                    </Text>
                    {chipRow<DarkTonePreset>(
                      [
                        { key: "standard", label: "Estándar" },
                        { key: "oled", label: "OLED Negro" },
                        { key: "slate", label: "Pizarra" },
                      ],
                      s.darkTone,
                      (v) => s.patch({ darkTone: v }),
                    )}

                    <Text style={[styles.cardSubLabel, { color: c.textSecondary }]}>
                      Densidad de listas
                    </Text>
                    {chipRow<UiDensityPreset>(
                      [
                        { key: "comfortable", label: "Cómoda" },
                        { key: "compact", label: "Compacta" },
                      ],
                      s.uiDensity,
                      (v) => s.patch({ uiDensity: v }),
                    )}
                  </View>

                  <View
                    style={[
                      styles.card,
                      { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
                    ]}
                  >
                    <Text style={[styles.cardTitle, { color: c.textPrimary }]}>
                      Temas de acento (SpoPlayer 0.1.55)
                    </Text>
                    <View style={styles.themeGrid}>
                      {Array.from(
                        { length: Math.ceil(ACCENT_THEMES.length / 2) },
                        (_, rowIdx) => (
                          <View key={rowIdx} style={styles.themeRow}>
                            {ACCENT_THEMES.slice(rowIdx * 2, rowIdx * 2 + 2).map(
                              (theme) => {
                                const active = s.accentTheme === theme.id;
                                return (
                                  <Pressable
                                    key={theme.id}
                                    onPress={() => s.patch({ accentTheme: theme.id })}
                                    style={({ pressed }) => [
                                      styles.themeCard,
                                      {
                                        backgroundColor: c.bgElevated,
                                        borderColor: active
                                          ? theme.accentPrimary
                                          : c.borderPrimary,
                                        opacity: pressed ? 0.8 : 1,
                                      },
                                    ]}
                                  >
                                    {theme.wallpaper ? (
                                      <View style={styles.themePreviewWrap}>
                                        <Image
                                          source={theme.wallpaper}
                                          resizeMode="cover"
                                          style={styles.themePreviewImg}
                                        />
                                        <View
                                          style={[
                                            styles.themePreviewOverlay,
                                            { backgroundColor: "rgba(0,0,0,0.28)" },
                                          ]}
                                        />
                                      </View>
                                    ) : (
                                      <View
                                        style={[
                                          styles.themePreviewWrap,
                                          { backgroundColor: theme.gradientTop },
                                        ]}
                                      />
                                    )}
                                    <View style={styles.themeCardBody}>
                                      <View style={styles.themeCardTop}>
                                        <View
                                          style={[
                                            styles.themeSwatch,
                                            { backgroundColor: theme.accentPrimary },
                                          ]}
                                        />
                                        {active ? (
                                          <Ionicons
                                            name="checkmark-circle"
                                            size={18}
                                            color={theme.accentPrimary}
                                          />
                                        ) : null}
                                      </View>
                                      <Text
                                        style={[styles.rowTitle, { color: c.textPrimary }]}
                                        numberOfLines={1}
                                      >
                                        {theme.name}
                                      </Text>
                                      <Text
                                        style={[
                                          styles.rowSub,
                                          { color: c.textSecondary, fontSize: 11 },
                                        ]}
                                        numberOfLines={1}
                                      >
                                        {theme.subtitle}
                                      </Text>
                                    </View>
                                  </Pressable>
                                );
                              },
                            )}
                          </View>
                        ),
                      )}
                    </View>
                  </View>

                  <View
                    style={[
                      styles.card,
                      { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
                    ]}
                  >
                    {toggleRow(
                      "Fondo del tema (wallpaper)",
                      "Muestra el arte vertical del tema seleccionado detrás de las pantallas.",
                      s.showWallpaper,
                      (v) => s.patch({ showWallpaper: v }),
                    )}
                    {toggleRow(
                      "Tinte dinámico en el reproductor",
                      "Adapta el fondo y acentos del reproductor y MiniPlayer al color de la portada actual.",
                      s.dynamicPlayerTint,
                      (v) => s.patch({ dynamicPlayerTint: v }),
                    )}
                    <Text style={[styles.cardSubLabel, { color: c.textSecondary }]}>
                      Idioma de la app
                    </Text>
                    {chipRow<AppLanguage>(
                      [
                        { key: "es", label: "Español" },
                        { key: "en", label: "English" },
                        { key: "pt", label: "Português" },
                      ],
                      s.language,
                      (v) => s.patch({ language: v }),
                    )}
                    {s.showWallpaper ? (
                      <>
                        <Text style={[styles.cardSubLabel, { color: c.textSecondary }]}>
                          Intensidad del fondo
                        </Text>
                        {chipRow<"0.24" | "0.42" | "0.60" | "0.78">(
                          [
                            { key: "0.24", label: "Suave" },
                            { key: "0.42", label: "Medio" },
                            { key: "0.60", label: "Intenso" },
                            { key: "0.78", label: "Vívido" },
                          ],
                          (s.wallpaperOpacity <= 0.3
                            ? "0.24"
                            : s.wallpaperOpacity <= 0.5
                              ? "0.42"
                              : s.wallpaperOpacity <= 0.68
                                ? "0.60"
                                : "0.78") as "0.24" | "0.42" | "0.60" | "0.78",
                          (v) => s.patch({ wallpaperOpacity: Number(v) }),
                        )}
                      </>
                    ) : null}
                    {toggleRow(
                      "Bajo consumo visual",
                      "Reduce las animaciones del modo Zen para ahorrar batería.",
                      s.lowPowerVisuals,
                      (v) => s.patch({ lowPowerVisuals: v }),
                    )}
                    {toggleRow(
                      "Mostrar Mixes en Inicio",
                      "Muestra tarjetas de mezclas dinámicas basadas en tus gustos.",
                      s.homeShowShowcase,
                      (v) => s.patch({ homeShowShowcase: v }),
                    )}
                    {toggleRow(
                      "Mostrar Para Descubrir",
                      "Muestra recomendaciones globales en la pantalla de Inicio.",
                      s.homeShowGlobalSections,
                      (v) => s.patch({ homeShowGlobalSections: v }),
                    )}
                    <Text
                      style={[
                        styles.cardSubLabel,
                        { color: c.textSecondary, marginTop: 6 },
                      ]}
                    >
                      Estilo de widgets de Android
                    </Text>
                    <Text style={[styles.rowSub, { color: c.textTertiary }]}>
                      El tinte dinámico toma automáticamente el color de la portada de la canción actual.
                    </Text>
                    {chipRow<WidgetStylePreset>(
                      [
                        { key: "tinted", label: "Tinte canción" },
                        { key: "glass", label: "Glass" },
                        { key: "oled", label: "OLED" },
                      ],
                      s.widgetStyle,
                      (v) => applyWidgetStyle(v),
                    )}
                  </View>
                </>
              ) : activeTab === "lastfm" ? (
                <View
                  style={[
                    styles.card,
                    { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
                  ]}
                >
                  {toggleRow(
                    "Activar Scrobbling Last.fm",
                    "Envía 'Ahora suena' y scrobbles automáticos cuando se alcanza el umbral.",
                    s.lastFmEnabled,
                    (v) => s.patch({ lastFmEnabled: v }),
                  )}
                  <Text style={[styles.cardSubLabel, { color: c.textSecondary }]}>
                    Usuario Last.fm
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
                    placeholder="Tu usuario"
                    placeholderTextColor={c.textTertiary}
                    value={s.lastFmUsername}
                    autoCapitalize="none"
                    onChangeText={(v) => s.patch({ lastFmUsername: v })}
                  />
                  <Text style={[styles.cardSubLabel, { color: c.textSecondary }]}>
                    Session Key (sk)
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
                    placeholder="Session key de Last.fm"
                    placeholderTextColor={c.textTertiary}
                    value={s.lastFmSessionKey}
                    autoCapitalize="none"
                    secureTextEntry
                    onChangeText={(v) => s.patch({ lastFmSessionKey: v })}
                  />
                  <Text style={[styles.cardSubLabel, { color: c.textSecondary }]}>
                    Umbral de scrobble
                  </Text>
                  {chipRow<"50" | "75" | "90">(
                    [
                      { key: "50", label: "50%" },
                      { key: "75", label: "75%" },
                      { key: "90", label: "90%" },
                    ],
                    String(s.lastFmThreshold) as "50" | "75" | "90",
                    (v) => s.patch({ lastFmThreshold: Number(v) }),
                  )}
                  {s.lastFmMessage ? (
                    <Text
                      style={{
                        fontSize: 12.5,
                        color:
                          s.lastFmStatus === "error" ? c.accentDanger : c.accentPrimary,
                      }}
                    >
                      {s.lastFmMessage}
                    </Text>
                  ) : null}
                  {s.lastFmSessionKey ? (
                    <Pressable
                      style={[styles.outlineBtn, { borderColor: c.accentDanger }]}
                      onPress={s.disconnectLastFm}
                    >
                      <Text style={{ color: c.accentDanger, fontWeight: "700" }}>
                        Desconectar Last.fm
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : activeTab === "library" ? (
                <View
                  style={[
                    styles.card,
                    { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
                  ]}
                >
                  <View style={{ gap: 2 }}>
                    <Text style={[styles.rowTitle, { color: c.textPrimary }]}>
                      Caché offline privado
                    </Text>
                    <Text style={[styles.rowSub, { color: c.textSecondary }]}>
                      {offlineCount} canci{offlineCount === 1 ? "ón" : "ones"} ·{" "}
                      {formatBytes(offlineBytes)}. Guardadas en el almacenamiento interno de la app sin archivos MP3 ni aparecer en tu galería.
                    </Text>
                  </View>
                  <Pressable
                    style={[styles.outlineBtn, { borderColor: c.borderSecondary }]}
                    onPress={() =>
                      Alert.alert(
                        "Vaciar caché offline",
                        `¿Eliminar las ${offlineCount} canciones guardadas (${formatBytes(offlineBytes)})?`,
                        [
                          { text: "Cancelar", style: "cancel" },
                          { text: "Vaciar", style: "destructive", onPress: clearOfflineCache },
                        ],
                      )
                    }
                  >
                    <Text style={{ color: c.textPrimary, fontWeight: "700" }}>
                      Vaciar caché offline ({formatBytes(offlineBytes)})
                    </Text>
                  </Pressable>
                  {toggleRow(
                    "Mostrar playlists ocultas",
                    `Actualmente tienes ${s.hiddenPlaylistIds.length} playlist(s) oculta(s).`,
                    s.showHiddenInLibrary,
                    (v) => s.patch({ showHiddenInLibrary: v }),
                  )}
                  <Pressable
                    style={[styles.outlineBtn, { borderColor: c.accentPrimary }]}
                    onPress={() => {
                      const lib = useLibraryStore.getState();
                      const stats = useStatsStore.getState();
                      const backup = {
                        exportedAt: new Date().toISOString(),
                        app: "SpoPlayerMobile",
                        likesCount: lib.likes.length,
                        playlistsCount: lib.playlists.length,
                        playsCount: stats.records.length,
                        likes: lib.likes.map((t) => ({
                          id: t.id,
                          title: t.title,
                          artists: t.artists,
                        })),
                        playlists: lib.playlists.map((p) => ({
                          id: p.id,
                          title: p.title,
                          description: p.description,
                          isPublic: p.isPublic,
                          shareCode: p.shareCode,
                        })),
                        settings: {
                          accentTheme: s.accentTheme,
                          darkTone: s.darkTone,
                          showWallpaper: s.showWallpaper,
                          wallpaperOpacity: s.wallpaperOpacity,
                          widgetStyle: s.widgetStyle,
                          audioQuality: s.audioQuality,
                          preferredCodec: s.preferredCodec,
                          eqEnabled: s.eqEnabled,
                          eqPreset: s.eqPreset,
                          eqGains: s.eqGains,
                        },
                      };
                      void Share.share({
                        title: "Respaldo SpoPlayer",
                        message: JSON.stringify(backup, null, 2),
                      }).catch(() => {});
                    }}
                  >
                    <Text style={{ color: c.accentPrimary, fontWeight: "700" }}>
                      Exportar respaldo JSON (likes, playlists y ajustes)
                    </Text>
                  </Pressable>
                  <Pressable
                    style={[styles.outlineBtn, { borderColor: c.borderSecondary }]}
                    onPress={() =>
                      Alert.alert(
                        "Vaciar caché de letras",
                        "¿Eliminar las letras guardadas offline en este dispositivo?",
                        [
                          { text: "Cancelar", style: "cancel" },
                          { text: "Vaciar", style: "destructive", onPress: clearLyricsCache },
                        ],
                      )
                    }
                  >
                    <Text style={{ color: c.textPrimary, fontWeight: "700" }}>
                      Vaciar caché de letras offline ({getLyricsCacheCount()})
                    </Text>
                  </Pressable>
                  <Pressable
                    style={[styles.outlineBtn, { borderColor: c.borderSecondary }]}
                    onPress={() =>
                      Alert.alert(
                        "Limpiar historial de búsqueda",
                        "¿Eliminar todas las búsquedas recientes guardadas en este dispositivo?",
                        [
                          { text: "Cancelar", style: "cancel" },
                          {
                            text: "Limpiar",
                            style: "destructive",
                            onPress: () => useSearchHistoryStore.getState().clearHistory(),
                          },
                        ],
                      )
                    }
                  >
                    <Text style={{ color: c.textPrimary, fontWeight: "700" }}>
                      Limpiar historial de búsqueda ({useSearchHistoryStore.getState().items.length})
                    </Text>
                  </Pressable>
                  <Pressable
                    style={[styles.outlineBtn, { borderColor: c.borderSecondary }]}
                    onPress={() =>
                      Alert.alert(
                        "Limpiar estadísticas",
                        "¿Borrar el historial local de Cápsula Musical en este dispositivo?",
                        [
                          { text: "Cancelar", style: "cancel" },
                          {
                            text: "Borrar",
                            style: "destructive",
                            onPress: () => useStatsStore.getState().clearStats(),
                          },
                        ],
                      )
                    }
                  >
                    <Text style={{ color: c.textPrimary, fontWeight: "700" }}>
                      Limpiar estadísticas locales ({useStatsStore.getState().records.length})
                    </Text>
                  </Pressable>
                  <Pressable
                    style={[styles.outlineBtn, { borderColor: c.accentDanger }]}
                    onPress={() =>
                      Alert.alert(
                        "Restablecer ajustes",
                        "¿Volver todos los ajustes y temas a los valores por defecto?",
                        [
                          { text: "Cancelar", style: "cancel" },
                          { text: "Restablecer", style: "destructive", onPress: s.resetAll },
                        ],
                      )
                    }
                  >
                    <Text style={{ color: c.accentDanger, fontWeight: "700" }}>
                      Restablecer todos los ajustes
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <>
                  <View
                    style={[
                      styles.card,
                      { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
                    ]}
                  >
                    <Text style={[styles.cardTitle, { color: c.textPrimary }]}>
                      Diagnóstico de conectividad
                    </Text>
                    <Pressable
                      style={[styles.primaryBtn, { backgroundColor: c.accentPrimary }]}
                      onPress={() => void runDiagnostics()}
                      disabled={diagLoading}
                    >
                      {diagLoading ? (
                        <ActivityIndicator size="small" color={c.btnPrimaryText} />
                      ) : (
                        <Text style={{ color: c.btnPrimaryText, fontWeight: "800" }}>
                          Probar servicios
                        </Text>
                      )}
                    </Pressable>
                    {diagResult ? (
                      <View style={{ gap: 6, marginTop: 4 }}>
                        <Text style={[styles.diagRow, { color: c.textSecondary }]}>
                          Supabase: <Text style={{ color: c.textPrimary }}>{diagResult.supabase}</Text>
                        </Text>
                        <Text style={[styles.diagRow, { color: c.textSecondary }]}>
                          YouTube Music: <Text style={{ color: c.textPrimary }}>{diagResult.innertube}</Text>
                        </Text>
                        <Text style={[styles.diagRow, { color: c.textSecondary }]}>
                          LRCLIB Letras: <Text style={{ color: c.textPrimary }}>{diagResult.lrclib}</Text>
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <View
                    style={[
                      styles.card,
                      { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
                    ]}
                  >
                    <Text style={[styles.cardTitle, { color: c.textPrimary }]}>
                      Acerca de SpoPlayer Mobile
                    </Text>
                    <Text style={[styles.rowSub, { color: c.textSecondary, lineHeight: 19 }]}>
                      Desarrollado por Code IA (FrancisQ221 &amp; soycriss). Comparte el mismo servidor Supabase que SpoPlayer 0.1.55 de escritorio: perfil con banner/avatar/biografía, likes, playlists, importación multi-app, compartir con códigos, escucha offline en caché privado (sin MP3), letras sincronizadas, modo Zen y 4 widgets nativos de Android con tinte dinámico de la canción.
                    </Text>
                  </View>
                </>
              )}
            </>
          )}
        </ScrollView>

        {editProfileVisible ? (
          <EditProfileModal
            visible
            onClose={() => setEditProfileVisible(false)}
          />
        ) : null}
      </SafeAreaView>
    </ThemeBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: "800",
    flex: 1,
    textAlign: "center",
    marginHorizontal: 8,
  },
  heroCard: {
    height: 112,
    borderRadius: 20,
    borderWidth: 1,
    overflow: "hidden",
    justifyContent: "flex-end",
  },
  heroBanner: {
    ...StyleSheet.absoluteFill,
    width: "100%",
    height: "100%",
  },
  heroContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
  },
  heroAvatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 2,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  heroAvatarImg: {
    width: "100%",
    height: "100%",
  },
  heroName: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "800",
  },
  heroHandle: {
    fontSize: 12,
    fontWeight: "700",
  },
  heroBio: {
    color: "rgba(255,255,255,0.75)",
    fontSize: 11.5,
    marginTop: 1,
  },
  heroEditPill: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: radii.xl,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    paddingVertical: 2,
  },
  groupHeading: {
    fontSize: 12,
    fontWeight: "800",
    textTransform: "uppercase",
    letterSpacing: 0.7,
    paddingHorizontal: 4,
    marginTop: 4,
  },
  groupCard: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: "hidden",
  },
  catRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  catIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  catTitle: {
    fontSize: 14.5,
    fontWeight: "700",
  },
  catSub: {
    fontSize: 12,
    lineHeight: 16,
  },
  catRight: {
    alignItems: "flex-end",
    gap: 4,
  },
  catBadge: {
    fontSize: 10.5,
    fontWeight: "800",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radii.pill,
    overflow: "hidden",
  },
  detailDesc: {
    fontSize: 13,
    lineHeight: 18,
    paddingHorizontal: 4,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: spacing.lg,
    gap: 12,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "800",
  },
  cardSubLabel: {
    fontSize: 12.5,
    fontWeight: "700",
    marginTop: 4,
  },
  chipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  rowTitle: {
    fontSize: 14.5,
    fontWeight: "700",
  },
  rowSub: {
    fontSize: 12,
    marginTop: 2,
  },
  themeGrid: {
    gap: 10,
  },
  themeRow: {
    flexDirection: "row",
    gap: 10,
  },
  themeCard: {
    flex: 1,
    borderRadius: radii.xl,
    borderWidth: 1.5,
    overflow: "hidden",
  },
  themePreviewWrap: {
    height: 60,
    width: "100%",
    position: "relative",
    overflow: "hidden",
  },
  themePreviewImg: {
    ...StyleSheet.absoluteFill,
    width: "100%",
    height: "100%",
  },
  themePreviewOverlay: {
    ...StyleSheet.absoluteFill,
  },
  themeCardBody: {
    padding: 10,
    gap: 5,
  },
  themeCardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  themeSwatch: {
    width: 20,
    height: 20,
    borderRadius: 10,
  },
  input: {
    borderWidth: 1,
    borderRadius: radii.xl,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
  },
  primaryBtn: {
    borderRadius: radii.pill,
    paddingVertical: 12,
    alignItems: "center",
  },
  outlineBtn: {
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingVertical: 11,
    alignItems: "center",
  },
  diagRow: {
    fontSize: 13.5,
    fontWeight: "600",
  },
});
