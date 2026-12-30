import React, { useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { radii, spacing } from "@/theme";
import { searchMusic } from "@/services/innertube";
import { useLibraryStore } from "@/store/libraryStore";
import { useThemeColors } from "@/store/settingsStore";
import {
  IMPORT_SOURCE_LABELS,
  importPlaylistFromUrl,
  tryDetectImportSource,
  type ImportedRawTrack,
  type ImportPlaylistResult,
  type ImportProgress,
} from "@/services/playlistImport";
import { formatArtists, type Track, type UserPlaylist } from "@/types/models";

interface ImportPlaylistModalProps {
  visible: boolean;
  onClose: () => void;
  onImported: (playlist: UserPlaylist) => void;
}

const SUPPORTED_BADGES = [
  "Spotify",
  "YouTube",
  "Deezer",
  "Apple Music",
  "SoundCloud",
];

export function ImportPlaylistModal({
  visible,
  onClose,
  onImported,
}: ImportPlaylistModalProps) {
  const c = useThemeColors();
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);
  const addTrackToPlaylist = useLibraryStore((s) => s.addTrackToPlaylist);
  const toggleLike = useLibraryStore((s) => s.toggleLike);
  const refresh = useLibraryStore((s) => s.refresh);

  const [url, setUrl] = useState("");
  const [target, setTarget] = useState<"playlist" | "likes">("playlist");
  const [makePublic, setMakePublic] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportPlaylistResult | null>(null);

  // Manual review state for unmatched songs
  const [reviewRaw, setReviewRaw] = useState<ImportedRawTrack | null>(null);
  const [reviewCandidates, setReviewCandidates] = useState<Track[]>([]);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [resolvedIds, setResolvedIds] = useState<Record<string, boolean>>({});

  const abortRef = useRef<AbortController | null>(null);
  const detectedSource = useMemo(() => tryDetectImportSource(url), [url]);

  const resetAndClose = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setRunning(false);
    setProgress(null);
    setError(null);
    setResult(null);
    setUrl("");
    setReviewRaw(null);
    setReviewCandidates([]);
    setResolvedIds({});
    onClose();
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setRunning(false);
    setProgress(null);
    setError("Importación cancelada.");
  };

  const handleImport = async () => {
    const cleanUrl = url.trim();
    if (!cleanUrl || running) return;
    setError(null);
    setResult(null);
    setReviewRaw(null);
    setResolvedIds({});
    setRunning(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await importPlaylistFromUrl(cleanUrl, {
        target,
        isPublic: makePublic,
        signal: controller.signal,
        createPlaylist,
        likeTrack: toggleLike,
        onProgress: (p) => setProgress(p),
      });
      await refresh();
      setResult(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo importar la playlist. Verifica el enlace.",
      );
    } finally {
      setRunning(false);
      abortRef.current = null;
    }
  };

  const openManualReview = async (raw: ImportedRawTrack) => {
    setReviewRaw(raw);
    setReviewCandidates([]);
    setReviewLoading(true);
    try {
      const q = `${raw.title} ${raw.artists[0] || ""}`.trim();
      const found = await searchMusic(q, "track");
      const tracks: Track[] = [];
      for (const item of found) {
        if (item.type === "track") tracks.push(item);
      }
      setReviewCandidates(tracks.slice(0, 6));
    } catch {
      setReviewCandidates([]);
    } finally {
      setReviewLoading(false);
    }
  };

  const pickReviewCandidate = async (candidate: Track) => {
    if (!reviewRaw || !result) return;
    try {
      if (result.target === "likes") {
        await toggleLike(candidate);
      } else if (result.playlist) {
        await addTrackToPlaylist(result.playlist.id, candidate);
      }
      const key = `${reviewRaw.sourceId || reviewRaw.title}`;
      setResolvedIds((prev) => ({ ...prev, [key]: true }));
      setResult((prev) =>
        prev
          ? {
              ...prev,
              importedCount: prev.importedCount + 1,
            }
          : prev,
      );
      setReviewRaw(null);
      setReviewCandidates([]);
    } catch {
      Alert.alert("Error", "No se pudo agregar la canción seleccionada.");
    }
  };

  const ratio =
    progress && progress.total > 0
      ? Math.min(1, progress.current / progress.total)
      : progress?.phase === "saving" || progress?.phase === "done"
        ? 1
        : 0;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={running ? handleCancel : resetAndClose}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={running ? undefined : resetAndClose}
        />
        <View
          style={[
            styles.card,
            { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
          ]}
        >
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: c.textPrimary }]}>
              {target === "likes" ? "Importar a Me Gusta" : "Importar playlist"}
            </Text>
            <Pressable
              onPress={running ? handleCancel : resetAndClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Cerrar"
            >
              <Ionicons name="close" size={22} color={c.textSecondary} />
            </Pressable>
          </View>

          <ScrollView style={{ maxHeight: 440 }} contentContainerStyle={{ gap: 11 }} keyboardShouldPersistTaps="handled">
            <Text style={[styles.subtitle, { color: c.textSecondary }]}>
              Pega el enlace público de una playlist o álbum para traer tus canciones a tu cuenta.
            </Text>

            <View style={styles.badges}>
              {SUPPORTED_BADGES.map((name) => (
                <View
                  key={name}
                  style={[
                    styles.badge,
                    { backgroundColor: c.bgElevated, borderColor: c.borderPrimary },
                  ]}
                >
                  <Text style={[styles.badgeText, { color: c.textSecondary }]}>
                    {name}
                  </Text>
                </View>
              ))}
            </View>

            {!result ? (
              <>
                {/* Target selector: New playlist vs Likes */}
                <View
                  style={[
                    styles.targetRow,
                    { backgroundColor: c.bgElevated, borderColor: c.borderPrimary },
                  ]}
                >
                  <Pressable
                    style={[
                      styles.targetBtn,
                      target === "playlist" && { backgroundColor: c.accentPrimary },
                    ]}
                    disabled={running}
                    onPress={() => setTarget("playlist")}
                  >
                    <Text
                      style={[
                        styles.targetText,
                        { color: target === "playlist" ? c.btnPrimaryText : c.textSecondary },
                      ]}
                    >
                      Nueva playlist
                    </Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.targetBtn,
                      target === "likes" && { backgroundColor: c.accentPrimary },
                    ]}
                    disabled={running}
                    onPress={() => setTarget("likes")}
                  >
                    <Text
                      style={[
                        styles.targetText,
                        { color: target === "likes" ? c.btnPrimaryText : c.textSecondary },
                      ]}
                    >
                      Tus Me Gusta
                    </Text>
                  </Pressable>
                </View>

                <View
                  style={[
                    styles.inputRow,
                    {
                      backgroundColor: c.bgElevated,
                      borderColor: detectedSource ? c.accentPrimary : c.borderPrimary,
                    },
                  ]}
                >
                  <Ionicons name="link-outline" size={18} color={c.textTertiary} />
                  <TextInput
                    style={[styles.input, { color: c.textPrimary }]}
                    placeholder="https://open.spotify.com/playlist/..."
                    placeholderTextColor={c.textTertiary}
                    value={url}
                    onChangeText={(text) => {
                      setUrl(text);
                      if (error) setError(null);
                    }}
                    autoCapitalize="none"
                    autoCorrect={false}
                    editable={!running}
                    keyboardType="url"
                  />
                  {url && !running ? (
                    <Pressable onPress={() => setUrl("")} hitSlop={8}>
                      <Ionicons name="close-circle" size={18} color={c.textTertiary} />
                    </Pressable>
                  ) : null}
                </View>

                {detectedSource ? (
                  <View style={styles.detectedRow}>
                    <Ionicons name="checkmark-circle" size={15} color={c.accentPrimary} />
                    <Text style={[styles.detectedText, { color: c.accentPrimary }]}>
                      Fuente detectada: {IMPORT_SOURCE_LABELS[detectedSource]}
                    </Text>
                  </View>
                ) : null}

                {target === "playlist" ? (
                  <View style={styles.switchRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.switchTitle, { color: c.textPrimary }]}>
                        Hacer pública para compartir
                      </Text>
                      <Text style={[styles.switchSub, { color: c.textTertiary }]}>
                        Puedes cambiarlo después desde la playlist.
                      </Text>
                    </View>
                    <Switch
                      value={makePublic}
                      onValueChange={setMakePublic}
                      disabled={running}
                      trackColor={{ false: c.borderSecondary, true: c.accentPrimary }}
                      thumbColor="#ffffff"
                    />
                  </View>
                ) : null}
              </>
            ) : null}

            {running && progress ? (
              <View
                style={[
                  styles.progressBox,
                  { backgroundColor: c.bgElevated, borderColor: c.borderPrimary },
                ]}
              >
                <View style={styles.progressTop}>
                  <ActivityIndicator size="small" color={c.accentPrimary} />
                  <Text style={[styles.progressLabel, { color: c.textPrimary }]} numberOfLines={1}>
                    {progress.phase === "fetching"
                      ? `Leyendo de ${IMPORT_SOURCE_LABELS[progress.source]}…`
                      : progress.phase === "matching"
                        ? `Buscando canciones ${progress.current} / ${progress.total}`
                        : "Guardando en Supabase…"}
                  </Text>
                </View>
                <View style={[styles.progressTrack, { backgroundColor: c.borderPrimary }]}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        backgroundColor: c.accentPrimary,
                        width: `${Math.max(progress.phase === "fetching" ? 12 : 4, Math.round(ratio * 100))}%`,
                      },
                    ]}
                  />
                </View>
                {progress.currentTrackLabel ? (
                  <Text style={[styles.progressTrackName, { color: c.textTertiary }]} numberOfLines={1}>
                    {progress.currentTrackLabel}
                  </Text>
                ) : null}
              </View>
            ) : null}

            {error ? (
              <View
                style={[
                  styles.errorBox,
                  { borderColor: "rgba(255,95,109,0.45)", backgroundColor: "rgba(255,95,109,0.1)" },
                ]}
              >
                <Ionicons name="alert-circle-outline" size={16} color="#ff5f6d" />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {result ? (
              <View
                style={[
                  styles.resultBox,
                  { backgroundColor: c.bgElevated, borderColor: c.borderAccentSoft },
                ]}
              >
                <View style={styles.resultHeader}>
                  <Ionicons name="checkmark-circle" size={22} color={c.accentPrimary} />
                  <Text style={[styles.resultTitle, { color: c.textPrimary }]}>
                    {result.target === "likes" ? "¡Me Gusta importados!" : "¡Playlist importada!"}
                  </Text>
                </View>
                <Text style={[styles.resultBody, { color: c.textSecondary }]}>
                  {result.target === "likes"
                    ? `${result.importedCount} de ${result.totalSourceTracks} canciones añadidas a Tus Me Gusta.`
                    : `«${result.playlist?.title}» — ${result.importedCount} de ${result.totalSourceTracks} canciones guardadas.`}
                </Text>
                {result.warning ? (
                  <Text style={[styles.resultWarn, { color: c.textTertiary }]}>
                    {result.warning}
                  </Text>
                ) : null}

                {/* Manual Review for unmatched tracks */}
                {result.notFoundRawTracks.length > 0 ? (
                  <View style={styles.reviewSection}>
                    <Text style={[styles.reviewHeading, { color: c.textPrimary }]}>
                      Revisión manual ({result.notFoundRawTracks.length} sin coincidencia)
                    </Text>
                    {result.notFoundRawTracks.slice(0, 12).map((raw) => {
                      const key = `${raw.sourceId || raw.title}`;
                      const done = resolvedIds[key];
                      return (
                        <Pressable
                          key={key}
                          disabled={done}
                          onPress={() => void openManualReview(raw)}
                          style={[
                            styles.reviewRow,
                            {
                              backgroundColor: c.bgSurface,
                              borderColor: done ? c.borderAccentSoft : c.borderPrimary,
                              opacity: done ? 0.65 : 1,
                            },
                          ]}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.reviewTrackTitle, { color: c.textPrimary }]} numberOfLines={1}>
                              {raw.title}
                            </Text>
                            <Text style={[styles.reviewTrackSub, { color: c.textTertiary }]} numberOfLines={1}>
                              {raw.artists.join(", ")}
                            </Text>
                          </View>
                          <Text style={{ fontSize: 11.5, fontWeight: "700", color: c.accentPrimary }}>
                            {done ? "Añadida" : "Buscar"}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}

                {reviewRaw ? (
                  <View
                    style={[
                      styles.candidateBox,
                      { backgroundColor: c.bgSurface, borderColor: c.borderAccentSoft },
                    ]}
                  >
                    <View style={styles.headerRow}>
                      <Text style={[styles.reviewHeading, { color: c.accentPrimary, flex: 1 }]} numberOfLines={1}>
                        Elige versión para &ldquo;{reviewRaw.title}&rdquo;
                      </Text>
                      <Pressable onPress={() => setReviewRaw(null)} hitSlop={8}>
                        <Ionicons name="close" size={18} color={c.textSecondary} />
                      </Pressable>
                    </View>
                    {reviewLoading ? (
                      <ActivityIndicator color={c.accentPrimary} style={{ paddingVertical: 10 }} />
                    ) : reviewCandidates.length === 0 ? (
                      <Text style={[styles.reviewTrackSub, { color: c.textTertiary }]}>
                        No hubo resultados automáticos.
                      </Text>
                    ) : (
                      reviewCandidates.map((cand) => (
                        <Pressable
                          key={cand.id}
                          onPress={() => void pickReviewCandidate(cand)}
                          style={[styles.reviewRow, { borderColor: c.borderPrimary }]}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.reviewTrackTitle, { color: c.textPrimary }]} numberOfLines={1}>
                              {cand.title}
                            </Text>
                            <Text style={[styles.reviewTrackSub, { color: c.textSecondary }]} numberOfLines={1}>
                              {formatArtists(cand.artists)}
                            </Text>
                          </View>
                          <Ionicons name="add-circle" size={20} color={c.accentPrimary} />
                        </Pressable>
                      ))
                    )}
                  </View>
                ) : null}
              </View>
            ) : null}
          </ScrollView>

          <View style={styles.actions}>
            {result ? (
              <>
                <Pressable style={styles.cancelBtn} onPress={resetAndClose}>
                  <Text style={[styles.cancelText, { color: c.textSecondary }]}>
                    Cerrar
                  </Text>
                </Pressable>
                {result.playlist ? (
                  <Pressable
                    style={[styles.primaryBtn, { backgroundColor: c.accentPrimary }]}
                    onPress={() => {
                      const pl = result.playlist!;
                      resetAndClose();
                      onImported(pl);
                    }}
                  >
                    <Text style={[styles.primaryText, { color: c.btnPrimaryText }]}>
                      Abrir playlist
                    </Text>
                  </Pressable>
                ) : null}
              </>
            ) : running ? (
              <Pressable style={styles.cancelBtn} onPress={handleCancel}>
                <Text style={[styles.cancelText, { color: "#ff5f6d" }]}>
                  Cancelar
                </Text>
              </Pressable>
            ) : (
              <>
                <Pressable style={styles.cancelBtn} onPress={resetAndClose}>
                  <Text style={[styles.cancelText, { color: c.textSecondary }]}>
                    Cancelar
                  </Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.primaryBtn,
                    { backgroundColor: c.accentPrimary },
                    !url.trim() && { opacity: 0.45 },
                  ]}
                  disabled={!url.trim()}
                  onPress={() => void handleImport()}
                >
                  <Text style={[styles.primaryText, { color: c.btnPrimaryText }]}>
                    Importar
                  </Text>
                </Pressable>
              </>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.lg,
  },
  card: {
    width: "100%",
    borderRadius: 22,
    padding: spacing.lg,
    borderWidth: 1,
    gap: 10,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    fontSize: 18,
    fontWeight: "800",
  },
  subtitle: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  badges: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  targetRow: {
    flexDirection: "row",
    padding: 3,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  targetBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radii.pill,
    alignItems: "center",
  },
  targetText: {
    fontSize: 12.5,
    fontWeight: "800",
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: radii.xl,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  input: {
    flex: 1,
    fontSize: 13.5,
    paddingVertical: 8,
  },
  detectedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  detectedText: {
    fontSize: 12,
    fontWeight: "700",
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  switchTitle: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  switchSub: {
    fontSize: 11.5,
    marginTop: 1,
  },
  progressBox: {
    borderWidth: 1,
    borderRadius: radii.xl,
    padding: 12,
    gap: 8,
  },
  progressTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  progressLabel: {
    fontSize: 13,
    fontWeight: "700",
    flex: 1,
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    overflow: "hidden",
  },
  progressFill: {
    height: 6,
    borderRadius: 3,
  },
  progressTrackName: {
    fontSize: 11.5,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: radii.xl,
    padding: 10,
  },
  errorText: {
    color: "#ff8590",
    fontSize: 12.5,
    flex: 1,
  },
  resultBox: {
    borderWidth: 1,
    borderRadius: radii.xl,
    padding: 12,
    gap: 8,
  },
  resultHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  resultTitle: {
    fontSize: 15,
    fontWeight: "800",
  },
  resultBody: {
    fontSize: 13,
    lineHeight: 18,
  },
  resultWarn: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  reviewSection: {
    gap: 6,
    marginTop: 4,
  },
  reviewHeading: {
    fontSize: 12,
    fontWeight: "800",
  },
  reviewRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: radii.lg,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  reviewTrackTitle: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  reviewTrackSub: {
    fontSize: 11,
  },
  candidateBox: {
    borderWidth: 1,
    borderRadius: radii.xl,
    padding: 10,
    gap: 6,
    marginTop: 4,
  },
  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 2,
  },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  cancelText: {
    fontSize: 14,
    fontWeight: "700",
  },
  primaryBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: radii.pill,
  },
  primaryText: {
    fontSize: 14,
    fontWeight: "800",
  },
});
