import React, { useState } from "react";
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
import { Ionicons } from "@expo/vector-icons";
import { ACCENT_THEMES, getListBottomPadding, radii, spacing } from "@/theme";
import { useSettingsStore, useThemeColors } from "@/store/settingsStore";
import { usePlayerStore } from "@/store/playerStore";
import { useLibraryStore } from "@/store/libraryStore";
import { useSearchHistoryStore } from "@/store/searchHistoryStore";
import { useStatsStore } from "@/store/statsStore";
import { pingInnertube } from "@/services/innertube";
import { applyWidgetStyle } from "@/services/widgetBridge";
import { SUPABASE_URL } from "@/services/supabase";
import { ThemeBackground } from "@/components/ThemeBackground";
import type {
  SharedStackNavigationProp,
  SharedStackParamList,
} from "@/navigation/types";
import type {
  AudioCodec,
  AudioQuality,
  DarkTonePreset,
  LyricsAlignPreset,
  LyricsSizePreset,
  LyricsViewMode,
  UiDensityPreset,
  WidgetStylePreset,
} from "@/types/models";

type SettingsTab =
  | "playback"
  | "lyrics"
  | "appearance"
  | "lastfm"
  | "library"
  | "about";

const TABS: { key: SettingsTab; label: string }[] = [
  { key: "playback", label: "Audio" },
  { key: "lyrics", label: "Letras" },
  { key: "appearance", label: "Temas" },
  { key: "lastfm", label: "Last.fm" },
  { key: "library", label: "Biblioteca" },
  { key: "about", label: "Sistema" },
];

export function SettingsScreen() {
  const c = useThemeColors();
  const navigation = useNavigation<SharedStackNavigationProp>();
  const route = useRoute<RouteProp<SharedStackParamList, "Settings">>();
  const currentTrack = usePlayerStore((s) => s.currentTrack);

  const [tab, setTab] = useState<SettingsTab>(route.params?.initialTab ?? "playback");
  const [diagLoading, setDiagLoading] = useState(false);
  const [diagResult, setDiagResult] = useState<{
    supabase: string;
    innertube: string;
    lrclib: string;
  } | null>(null);

  const s = useSettingsStore();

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

  return (
    <ThemeBackground variant="subtle">
      <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.topBar}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={10}
          style={[styles.backBtn, { backgroundColor: c.bgElevated }]}
        >
          <Ionicons name="arrow-back" size={22} color={c.textPrimary} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: c.textPrimary }]}>Ajustes</Text>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabScroll}
        contentContainerStyle={styles.tabRow}
      >
        {TABS.map((t) => {
          const active = tab === t.key;
          return (
            <Pressable
              key={t.key}
              onPress={() => setTab(t.key)}
              style={[
                styles.tabPill,
                {
                  backgroundColor: active ? c.accentPrimary : c.bgSurface,
                  borderColor: active ? c.accentPrimary : c.borderPrimary,
                },
              ]}
            >
              <Text
                style={[
                  styles.tabText,
                  { color: active ? c.btnPrimaryText : c.textSecondary },
                ]}
              >
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: getListBottomPadding(Boolean(currentTrack)),
          gap: 14,
        }}
        showsVerticalScrollIndicator={false}
      >
        {tab === "playback" ? (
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
                (v) =>
                  s.patch({ defaultPlaybackContext: v ? "resume" : "empty" }),
              )}
              {toggleRow(
                "Mantener velocidad entre canciones",
                "Conserva el valor Slowed/Nightcore o velocidad rápida al cambiar de pista.",
                s.keepSpeedAcrossTracks,
                (v) => s.patch({ keepSpeedAcrossTracks: v }),
              )}
              {toggleRow(
                "Respuesta háptica",
                "Vibración sutil al pausar, saltar canción o activar aleatorio/repetir.",
                s.hapticsEnabled,
                (v) => s.patch({ hapticsEnabled: v }),
              )}
            </View>
          </>
        ) : tab === "lyrics" ? (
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
        ) : tab === "appearance" ? (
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
                {Array.from({ length: Math.ceil(ACCENT_THEMES.length / 2) }, (_, rowIdx) => (
                  <View key={rowIdx} style={styles.themeRow}>
                    {ACCENT_THEMES.slice(rowIdx * 2, rowIdx * 2 + 2).map((theme) => {
                      const active = s.accentTheme === theme.id;
                      return (
                        <Pressable
                          key={theme.id}
                          onPress={() => s.patch({ accentTheme: theme.id })}
                          style={({ pressed }) => [
                            styles.themeCard,
                            {
                              backgroundColor: c.bgElevated,
                              borderColor: active ? theme.accentPrimary : c.borderPrimary,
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
                              style={[styles.rowTitle, { color: c.textPrimary, fontSize: 13.5 }]}
                              numberOfLines={1}
                            >
                              {theme.name}
                            </Text>
                            <Text
                              style={[styles.rowSub, { color: c.textSecondary, fontSize: 11 }]}
                              numberOfLines={1}
                            >
                              {theme.subtitle}
                            </Text>
                          </View>
                        </Pressable>
                      );
                    })}
                    {ACCENT_THEMES.slice(rowIdx * 2, rowIdx * 2 + 2).length === 1 ? (
                      <View style={{ flex: 1 }} />
                    ) : null}
                  </View>
                ))}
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
              <Text style={[styles.cardSubLabel, { color: c.textSecondary, marginTop: 6 }]}>
                Estilo de widgets de Android
              </Text>
              <Text style={[styles.rowSub, { color: c.textTertiary, marginBottom: 4 }]}>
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
        ) : tab === "lastfm" ? (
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
        ) : tab === "library" ? (
          <View
            style={[
              styles.card,
              { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
            ]}
          >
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
                  likes: lib.likes.map((t) => ({ id: t.id, title: t.title, artists: t.artists })),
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
                Adaptación a celular
              </Text>
              <Text style={[styles.rowSub, { color: c.textSecondary, lineHeight: 19 }]}>
                Esta versión conserva las funciones musicales de SpoPlayer 0.1.55 (catálogo, playlists sincronizadas y offline, códigos para compartir, letras con offset y fuentes, modo Zen, velocidad/tono, temporizador de sueño, Cápsula Musical, temas y Last.fm). Funciones exclusivas de Windows/macOS/Linux (bandeja del sistema, overlay flotante de escritorio, Discord RPC local, TouchBar y atajos de teclado) se sustituyen por controles nativos de pantalla de bloqueo y gestos móviles.
              </Text>
            </View>
          </>
        )}
      </ScrollView>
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
    fontSize: 20,
    fontWeight: "800",
  },
  tabScroll: {
    flexGrow: 0,
    marginBottom: 4,
  },
  tabRow: {
    paddingHorizontal: spacing.lg,
    gap: 8,
  },
  tabPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  tabText: {
    fontSize: 13,
    fontWeight: "700",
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
