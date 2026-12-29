import React, { useEffect, useState } from "react";
import { Animated, Easing, Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { radii } from "@/theme";
import { useSettingsStore, useThemeColors } from "@/store/settingsStore";
import { usePlayerStore } from "@/store/playerStore";
import { formatArtists } from "@/types/models";

type ZenMode = "spectrum" | "waves" | "orbital" | "stardust";

const MODES: { key: ZenMode; label: string }[] = [
  { key: "spectrum", label: "Espectro" },
  { key: "waves", label: "Ondas" },
  { key: "orbital", label: "Aura" },
  { key: "stardust", label: "Polvo" },
];

const BAR_COUNT = 16;
const WAVE_COUNT = 12;
const PARTICLE_POSITIONS = [
  { x: -95, y: -60, s: 6 },
  { x: 85, y: -72, s: 5 },
  { x: -72, y: 74, s: 7 },
  { x: 98, y: 52, s: 5 },
  { x: 18, y: -96, s: 6 },
  { x: -28, y: 92, s: 4 },
  { x: -115, y: 8, s: 5 },
  { x: 112, y: -12, s: 6 },
];

export function ZenVisualizer() {
  const c = useThemeColors();
  const { width, height } = useWindowDimensions();
  const stageSize = Math.max(190, Math.min(width - 80, Math.round(height * 0.3), 256));
  const auraSize = Math.round(stageSize * 0.86);
  const orbitSize = Math.round(stageSize * 0.94);
  const coverSize = Math.round(stageSize * 0.61);
  const lowPower = useSettingsStore((s) => s.lowPowerVisuals);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const next = usePlayerStore((s) => s.next);
  const previous = usePlayerStore((s) => s.previous);

  const [mode, setMode] = useState<ZenMode>("spectrum");
  const [pulse] = useState(() => new Animated.Value(0));
  const [spin] = useState(() => new Animated.Value(0));
  const [bars] = useState(() =>
    Array.from({ length: BAR_COUNT }, () => new Animated.Value(0.25)),
  );

  useEffect(() => {
    if (!isPlaying || lowPower) {
      pulse.stopAnimation();
      spin.stopAnimation();
      bars.forEach((b) => b.stopAnimation());
      if (!isPlaying) {
        Animated.parallel(
          bars.map((b) =>
            Animated.timing(b, {
              toValue: 0.2,
              duration: 280,
              useNativeDriver: true,
            }),
          ),
        ).start();
      }
      return;
    }

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );

    const spinLoop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 18_000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );

    const barLoops = bars.map((val, i) => {
      const duration = 380 + ((i * 73) % 440);
      const peak = 0.45 + ((i * 37) % 55) / 100;
      const trough = 0.18 + ((i * 19) % 18) / 100;
      return Animated.loop(
        Animated.sequence([
          Animated.timing(val, {
            toValue: peak,
            duration,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(val, {
            toValue: trough,
            duration: duration + 90,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
      );
    });

    pulseLoop.start();
    spinLoop.start();
    barLoops.forEach((l) => l.start());

    return () => {
      pulseLoop.stop();
      spinLoop.stop();
      barLoops.forEach((l) => l.stop());
    };
  }, [isPlaying, lowPower, pulse, spin, bars]);

  const rotation = spin.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });
  const auraScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.95, 1.18],
  });
  const auraOpacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.22, 0.55],
  });

  if (!currentTrack) return null;

  return (
    <View style={styles.container}>
      <View style={styles.modeRow}>
        {MODES.map((m) => {
          const active = mode === m.key;
          return (
            <Pressable
              key={m.key}
              onPress={() => setMode(m.key)}
              style={[
                styles.modePill,
                {
                  backgroundColor: active ? c.bgToolboxActive : "rgba(255,255,255,0.06)",
                  borderColor: active ? c.borderAccentSoft : "transparent",
                },
              ]}
            >
              <Text
                style={[
                  styles.modeLabel,
                  { color: active ? c.accentPrimary : c.textSecondary },
                ]}
              >
                {m.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.stage, { width: stageSize, height: stageSize }]}>
        <Animated.View
          style={[
            styles.auraOuter,
            {
              width: auraSize,
              height: auraSize,
              borderRadius: auraSize / 2,
              borderColor: c.accentPrimary,
              backgroundColor: c.bgToolboxActive,
              transform: [{ scale: auraScale }],
              opacity: lowPower ? 0.25 : auraOpacity,
            },
          ]}
        />

        {mode === "orbital" ? (
          <Animated.View
            style={[
              styles.orbitRing,
              {
                width: orbitSize,
                height: orbitSize,
                borderRadius: orbitSize / 2,
                borderColor: c.accentSecondary,
                transform: [{ rotate: rotation }],
              },
            ]}
          >
            <View
              style={[
                styles.orbitDot,
                { left: orbitSize / 2 - 6, backgroundColor: c.accentPrimary },
              ]}
            />
            <View
              style={[
                styles.orbitDotBottom,
                { left: orbitSize / 2 - 5, backgroundColor: c.accentTertiary },
              ]}
            />
          </Animated.View>
        ) : null}

        {mode === "stardust"
          ? PARTICLE_POSITIONS.map((p, idx) => (
              <Animated.View
                key={idx}
                style={[
                  styles.particle,
                  {
                    width: p.s,
                    height: p.s,
                    borderRadius: p.s / 2,
                    backgroundColor: idx % 2 === 0 ? c.accentPrimary : c.accentTertiary,
                    transform: [
                      { translateX: p.x * (stageSize / 260) },
                      { translateY: p.y * (stageSize / 260) },
                      { scale: auraScale },
                    ],
                    opacity: lowPower ? 0.35 : auraOpacity,
                  },
                ]}
              />
            ))
          : null}

        <Animated.View
          style={[
            styles.coverFrame,
            {
              width: coverSize,
              height: coverSize,
              borderRadius: coverSize / 2,
              borderColor: c.borderAccentSoft,
              transform: mode === "orbital" ? [{ rotate: rotation }] : [{ scale: auraScale }],
            },
          ]}
        >
          {currentTrack.cover?.url ? (
            <Image source={{ uri: currentTrack.cover.url }} style={styles.cover} />
          ) : (
            <View style={[styles.cover, { backgroundColor: c.bgElevated, alignItems: "center", justifyContent: "center" }]}>
              <Ionicons name="musical-notes" size={44} color={c.accentPrimary} />
            </View>
          )}
        </Animated.View>
      </View>

      {mode === "spectrum" || mode === "waves" ? (
        <View style={styles.barsWrap}>
          {(mode === "spectrum" ? bars : bars.slice(0, WAVE_COUNT)).map((val, i) => (
            <Animated.View
              key={i}
              style={[
                mode === "spectrum" ? styles.bar : styles.waveBar,
                {
                  backgroundColor:
                    i % 3 === 0 ? c.accentPrimary : i % 3 === 1 ? c.accentSecondary : c.accentTertiary,
                  transform: [{ scaleY: val }],
                },
              ]}
            />
          ))}
        </View>
      ) : (
        <View style={{ height: 64 }} />
      )}

      <View style={styles.meta}>
        <Text style={[styles.title, { color: c.textPrimary }]} numberOfLines={1}>
          {currentTrack.title}
        </Text>
        <Text style={[styles.artist, { color: c.textSecondary }]} numberOfLines={1}>
          {formatArtists(currentTrack.artists)}
        </Text>
      </View>

      <View style={styles.controls}>
        <Pressable onPress={() => void previous()} hitSlop={12}>
          <Ionicons name="play-skip-back" size={28} color={c.textPrimary} />
        </Pressable>
        <Pressable
          onPress={togglePlay}
          style={[styles.playBtn, { backgroundColor: c.accentPrimary }]}
        >
          <Ionicons
            name={isPlaying ? "pause" : "play"}
            size={28}
            color={c.btnPrimaryText}
            style={!isPlaying ? { marginLeft: 3 } : undefined}
          />
        </Pressable>
        <Pressable onPress={() => void next(false)} hitSlop={12}>
          <Ionicons name="play-skip-forward" size={28} color={c.textPrimary} />
        </Pressable>
      </View>

      {lowPower ? (
        <Text style={[styles.lowPowerNote, { color: c.textTertiary }]}>
          Modo de bajo consumo visual activo
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  modeRow: {
    flexDirection: "row",
    gap: 8,
  },
  modePill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  modeLabel: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  stage: {
    width: 260,
    height: 260,
    alignItems: "center",
    justifyContent: "center",
  },
  auraOuter: {
    position: "absolute",
    width: 224,
    height: 224,
    borderRadius: 112,
    borderWidth: 1.5,
  },
  orbitRing: {
    position: "absolute",
    width: 244,
    height: 244,
    borderRadius: 122,
    borderWidth: 1.5,
    borderStyle: "dashed",
  },
  orbitDot: {
    position: "absolute",
    top: -6,
    left: 116,
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  orbitDotBottom: {
    position: "absolute",
    bottom: -5,
    left: 117,
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  particle: {
    position: "absolute",
  },
  coverFrame: {
    width: 158,
    height: 158,
    borderRadius: 79,
    borderWidth: 2,
    overflow: "hidden",
  },
  cover: {
    width: "100%",
    height: "100%",
  },
  barsWrap: {
    height: 64,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  bar: {
    width: 7,
    height: 60,
    borderRadius: 4,
  },
  waveBar: {
    width: 14,
    height: 44,
    borderRadius: 7,
  },
  meta: {
    alignItems: "center",
    gap: 4,
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
    textAlign: "center",
  },
  artist: {
    fontSize: 14,
  },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 32,
    marginBottom: 8,
  },
  playBtn: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
  },
  lowPowerNote: {
    fontSize: 11.5,
  },
});
