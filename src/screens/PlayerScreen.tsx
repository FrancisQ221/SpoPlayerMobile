import React, { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { radii, spacing } from "@/theme";
import { usePlayerStore } from "@/store/playerStore";
import { useLibraryStore } from "@/store/libraryStore";
import { useSettingsStore, useThemeColors } from "@/store/settingsStore";
import { ZenVisualizer } from "@/components/ZenVisualizer";
import { PlayerExtrasSheet, type ExtrasTab } from "@/components/PlayerExtrasSheet";
import { ThemeBackground } from "@/components/ThemeBackground";
import { navigateToSharedEntity } from "@/navigation/navigationRef";
import { useArtworkPalette } from "@/services/palette";
import { getOptimalArtworkUrl, isDataSaverActive } from "@/services/network";
import { formatArtists, formatDuration } from "@/types/models";

type PlayerTab = "player" | "lyrics" | "zen" | "queue";

export function PlayerScreen() {
  const visible = usePlayerStore((s) => s.playerModalVisible);
  const hasTrack = usePlayerStore((s) => Boolean(s.currentTrack));
  if (!visible || !hasTrack) return null;
  return <PlayerScreenContent />;
}

function PlayerScreenContent() {
  const c = useThemeColors();
  const { width, height } = useWindowDimensions();
  const artSize = Math.max(190, Math.min(width - 64, Math.round(height * 0.34), 310));
  const playBtnSize = height < 720 ? 64 : 70;
  const visible = usePlayerStore((s) => s.playerModalVisible);
  const close = usePlayerStore((s) => s.closePlayerModal);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const queue = usePlayerStore((s) => s.queue);
  const currentIndex = usePlayerStore((s) => s.currentIndex);
  const playbackContext = usePlayerStore((s) => s.playbackContext);
  const activeStreamCodec = usePlayerStore((s) => s.activeStreamCodec);
  const activeStreamBitrate = usePlayerStore((s) => s.activeStreamBitrate);
  const isOfflinePlayback = usePlayerStore((s) => s.isOfflinePlayback);
  const isDataSaverStream = usePlayerStore((s) => s.isDataSaverStream);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isLoading = usePlayerStore((s) => s.isLoading);
  const isBuffering = usePlayerStore((s) => s.isBuffering);
  const positionMs = usePlayerStore((s) => s.positionMs);
  const durationMs = usePlayerStore((s) => s.durationMs);
  const error = usePlayerStore((s) => s.error);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const repeat = usePlayerStore((s) => s.repeat);
  const sleepTimerType = usePlayerStore((s) => s.sleepTimerType);
  const lyrics = usePlayerStore((s) => s.lyrics);
  const lyricsLoading = usePlayerStore((s) => s.lyricsLoading);
  const lyricsOffsetMs = usePlayerStore((s) => s.lyricsOffsetMs);

  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const next = usePlayerStore((s) => s.next);
  const previous = usePlayerStore((s) => s.previous);
  const seekTo = usePlayerStore((s) => s.seekTo);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const cycleRepeat = usePlayerStore((s) => s.cycleRepeat);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const moveQueueItem = usePlayerStore((s) => s.moveQueueItem);
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue);
  const clearQueue = usePlayerStore((s) => s.clearQueue);
  const openPlaylistModal = usePlayerStore((s) => s.openPlaylistModal);
  const selectLyricsCandidate = usePlayerStore((s) => s.selectLyricsCandidate);
  const adjustLyricsOffset = usePlayerStore((s) => s.adjustLyricsOffset);
  const resetLyricsOffset = usePlayerStore((s) => s.resetLyricsOffset);

  const likedIds = useLibraryStore((s) => s.likedIds);
  const toggleLike = useLibraryStore((s) => s.toggleLike);

  const playbackRate = useSettingsStore((s) => s.playbackRate);
  const eqEnabled = useSettingsStore((s) => s.eqEnabled);
  const muted = useSettingsStore((s) => s.muted);
  const lyricsViewMode = useSettingsStore((s) => s.lyricsViewMode);
  const lyricsSize = useSettingsStore((s) => s.lyricsSize);
  const lyricsAlign = useSettingsStore((s) => s.lyricsAlign);
  const lyricsBlurInactive = useSettingsStore((s) => s.lyricsBlurInactive);
  const accentTheme = useSettingsStore((s) => s.accentTheme);
  const dynamicPlayerTint = useSettingsStore((s) => s.dynamicPlayerTint);
  const compactArtwork = useSettingsStore((s) => s.compactArtwork);
  const dataSaverMode = useSettingsStore((s) => s.dataSaverMode);
  const artworkPalette = useArtworkPalette(
    currentTrack?.cover?.url,
    dynamicPlayerTint,
  );
  const queueThumbUri = (url: string | undefined) =>
    compactArtwork ? getOptimalArtworkUrl(url, 128, isDataSaverActive(dataSaverMode)) : url;
  const activeAccent = artworkPalette?.accent ?? c.accentPrimary;
  const isVinylMode = accentTheme === "nocturne-vinyl";

  const [vinylSpin] = useState(() => new Animated.Value(0));
  const [tonearmAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(tonearmAnim, {
      toValue: isPlaying ? 1 : 0,
      duration: 380,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

    if (!isVinylMode || !isPlaying || !visible) {
      vinylSpin.stopAnimation();
      return;
    }
    vinylSpin.setValue(0);
    const loop = Animated.loop(
      Animated.timing(vinylSpin, {
        toValue: 1,
        duration: 14000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [isVinylMode, isPlaying, visible, vinylSpin, tonearmAnim]);

  const vinylRotate = vinylSpin.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });
  const tonearmRotate = tonearmAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["-26deg", "2deg"],
  });

  const [tab, setTab] = useState<PlayerTab>("player");
  const [extrasTab, setExtrasTab] = useState<ExtrasTab | null>(null);
  const [sourceModalVisible, setSourceModalVisible] = useState(false);
  const [isSeeking, setIsSeeking] = useState(false);
  const [seekPreviewMs, setSeekPreviewMs] = useState(0);

  const barWidthRef = useRef(1);
  const dragRatioRef = useRef(0);

  const lyricsScrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const linePositionsRef = useRef<Record<number, number>>({});
  const lyricsViewportHeightRef = useRef(0);
  const manualScrollUntilRef = useRef(0);

  const updateSeekPreview = (e: GestureResponderEvent) => {
    const dur = usePlayerStore.getState().durationMs;
    const ratio = Math.min(
      1,
      Math.max(0, e.nativeEvent.locationX / Math.max(1, barWidthRef.current)),
    );
    dragRatioRef.current = ratio;
    setIsSeeking(true);
    setSeekPreviewMs(Math.round(ratio * dur));
  };

  const commitSeek = () => {
    const { durationMs: dur, seekTo: runSeek } = usePlayerStore.getState();
    const targetMs = Math.round(dragRatioRef.current * dur);
    setIsSeeking(false);
    if (dur > 0) {
      void runSeek(targetMs);
    }
  };

  const activeLyricIndex = useMemo(() => {
    if (!lyrics?.synced || lyrics.lines.length === 0) return -1;
    const effectiveTime = positionMs + 150 - lyricsOffsetMs;
    let idx = 0;
    for (let i = 0; i < lyrics.lines.length; i++) {
      if (lyrics.lines[i].timeMs <= effectiveTime) idx = i;
      else break;
    }
    return idx;
  }, [lyrics, positionMs, lyricsOffsetMs]);

  useEffect(() => {
    linePositionsRef.current = {};
    manualScrollUntilRef.current = 0;
    lyricsScrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [currentTrack?.id, lyrics?.activeCandidateId]);

  useEffect(() => {
    if (!visible || tab !== "lyrics" || !lyrics?.synced || activeLyricIndex < 0) {
      return;
    }
    if (Date.now() < manualScrollUntilRef.current) return;
    const y = linePositionsRef.current[activeLyricIndex];
    if (typeof y !== "number") return;
    const offset = Math.max(0, y - lyricsViewportHeightRef.current * 0.35);
    lyricsScrollRef.current?.scrollTo({ y: offset, animated: true });
  }, [activeLyricIndex, tab, visible, lyrics?.synced]);

  if (!currentTrack) return null;

  const isLiked = likedIds.has(currentTrack.id);
  const displayedPositionMs = isSeeking ? seekPreviewMs : positionMs;
  const progress =
    durationMs > 0 ? Math.min(1, Math.max(0, displayedPositionMs / durationMs)) : 0;

  const baseLyricFont =
    lyricsSize === "compact" ? 18 : lyricsSize === "large" ? 24 : 21;
  const activeLyricFont =
    lyricsViewMode === "cinematic" ? baseLyricFont + 4 : baseLyricFont + 2;

  const streamLabel = activeStreamCodec
    ? `${isOfflinePlayback ? "OFFLINE · " : isDataSaverStream ? "AHORRO · " : ""}${activeStreamCodec.toUpperCase()}${activeStreamBitrate ? ` · ${Math.round(activeStreamBitrate / 1000)} kbps` : ""}`
    : null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={close}
    >
      <ThemeBackground variant="player">
        {artworkPalette ? (
          <LinearGradient
            pointerEvents="none"
            colors={[`${artworkPalette.darkBg}CC`, "rgba(6,8,10,0.45)", "rgba(6,8,10,0.92)"]}
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        <SafeAreaView style={styles.flex} edges={["top", "bottom"]}>
          {/* Header */}
          <View style={styles.topBar}>
            <Pressable onPress={close} hitSlop={12} style={styles.iconBtn}>
              <Ionicons name="chevron-down" size={28} color={c.textPrimary} />
            </Pressable>

            <View style={styles.tabs}>
              {(
                [
                  { key: "player", label: "Pista" },
                  { key: "lyrics", label: "Letra" },
                  { key: "zen", label: "Zen" },
                  { key: "queue", label: "Cola" },
                ] as { key: PlayerTab; label: string }[]
              ).map((t) => (
                <Pressable
                  key={t.key}
                  style={[
                    styles.tabPill,
                    tab === t.key && { backgroundColor: c.bgToolboxActive },
                  ]}
                  onPress={() => setTab(t.key)}
                >
                  <Text
                    style={[
                      styles.tabText,
                      { color: tab === t.key ? c.accentPrimary : c.textSecondary },
                    ]}
                  >
                    {t.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Pressable
              onPress={() => openPlaylistModal(currentTrack)}
              hitSlop={12}
              style={styles.iconBtn}
            >
              <Ionicons name="ellipsis-horizontal" size={24} color={c.textPrimary} />
            </Pressable>
          </View>

          {tab === "player" ? (
            <View style={styles.playerBody}>
              {/* Artwork (with spinning Vinyl + Tonearm on Nocturne Vinyl theme) */}
              <View style={styles.artWrap}>
                {isVinylMode ? (
                  <View style={{ width: artSize, height: artSize, alignItems: "center", justifyContent: "center" }}>
                    <Animated.View
                      style={{
                        width: artSize,
                        height: artSize,
                        borderRadius: artSize / 2,
                        backgroundColor: "#0c0c0e",
                        borderWidth: 2,
                        borderColor: "rgba(255,255,255,0.12)",
                        alignItems: "center",
                        justifyContent: "center",
                        transform: [{ rotate: vinylRotate }],
                        shadowColor: activeAccent,
                        shadowOpacity: 0.35,
                        shadowRadius: 24,
                        elevation: 10,
                      }}
                    >
                      <View
                        style={{
                          width: artSize * 0.84,
                          height: artSize * 0.84,
                          borderRadius: (artSize * 0.84) / 2,
                          borderWidth: 1,
                          borderColor: "rgba(255,255,255,0.06)",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {currentTrack.cover?.url ? (
                          <Image
                            source={{ uri: currentTrack.cover.url }}
                            style={{
                              width: artSize * 0.56,
                              height: artSize * 0.56,
                              borderRadius: (artSize * 0.56) / 2,
                            }}
                          />
                        ) : (
                          <Ionicons name="musical-notes" size={44} color={activeAccent} />
                        )}
                      </View>
                      <View
                        style={{
                          position: "absolute",
                          width: 18,
                          height: 18,
                          borderRadius: 9,
                          backgroundColor: "#0c0c0e",
                          borderWidth: 2,
                          borderColor: activeAccent,
                        }}
                      />
                    </Animated.View>
                    {/* Tonearm */}
                    <Animated.View
                      pointerEvents="none"
                      style={{
                        position: "absolute",
                        top: -10,
                        right: 4,
                        width: 8,
                        height: artSize * 0.5,
                        borderRadius: 4,
                        backgroundColor: "#d4d4d8",
                        transformOrigin: "top center",
                        transform: [{ rotate: tonearmRotate }],
                        alignItems: "center",
                      }}
                    >
                      <View
                        style={{
                          width: 18,
                          height: 18,
                          borderRadius: 9,
                          backgroundColor: activeAccent,
                          marginTop: -6,
                        }}
                      />
                    </Animated.View>
                  </View>
                ) : currentTrack.cover?.url ? (
                  <Image
                    source={{ uri: currentTrack.cover.url }}
                    style={[
                      styles.artwork,
                      {
                        width: artSize,
                        height: artSize,
                        backgroundColor: c.bgElevated,
                        borderColor: artworkPalette ? `${artworkPalette.accent}66` : c.borderPrimary,
                      },
                    ]}
                  />
                ) : (
                  <View
                    style={[
                      styles.artwork,
                      styles.artFallback,
                      {
                        width: artSize,
                        height: artSize,
                        backgroundColor: c.bgElevated,
                        borderColor: c.borderPrimary,
                      },
                    ]}
                  >
                    <Ionicons
                      name="musical-notes"
                      size={Math.round(artSize * 0.28)}
                      color={activeAccent}
                    />
                  </View>
                )}
                {streamLabel ? (
                  <View
                    style={[
                      styles.qualityBadge,
                      {
                        backgroundColor: c.bgGlass,
                        borderColor: c.borderPrimary,
                      },
                    ]}
                  >
                    <Text style={[styles.qualityText, { color: c.textSecondary }]}>
                      {streamLabel}
                    </Text>
                  </View>
                ) : null}
              </View>

              {/* Title & like */}
              <View style={styles.metaRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.title, { color: c.textPrimary }]} numberOfLines={2}>
                    {currentTrack.title}
                  </Text>
                  <Pressable
                    disabled={!currentTrack.artists?.[0]?.id || currentTrack.artists[0].id === "unknown"}
                    onPress={() => {
                      const artistId = currentTrack.artists?.[0]?.id;
                      if (!artistId || artistId === "unknown") return;
                      close();
                      navigateToSharedEntity({ type: "artist", id: artistId });
                    }}
                  >
                    <Text style={[styles.artist, { color: c.textSecondary }]} numberOfLines={1}>
                      {formatArtists(currentTrack.artists)}
                    </Text>
                  </Pressable>
                </View>
                <Pressable
                  onPress={() => {
                    const ytUrl = `https://music.youtube.com/watch?v=${encodeURIComponent(currentTrack.id)}`;
                    void Share.share({
                      title: currentTrack.title,
                      message: `${currentTrack.title} — ${formatArtists(currentTrack.artists)}\n${ytUrl}\nspoplayer://track?id=${encodeURIComponent(currentTrack.id)}`,
                    }).catch(() => {});
                  }}
                  hitSlop={10}
                  style={{ marginRight: 12 }}
                  accessibilityRole="button"
                  accessibilityLabel="Compartir canción"
                >
                  <Ionicons name="share-social-outline" size={23} color={c.textSecondary} />
                </Pressable>
                <Pressable
                  onPress={() =>
                    void toggleLike(currentTrack).catch((e) =>
                      Alert.alert(
                        "Inicia sesión",
                        e instanceof Error ? e.message : "Error",
                      ),
                    )
                  }
                  hitSlop={12}
                >
                  <Ionicons
                    name={isLiked ? "heart" : "heart-outline"}
                    size={28}
                    color={isLiked ? c.accentPrimary : c.textSecondary}
                  />
                </Pressable>
              </View>

              {error ? (
                <Text style={[styles.errorText, { color: c.accentDanger }]}>{error}</Text>
              ) : null}

              {/* Seek bar (tap or drag) */}
              <View style={styles.seekSection}>
                <View
                  style={styles.seekTouchArea}
                  onLayout={(e) => {
                    barWidthRef.current = Math.max(1, e.nativeEvent.layout.width);
                  }}
                  onStartShouldSetResponder={() => durationMs > 0}
                  onMoveShouldSetResponder={() => durationMs > 0}
                  onResponderTerminationRequest={() => false}
                  onResponderGrant={updateSeekPreview}
                  onResponderMove={updateSeekPreview}
                  onResponderRelease={commitSeek}
                  onResponderTerminate={() => setIsSeeking(false)}
                >
                  <View style={styles.seekTrack} pointerEvents="none">
                    <View
                      style={[
                        styles.seekFill,
                        { width: `${progress * 100}%`, backgroundColor: c.accentPrimary },
                      ]}
                    />
                    <View
                      style={[
                        styles.seekThumb,
                        isSeeking && styles.seekThumbActive,
                        { left: `${progress * 100}%`, backgroundColor: c.accentPrimary },
                      ]}
                    />
                  </View>
                </View>
                <View style={styles.timeRow}>
                  <Text style={[styles.timeText, { color: c.textSecondary }]}>
                    {formatDuration(displayedPositionMs)}
                  </Text>
                  <Text style={[styles.timeText, { color: c.textSecondary }]}>
                    {formatDuration(durationMs)}
                  </Text>
                </View>
              </View>

              {/* Main Controls */}
              <View style={styles.controlsRow}>
                <Pressable
                  onPress={toggleShuffle}
                  style={styles.controlIconBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Aleatorio"
                >
                  <Ionicons
                    name="shuffle"
                    size={22}
                    color={shuffle ? c.accentPrimary : c.textSecondary}
                  />
                </Pressable>

                <Pressable
                  onPress={() => void previous()}
                  style={styles.controlIconBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Anterior"
                >
                  <Ionicons name="play-skip-back" size={30} color={c.textPrimary} />
                </Pressable>

                <Pressable
                  style={({ pressed }) => [
                    styles.mainPlayBtn,
                    {
                      width: playBtnSize,
                      height: playBtnSize,
                      borderRadius: playBtnSize / 2,
                      backgroundColor: c.accentPrimary,
                      opacity: pressed ? 0.88 : 1,
                    },
                  ]}
                  onPress={togglePlay}
                  accessibilityRole="button"
                  accessibilityLabel={isPlaying ? "Pausar" : "Reproducir"}
                >
                  {isLoading || isBuffering ? (
                    <ActivityIndicator size="large" color={c.btnPrimaryText} />
                  ) : (
                    <Ionicons
                      name={isPlaying ? "pause" : "play"}
                      size={32}
                      color={c.btnPrimaryText}
                      style={!isPlaying ? { marginLeft: 3 } : undefined}
                    />
                  )}
                </Pressable>

                <Pressable
                  onPress={() => void next(false)}
                  style={styles.controlIconBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Siguiente"
                >
                  <Ionicons name="play-skip-forward" size={30} color={c.textPrimary} />
                </Pressable>

                <Pressable
                  onPress={cycleRepeat}
                  style={styles.controlIconBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Repetir"
                >
                  <Ionicons
                    name="repeat"
                    size={22}
                    color={repeat !== "off" ? c.accentPrimary : c.textSecondary}
                  />
                  {repeat === "one" ? (
                    <View
                      style={[
                        styles.repeatOneBadge,
                        { backgroundColor: c.accentPrimary },
                      ]}
                    >
                      <Text style={[styles.repeatOneText, { color: c.btnPrimaryText }]}>
                        1
                      </Text>
                    </View>
                  ) : null}
                </Pressable>
              </View>

              {/* Desktop-parity Quick Actions Row */}
              <View style={styles.quickToolsRow}>
                <Pressable
                  style={[
                    styles.toolPill,
                    {
                      backgroundColor:
                        Math.abs(playbackRate - 1) > 0.01
                          ? c.bgToolboxActive
                          : "rgba(255,255,255,0.06)",
                    },
                  ]}
                  onPress={() => setExtrasTab("speed")}
                >
                  <Ionicons
                    name="speedometer-outline"
                    size={16}
                    color={
                      Math.abs(playbackRate - 1) > 0.01
                        ? c.accentPrimary
                        : c.textSecondary
                    }
                  />
                  <Text
                    style={[
                      styles.toolText,
                      {
                        color:
                          Math.abs(playbackRate - 1) > 0.01
                            ? c.accentPrimary
                            : c.textSecondary,
                      },
                    ]}
                  >
                    {playbackRate.toFixed(2).replace(/\.00$/, "")}×
                  </Text>
                </Pressable>

                <Pressable
                  style={[
                    styles.toolPill,
                    {
                      backgroundColor:
                        sleepTimerType !== null
                          ? c.bgToolboxActive
                          : "rgba(255,255,255,0.06)",
                    },
                  ]}
                  onPress={() => setExtrasTab("sleep")}
                >
                  <Ionicons
                    name={sleepTimerType !== null ? "moon" : "moon-outline"}
                    size={16}
                    color={sleepTimerType !== null ? c.accentPrimary : c.textSecondary}
                  />
                  <Text
                    style={[
                      styles.toolText,
                      {
                        color:
                          sleepTimerType !== null ? c.accentPrimary : c.textSecondary,
                      },
                    ]}
                  >
                    {sleepTimerType === "end_of_track"
                      ? "Fin pista"
                      : sleepTimerType
                        ? `${sleepTimerType}m`
                        : "Sueño"}
                  </Text>
                </Pressable>

                <Pressable
                  style={[
                    styles.toolPill,
                    {
                      backgroundColor: eqEnabled
                        ? c.bgToolboxActive
                        : "rgba(255,255,255,0.06)",
                    },
                  ]}
                  onPress={() => setExtrasTab("eq")}
                >
                  <Ionicons
                    name="options-outline"
                    size={16}
                    color={eqEnabled ? c.accentPrimary : c.textSecondary}
                  />
                  <Text
                    style={[
                      styles.toolText,
                      { color: eqEnabled ? c.accentPrimary : c.textSecondary },
                    ]}
                  >
                    EQ
                  </Text>
                </Pressable>

                <Pressable
                  style={[styles.toolPill, { backgroundColor: "rgba(255,255,255,0.06)" }]}
                  onPress={() => setExtrasTab("volume")}
                >
                  <Ionicons
                    name={muted ? "volume-mute" : "volume-medium-outline"}
                    size={16}
                    color={muted ? c.accentDanger : c.textSecondary}
                  />
                  <Text
                    style={[
                      styles.toolText,
                      { color: muted ? c.accentDanger : c.textSecondary },
                    ]}
                  >
                    {muted ? "Mute" : "Vol"}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : tab === "lyrics" ? (
            <View
              style={styles.lyricsWrap}
              onLayout={(e) => {
                lyricsViewportHeightRef.current = e.nativeEvent.layout.height;
              }}
            >
              {/* Source & sync offset toolbar */}
              {lyrics && !lyricsLoading ? (
                <View style={styles.lyricsToolbar}>
                  <Pressable
                    style={[
                      styles.lyricsToolChip,
                      { backgroundColor: c.bgElevated, borderColor: c.borderPrimary },
                    ]}
                    onPress={() => setSourceModalVisible(true)}
                  >
                    <Ionicons name="layers-outline" size={14} color={c.accentPrimary} />
                    <Text
                      style={[styles.lyricsToolText, { color: c.textPrimary }]}
                      numberOfLines={1}
                    >
                      {lyrics.source} ({lyrics.candidates.length})
                    </Text>
                  </Pressable>

                  {lyrics.synced ? (
                    <View style={styles.offsetControls}>
                      <Pressable
                        onPress={() => adjustLyricsOffset(-250)}
                        style={[styles.offsetBtn, { backgroundColor: c.bgElevated }]}
                      >
                        <Text style={[styles.offsetText, { color: c.textPrimary }]}>
                          −
                        </Text>
                      </Pressable>
                      <Pressable onPress={resetLyricsOffset}>
                        <Text
                          style={[
                            styles.offsetLabel,
                            {
                              color:
                                lyricsOffsetMs !== 0
                                  ? c.accentPrimary
                                  : c.textSecondary,
                            },
                          ]}
                        >
                          {lyricsOffsetMs === 0
                            ? "0.0s"
                            : `${lyricsOffsetMs > 0 ? "+" : ""}${(lyricsOffsetMs / 1000).toFixed(2)}s`}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => adjustLyricsOffset(250)}
                        style={[styles.offsetBtn, { backgroundColor: c.bgElevated }]}
                      >
                        <Text style={[styles.offsetText, { color: c.textPrimary }]}>
                          +
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}

                  <Pressable
                    onPress={() => {
                      const body =
                        lyrics.synced && lyrics.lines.length > 0
                          ? lyrics.lines.map((l) => l.text).join("\n")
                          : lyrics.plain || "";
                      if (!body.trim()) return;
                      void Share.share({
                        title: `Letra — ${currentTrack.title}`,
                        message: `${currentTrack.title} — ${formatArtists(currentTrack.artists)}\n\n${body}`,
                      }).catch(() => {});
                    }}
                    style={[
                      styles.offsetBtn,
                      { backgroundColor: c.bgElevated, marginLeft: 4 },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Compartir letra"
                  >
                    <Ionicons name="share-outline" size={15} color={c.textPrimary} />
                  </Pressable>
                </View>
              ) : null}

              {lyricsLoading ? (
                <ActivityIndicator
                  color={c.accentPrimary}
                  size="large"
                  style={{ marginTop: 60 }}
                />
              ) : lyrics?.synced && lyrics.lines.length > 0 ? (
                <ScrollView
                  ref={lyricsScrollRef}
                  contentContainerStyle={styles.lyricsScroll}
                  onScrollBeginDrag={() => {
                    manualScrollUntilRef.current = Date.now() + 3500;
                  }}
                >
                  {lyrics.lines.map((line, i) => {
                    const active = i === activeLyricIndex;
                    const past = i < activeLyricIndex;
                    const inactiveOpacity = lyricsBlurInactive ? 0.24 : past ? 0.34 : 0.58;
                    return (
                      <Pressable
                        key={`${line.timeMs}-${i}`}
                        onLayout={(e) => {
                          linePositionsRef.current[i] = e.nativeEvent.layout.y;
                        }}
                        onPress={() => {
                          manualScrollUntilRef.current = 0;
                          void seekTo(Math.max(0, line.timeMs + lyricsOffsetMs));
                        }}
                      >
                        {active && line.words && line.words.length > 0 ? (
                          <Text
                            style={[
                              styles.lyricLine,
                              {
                                fontSize: activeLyricFont,
                                lineHeight: activeLyricFont + 9,
                                textAlign: lyricsAlign,
                              },
                            ]}
                          >
                            {line.words.map((w, wi) => {
                              const wordReached = positionMs + 120 - lyricsOffsetMs >= w.timeMs;
                              return (
                                <Text
                                  key={`${w.timeMs}-${wi}`}
                                  style={{
                                    color: wordReached ? activeAccent : "rgba(255,255,255,0.45)",
                                  }}
                                >
                                  {w.text}
                                  {wi < line.words!.length - 1 ? " " : ""}
                                </Text>
                              );
                            })}
                          </Text>
                        ) : (
                          <Text
                            style={[
                              styles.lyricLine,
                              {
                                fontSize: active ? activeLyricFont : baseLyricFont,
                                lineHeight: (active ? activeLyricFont : baseLyricFont) + 9,
                                color: active ? activeAccent : c.textPrimary,
                                opacity: active ? 1 : inactiveOpacity,
                                textAlign: lyricsAlign,
                              },
                            ]}
                          >
                            {line.text || "♪"}
                          </Text>
                        )}
                      </Pressable>
                    );
                  })}
                  <Text style={[styles.lyricsSource, { color: c.textTertiary }]}>
                    Fuente: {lyrics.source} · Toca una línea para saltar
                  </Text>
                </ScrollView>
              ) : lyrics?.plain ? (
                <ScrollView contentContainerStyle={styles.lyricsScroll}>
                  <Text
                    style={[
                      styles.plainLyrics,
                      {
                        color: c.textPrimary,
                        fontSize: baseLyricFont - 3,
                        textAlign: lyricsAlign,
                      },
                    ]}
                  >
                    {lyrics.plain}
                  </Text>
                  <Text style={[styles.lyricsSource, { color: c.textTertiary }]}>
                    Fuente: {lyrics.source}
                  </Text>
                </ScrollView>
              ) : (
                <View style={styles.emptyLyrics}>
                  <Ionicons name="mic-off-outline" size={40} color={c.textTertiary} />
                  <Text style={[styles.emptyLyricsText, { color: c.textSecondary }]}>
                    No hay letra disponible para esta canción.
                  </Text>
                </View>
              )}
            </View>
          ) : tab === "zen" ? (
            <ZenVisualizer />
          ) : (
            <FlatList
              data={queue}
              keyExtractor={(item, idx) => `${item.id}-${idx}`}
              contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 30 }}
              ListHeaderComponent={
                <View style={styles.queueHeaderRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.queueHeader, { color: c.textSecondary }]}>
                      Cola ({queue.length})
                    </Text>
                    {playbackContext ? (
                      <Text style={[styles.queueContext, { color: c.accentPrimary }]}>
                        {playbackContext}
                      </Text>
                    ) : null}
                  </View>
                  {queue.length > 1 ? (
                    <Pressable
                      onPress={() =>
                        Alert.alert("Limpiar cola", "¿Quitar las demás canciones de la cola?", [
                          { text: "Cancelar", style: "cancel" },
                          { text: "Limpiar", style: "destructive", onPress: clearQueue },
                        ])
                      }
                    >
                      <Text style={{ color: c.accentDanger, fontWeight: "700", fontSize: 13 }}>
                        Limpiar
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              }
              renderItem={({ item, index }) => {
                const active = index === currentIndex;
                return (
                  <Pressable
                    style={[
                      styles.queueRow,
                      active && { backgroundColor: c.bgToolboxActive },
                    ]}
                    onPress={() => void playTrack(item, queue, index)}
                  >
                    {item.cover?.url ? (
                      <Image
                        source={{ uri: queueThumbUri(item.cover.url) }}
                        style={[styles.queueCover, { backgroundColor: c.bgElevated }]}
                      />
                    ) : (
                      <View
                        style={[
                          styles.queueCover,
                          styles.artFallback,
                          { backgroundColor: c.bgElevated },
                        ]}
                      />
                    )}
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.queueTitle,
                          { color: active ? c.accentPrimary : c.textPrimary },
                        ]}
                        numberOfLines={1}
                      >
                        {item.title}
                      </Text>
                      <Text
                        style={[styles.queueArtist, { color: c.textSecondary }]}
                        numberOfLines={1}
                      >
                        {formatArtists(item.artists)}
                      </Text>
                    </View>
                    {active ? (
                      <Ionicons name="volume-high" size={18} color={c.accentPrimary} />
                    ) : (
                      <View style={styles.queueItemActions}>
                        {index > 0 ? (
                          <Pressable
                            onPress={(e) => {
                              e.stopPropagation();
                              moveQueueItem(index, index - 1);
                            }}
                            hitSlop={6}
                            style={styles.smallIconBtn}
                          >
                            <Ionicons name="chevron-up" size={16} color={c.textTertiary} />
                          </Pressable>
                        ) : null}
                        {index < queue.length - 1 ? (
                          <Pressable
                            onPress={(e) => {
                              e.stopPropagation();
                              moveQueueItem(index, index + 1);
                            }}
                            hitSlop={6}
                            style={styles.smallIconBtn}
                          >
                            <Ionicons name="chevron-down" size={16} color={c.textTertiary} />
                          </Pressable>
                        ) : null}
                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation();
                            removeFromQueue(index);
                          }}
                          hitSlop={6}
                          style={styles.smallIconBtn}
                        >
                          <Ionicons name="close-outline" size={19} color={c.textTertiary} />
                        </Pressable>
                      </View>
                    )}
                  </Pressable>
                );
              }}
            />
          )}
        </SafeAreaView>

        {extrasTab !== null ? (
          <PlayerExtrasSheet
            visible
            initialTab={extrasTab}
            onClose={() => setExtrasTab(null)}
          />
        ) : null}

        {/* Lyrics Source Switcher */}
        <Modal
          visible={sourceModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setSourceModalVisible(false)}
        >
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setSourceModalVisible(false)}
          >
            <Pressable
              style={[
                styles.sourceCard,
                { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
              ]}
              onPress={() => {}}
            >
              <Text style={[styles.sourceTitle, { color: c.textPrimary }]}>
                Fuentes de letra
              </Text>
              {(lyrics?.candidates ?? []).map((cand) => {
                const active = lyrics?.activeCandidateId === cand.id;
                return (
                  <Pressable
                    key={cand.id}
                    style={[
                      styles.sourceOption,
                      {
                        backgroundColor: active ? c.bgToolboxActive : c.bgElevated,
                        borderColor: active ? c.borderAccentSoft : c.borderPrimary,
                      },
                    ]}
                    onPress={() => {
                      selectLyricsCandidate(cand.id);
                      setSourceModalVisible(false);
                    }}
                  >
                    <Text
                      style={{
                        color: active ? c.accentPrimary : c.textPrimary,
                        fontSize: 13.5,
                        fontWeight: active ? "700" : "500",
                        flex: 1,
                      }}
                      numberOfLines={2}
                    >
                      {cand.label}
                    </Text>
                    {active ? (
                      <Ionicons name="checkmark" size={18} color={c.accentPrimary} />
                    ) : null}
                  </Pressable>
                );
              })}
            </Pressable>
          </Pressable>
        </Modal>
      </ThemeBackground>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    gap: 8,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  tabs: {
    flex: 1,
    maxWidth: 260,
    flexDirection: "row",
    backgroundColor: "rgba(255,255,255,0.06)",
    borderRadius: radii.pill,
    padding: 3,
  },
  tabPill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: radii.pill,
    alignItems: "center",
  },
  tabText: {
    fontSize: 12,
    fontWeight: "700",
  },
  playerBody: {
    flex: 1,
    justifyContent: "space-evenly",
    paddingHorizontal: spacing.xl,
    paddingBottom: 12,
  },
  artWrap: {
    alignItems: "center",
    justifyContent: "center",
  },
  artwork: {
    borderRadius: 22,
    borderWidth: 1,
  },
  artFallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  qualityBadge: {
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  qualityText: {
    fontSize: 11,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  title: {
    fontSize: 21,
    fontWeight: "800",
    letterSpacing: -0.4,
  },
  artist: {
    fontSize: 14.5,
    marginTop: 3,
  },
  errorText: {
    fontSize: 12.5,
    textAlign: "center",
  },
  seekSection: {
    gap: 4,
  },
  seekTouchArea: {
    paddingVertical: 14,
    justifyContent: "center",
  },
  seekTrack: {
    height: 4.5,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.16)",
    position: "relative",
  },
  seekFill: {
    height: "100%",
    borderRadius: 3,
  },
  seekThumb: {
    position: "absolute",
    top: -4.75,
    width: 14,
    height: 14,
    marginLeft: -7,
    borderRadius: 7,
  },
  seekThumbActive: {
    transform: [{ scale: 1.3 }],
  },
  timeRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  timeText: {
    fontSize: 12,
    fontVariant: ["tabular-nums"],
  },
  controlsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  controlIconBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  mainPlayBtn: {
    alignItems: "center",
    justifyContent: "center",
  },
  repeatOneBadge: {
    position: "absolute",
    top: 7,
    right: 6,
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  repeatOneText: {
    fontSize: 9,
    fontWeight: "900",
    lineHeight: 11,
  },
  quickToolsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
  },
  toolPill: {
    flex: 1,
    height: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    borderRadius: radii.pill,
  },
  toolText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  lyricsWrap: {
    flex: 1,
  },
  lyricsToolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingVertical: 8,
    gap: 8,
  },
  lyricsToolChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
    maxWidth: "56%",
  },
  lyricsToolText: {
    fontSize: 12,
    fontWeight: "700",
  },
  offsetControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  offsetBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  offsetText: {
    fontSize: 16,
    fontWeight: "700",
  },
  offsetLabel: {
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    minWidth: 44,
    textAlign: "center",
  },
  lyricsScroll: {
    paddingHorizontal: spacing.xxl,
    paddingVertical: 20,
    gap: 16,
  },
  lyricLine: {
    fontWeight: "700",
  },
  plainLyrics: {
    lineHeight: 27,
  },
  lyricsSource: {
    fontSize: 12,
    marginTop: 14,
    textAlign: "center",
  },
  emptyLyrics: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  emptyLyricsText: {
    fontSize: 14.5,
  },
  queueHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 12,
  },
  queueHeader: {
    fontSize: 13,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.7,
  },
  queueContext: {
    fontSize: 12,
    fontWeight: "600",
    marginTop: 2,
  },
  queueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: radii.lg,
  },
  queueCover: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
  },
  queueTitle: {
    fontSize: 14.5,
    fontWeight: "600",
  },
  queueArtist: {
    fontSize: 12.5,
    marginTop: 2,
  },
  queueItemActions: {
    flexDirection: "row",
    alignItems: "center",
  },
  smallIconBtn: {
    width: 28,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.68)",
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xxl,
  },
  sourceCard: {
    width: "100%",
    borderRadius: 20,
    padding: spacing.lg,
    borderWidth: 1,
    gap: 8,
  },
  sourceTitle: {
    fontSize: 17,
    fontWeight: "800",
    marginBottom: 4,
  },
  sourceOption: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radii.xl,
    borderWidth: 1,
    gap: 8,
  },
});
