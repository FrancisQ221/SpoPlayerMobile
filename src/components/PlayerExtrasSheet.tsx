import React, { useEffect, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { radii, spacing } from "@/theme";
import { usePlayerStore } from "@/store/playerStore";
import {
  EQUALIZER_BANDS,
  EQUALIZER_PRESETS,
  useSettingsStore,
  useThemeColors,
} from "@/store/settingsStore";
import type { EqualizerPresetKey } from "@/types/models";

export type ExtrasTab = "speed" | "sleep" | "eq" | "volume";

interface PlayerExtrasSheetProps {
  visible: boolean;
  initialTab: ExtrasTab;
  onClose: () => void;
}

const SPEED_PRESETS = [
  { label: "0.75×", value: 0.75 },
  { label: "0.85× Slowed", value: 0.85 },
  { label: "1.0×", value: 1.0 },
  { label: "1.25×", value: 1.25 },
  { label: "1.5×", value: 1.5 },
  { label: "2.0×", value: 2.0 },
];

const SLEEP_OPTIONS: { label: string; value: number | "end_of_track" }[] = [
  { label: "En 15 minutos", value: 15 },
  { label: "En 30 minutos", value: 30 },
  { label: "En 45 minutos", value: 45 },
  { label: "En 1 hora", value: 60 },
  { label: "Al finalizar la canción", value: "end_of_track" },
];

const EQ_KEYS: EqualizerPresetKey[] = [
  "flat",
  "bass_boost",
  "treble_boost",
  "vocal",
  "electronic",
  "rock",
  "pop",
  "acoustic",
];

export function PlayerExtrasSheet({
  visible,
  initialTab,
  onClose,
}: PlayerExtrasSheetProps) {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<ExtrasTab>(initialTab);
  const [presetName, setPresetName] = useState("");
  const [remainingText, setRemainingText] = useState("");

  const playbackRate = useSettingsStore((s) => s.playbackRate);
  const isPitchLinked = useSettingsStore((s) => s.isPitchLinked);
  const keepSpeedAcrossTracks = useSettingsStore((s) => s.keepSpeedAcrossTracks);
  const volume = useSettingsStore((s) => s.volume);
  const muted = useSettingsStore((s) => s.muted);
  const patchSettings = useSettingsStore((s) => s.patch);

  const eqEnabled = useSettingsStore((s) => s.eqEnabled);
  const eqPreset = useSettingsStore((s) => s.eqPreset);
  const eqGains = useSettingsStore((s) => s.eqGains);
  const customEqPresets = useSettingsStore((s) => s.customEqPresets);
  const activeCustomEqId = useSettingsStore((s) => s.activeCustomEqId);
  const setEqPreset = useSettingsStore((s) => s.setEqPreset);
  const setEqBandGain = useSettingsStore((s) => s.setEqBandGain);
  const saveCustomEqPreset = useSettingsStore((s) => s.saveCustomEqPreset);
  const applyCustomEqPreset = useSettingsStore((s) => s.applyCustomEqPreset);
  const deleteCustomEqPreset = useSettingsStore((s) => s.deleteCustomEqPreset);
  const resetEq = useSettingsStore((s) => s.resetEq);

  const sleepTimerType = usePlayerStore((s) => s.sleepTimerType);
  const sleepTimerEnd = usePlayerStore((s) => s.sleepTimerEnd);
  const setSleepTimer = usePlayerStore((s) => s.setSleepTimer);
  const setPlaybackRate = usePlayerStore((s) => s.setPlaybackRate);
  const setIsPitchLinked = usePlayerStore((s) => s.setIsPitchLinked);
  const resetSpeed = usePlayerStore((s) => s.resetSpeed);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const toggleMute = usePlayerStore((s) => s.toggleMute);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, visible]);

  useEffect(() => {
    if (!visible || !sleepTimerEnd) {
      setRemainingText("");
      return;
    }
    const update = () => {
      const diff = Math.max(0, sleepTimerEnd - Date.now());
      const mins = Math.floor(diff / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setRemainingText(`${mins}:${String(secs).padStart(2, "0")}`);
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [visible, sleepTimerEnd]);

  if (!visible) return null;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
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
            <Text style={[styles.title, { color: c.textPrimary }]}>
              Controles de audio
            </Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={24} color={c.textSecondary} />
            </Pressable>
          </View>

          <View style={styles.tabs}>
            {(
              [
                { key: "speed", label: "Velocidad" },
                { key: "sleep", label: "Sueño" },
                { key: "eq", label: "EQ" },
                { key: "volume", label: "Volumen" },
              ] as { key: ExtrasTab; label: string }[]
            ).map((t) => {
              const active = tab === t.key;
              return (
                <Pressable
                  key={t.key}
                  onPress={() => setTab(t.key)}
                  style={[
                    styles.tabBtn,
                    {
                      backgroundColor: active
                        ? c.bgToolboxActive
                        : "rgba(255,255,255,0.05)",
                      borderColor: active ? c.borderAccentSoft : "transparent",
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.tabText,
                      { color: active ? c.accentPrimary : c.textSecondary },
                    ]}
                  >
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView style={{ maxHeight: 380 }} contentContainerStyle={{ gap: 14, paddingBottom: 16 }}>
            {tab === "speed" ? (
              <>
                <View style={styles.bigValueRow}>
                  <Pressable
                    style={[styles.stepBtn, { backgroundColor: c.bgElevated, borderColor: c.borderPrimary }]}
                    onPress={() => setPlaybackRate(playbackRate - 0.05)}
                  >
                    <Ionicons name="remove" size={20} color={c.textPrimary} />
                  </Pressable>
                  <Text style={[styles.bigValue, { color: c.accentPrimary }]}>
                    {playbackRate.toFixed(2)}×
                  </Text>
                  <Pressable
                    style={[styles.stepBtn, { backgroundColor: c.bgElevated, borderColor: c.borderPrimary }]}
                    onPress={() => setPlaybackRate(playbackRate + 0.05)}
                  >
                    <Ionicons name="add" size={20} color={c.textPrimary} />
                  </Pressable>
                </View>

                <View style={styles.chipsWrap}>
                  {SPEED_PRESETS.map((p) => {
                    const active = Math.abs(playbackRate - p.value) < 0.01;
                    return (
                      <Pressable
                        key={p.label}
                        onPress={() => setPlaybackRate(p.value)}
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
                          {p.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.switchRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: c.textPrimary }]}>
                      Corregir tono automáticamente
                    </Text>
                    <Text style={[styles.rowSub, { color: c.textSecondary }]}>
                      Desactívalo para efecto Slowed o Nightcore real.
                    </Text>
                  </View>
                  <Switch
                    value={isPitchLinked}
                    onValueChange={setIsPitchLinked}
                    trackColor={{ false: c.borderSecondary, true: c.accentPrimary }}
                  />
                </View>

                <View style={styles.switchRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: c.textPrimary }]}>
                      Mantener velocidad entre canciones
                    </Text>
                  </View>
                  <Switch
                    value={keepSpeedAcrossTracks}
                    onValueChange={(v) => patchSettings({ keepSpeedAcrossTracks: v })}
                    trackColor={{ false: c.borderSecondary, true: c.accentPrimary }}
                  />
                </View>

                <Pressable
                  style={[styles.secondaryBtn, { borderColor: c.borderSecondary }]}
                  onPress={resetSpeed}
                >
                  <Text style={[styles.secondaryBtnText, { color: c.textPrimary }]}>
                    Restablecer a 1.0×
                  </Text>
                </Pressable>
              </>
            ) : tab === "sleep" ? (
              <>
                {sleepTimerType !== null ? (
                  <View
                    style={[
                      styles.activeBanner,
                      {
                        backgroundColor: c.bgToolboxActive,
                        borderColor: c.borderAccentSoft,
                      },
                    ]}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Ionicons name="moon" size={18} color={c.accentPrimary} />
                      <Text style={[styles.rowTitle, { color: c.accentPrimary }]}>
                        {sleepTimerType === "end_of_track"
                          ? "Se detendrá al final de la pista"
                          : `Quedan ${remainingText}`}
                      </Text>
                    </View>
                    <Pressable onPress={() => setSleepTimer(null)}>
                      <Text style={{ color: c.accentDanger, fontWeight: "700" }}>
                        Cancelar
                      </Text>
                    </Pressable>
                  </View>
                ) : null}

                {SLEEP_OPTIONS.map((opt) => {
                  const selected = sleepTimerType === opt.value;
                  return (
                    <Pressable
                      key={String(opt.value)}
                      onPress={() => {
                        setSleepTimer(opt.value);
                        onClose();
                      }}
                      style={[
                        styles.optionRow,
                        {
                          backgroundColor: selected ? c.bgToolboxActive : c.bgElevated,
                          borderColor: selected ? c.borderAccentSoft : c.borderPrimary,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.rowTitle,
                          { color: selected ? c.accentPrimary : c.textPrimary },
                        ]}
                      >
                        {opt.label}
                      </Text>
                      {selected ? (
                        <Ionicons name="checkmark" size={20} color={c.accentPrimary} />
                      ) : null}
                    </Pressable>
                  );
                })}
                <Text style={[styles.hint, { color: c.textTertiary }]}>
                  Incluye desvanecimiento suave de volumen durante los últimos 45 segundos.
                </Text>
              </>
            ) : tab === "eq" ? (
              <>
                <View style={styles.switchRow}>
                  <Text style={[styles.rowTitle, { color: c.textPrimary }]}>
                    Ecualizador de 5 bandas
                  </Text>
                  <Switch
                    value={eqEnabled}
                    onValueChange={(v) => patchSettings({ eqEnabled: v })}
                    trackColor={{ false: c.borderSecondary, true: c.accentPrimary }}
                  />
                </View>

                <View
                  style={[
                    styles.infoNotice,
                    { backgroundColor: c.bgElevated, borderColor: c.borderPrimary },
                  ]}
                >
                  <Ionicons name="information-circle-outline" size={16} color={c.accentWarning} />
                  <Text style={[styles.infoNoticeText, { color: c.textSecondary }]}>
                    Los perfiles se guardan localmente. expo-audio no expone DSP de 5 bandas nativo en Android sin un módulo C++ adicional.
                  </Text>
                </View>

                <View style={styles.chipsWrap}>
                  {EQ_KEYS.map((key) => {
                    const active = eqEnabled && eqPreset === key && !activeCustomEqId;
                    return (
                      <Pressable
                        key={key}
                        onPress={() => setEqPreset(key)}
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
                          {EQUALIZER_PRESETS[key].label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.bandsRow}>
                  {EQUALIZER_BANDS.map((band, i) => {
                    const val = eqGains[i] ?? 0;
                    return (
                      <View key={band.freq} style={styles.bandCol}>
                        <Pressable
                          style={[styles.bandBtn, { backgroundColor: c.bgElevated }]}
                          onPress={() => setEqBandGain(i, val + 1)}
                        >
                          <Ionicons name="add" size={16} color={c.textPrimary} />
                        </Pressable>
                        <Text style={[styles.bandDb, { color: c.accentPrimary }]}>
                          {val > 0 ? `+${val}` : val}dB
                        </Text>
                        <View style={[styles.bandTrack, { backgroundColor: c.bgPanel }]}>
                          <View
                            style={[
                              styles.bandFill,
                              {
                                height: `${((val + 12) / 24) * 100}%`,
                                backgroundColor: eqEnabled ? c.accentPrimary : c.textTertiary,
                              },
                            ]}
                          />
                        </View>
                        <Text style={[styles.bandLabel, { color: c.textSecondary }]}>
                          {band.label}
                        </Text>
                        <Pressable
                          style={[styles.bandBtn, { backgroundColor: c.bgElevated }]}
                          onPress={() => setEqBandGain(i, val - 1)}
                        >
                          <Ionicons name="remove" size={16} color={c.textPrimary} />
                        </Pressable>
                      </View>
                    );
                  })}
                </View>

                <View style={styles.saveRow}>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        backgroundColor: c.bgElevated,
                        borderColor: c.borderPrimary,
                        color: c.textPrimary,
                      },
                    ]}
                    placeholder="Nombre del perfil..."
                    placeholderTextColor={c.textTertiary}
                    value={presetName}
                    onChangeText={setPresetName}
                  />
                  <Pressable
                    style={[styles.saveBtn, { backgroundColor: c.accentPrimary }]}
                    onPress={() => {
                      saveCustomEqPreset(presetName);
                      setPresetName("");
                    }}
                  >
                    <Text style={{ color: c.btnPrimaryText, fontWeight: "800" }}>
                      Guardar
                    </Text>
                  </Pressable>
                </View>

                {customEqPresets.map((cp) => {
                  const active = activeCustomEqId === cp.id;
                  return (
                    <View
                      key={cp.id}
                      style={[
                        styles.optionRow,
                        {
                          backgroundColor: active ? c.bgToolboxActive : c.bgElevated,
                          borderColor: active ? c.borderAccentSoft : c.borderPrimary,
                        },
                      ]}
                    >
                      <Pressable
                        style={{ flex: 1 }}
                        onPress={() => applyCustomEqPreset(cp.id)}
                      >
                        <Text
                          style={[
                            styles.rowTitle,
                            { color: active ? c.accentPrimary : c.textPrimary },
                          ]}
                        >
                          {cp.name}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => deleteCustomEqPreset(cp.id)}
                        hitSlop={8}
                      >
                        <Ionicons name="trash-outline" size={18} color={c.accentDanger} />
                      </Pressable>
                    </View>
                  );
                })}

                <Pressable
                  style={[styles.secondaryBtn, { borderColor: c.borderSecondary }]}
                  onPress={resetEq}
                >
                  <Text style={[styles.secondaryBtnText, { color: c.textPrimary }]}>
                    Restablecer EQ a plano
                  </Text>
                </Pressable>
              </>
            ) : (
              <>
                <View style={styles.bigValueRow}>
                  <Pressable
                    style={[styles.stepBtn, { backgroundColor: c.bgElevated, borderColor: c.borderPrimary }]}
                    onPress={() => setVolume(volume - 0.1)}
                  >
                    <Ionicons name="volume-low" size={20} color={c.textPrimary} />
                  </Pressable>
                  <Text style={[styles.bigValue, { color: c.accentPrimary }]}>
                    {muted ? "Silencio" : `${Math.round(volume * 100)}%`}
                  </Text>
                  <Pressable
                    style={[styles.stepBtn, { backgroundColor: c.bgElevated, borderColor: c.borderPrimary }]}
                    onPress={() => setVolume(volume + 0.1)}
                  >
                    <Ionicons name="volume-high" size={20} color={c.textPrimary} />
                  </Pressable>
                </View>

                <View style={styles.chipsWrap}>
                  {[0.25, 0.5, 0.75, 1].map((v) => {
                    const active = !muted && Math.abs(volume - v) < 0.03;
                    return (
                      <Pressable
                        key={v}
                        onPress={() => setVolume(v)}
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
                          {Math.round(v * 100)}%
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Pressable
                  style={[
                    styles.secondaryBtn,
                    {
                      borderColor: muted ? c.accentDanger : c.borderSecondary,
                      flexDirection: "row",
                      gap: 8,
                    },
                  ]}
                  onPress={toggleMute}
                >
                  <Ionicons
                    name={muted ? "volume-mute" : "volume-high-outline"}
                    size={18}
                    color={muted ? c.accentDanger : c.textPrimary}
                  />
                  <Text
                    style={[
                      styles.secondaryBtnText,
                      { color: muted ? c.accentDanger : c.textPrimary },
                    ]}
                  >
                    {muted ? "Reactivar sonido" : "Silenciar app"}
                  </Text>
                </Pressable>
              </>
            )}
          </ScrollView>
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
    paddingBottom: 28,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    marginBottom: 12,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: "800",
  },
  tabs: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 14,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radii.pill,
    borderWidth: 1,
    alignItems: "center",
  },
  tabText: {
    fontSize: 12,
    fontWeight: "700",
  },
  bigValueRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 20,
    paddingVertical: 8,
  },
  bigValue: {
    fontSize: 28,
    fontWeight: "800",
    minWidth: 110,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  chipsWrap: {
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
  activeBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 12,
    borderRadius: radii.xl,
    borderWidth: 1,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radii.xl,
    borderWidth: 1,
  },
  hint: {
    fontSize: 12,
    textAlign: "center",
    marginTop: 4,
  },
  infoNotice: {
    flexDirection: "row",
    gap: 8,
    padding: 10,
    borderRadius: radii.xl,
    borderWidth: 1,
    alignItems: "center",
  },
  infoNoticeText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 16,
  },
  bandsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
  },
  bandCol: {
    alignItems: "center",
    gap: 6,
    flex: 1,
  },
  bandBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  bandDb: {
    fontSize: 11,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  bandTrack: {
    width: 8,
    height: 76,
    borderRadius: 4,
    justifyContent: "flex-end",
    overflow: "hidden",
  },
  bandFill: {
    width: "100%",
    borderRadius: 4,
  },
  bandLabel: {
    fontSize: 10.5,
    fontWeight: "600",
  },
  saveRow: {
    flexDirection: "row",
    gap: 8,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: radii.xl,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  saveBtn: {
    paddingHorizontal: 16,
    borderRadius: radii.xl,
    justifyContent: "center",
  },
  secondaryBtn: {
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingVertical: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: {
    fontSize: 13.5,
    fontWeight: "700",
  },
});
