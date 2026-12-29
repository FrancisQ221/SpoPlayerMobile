import React, { useMemo } from "react";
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
import Ionicons from "@expo/vector-icons/Ionicons";
import { getListBottomPadding, radii, spacing } from "@/theme";
import { getStatsSummary, useStatsStore } from "@/store/statsStore";
import { usePlayerStore } from "@/store/playerStore";
import { useThemeColors } from "@/store/settingsStore";
import { EmptyState } from "@/components/EmptyState";
import { ThemeBackground } from "@/components/ThemeBackground";
import type { SharedStackNavigationProp } from "@/navigation/types";

const DAY_LABELS = ["Madrugada", "Mañana", "Tarde", "Noche"];

export function StatsScreen() {
  const c = useThemeColors();
  const navigation = useNavigation<SharedStackNavigationProp>();
  const records = useStatsStore((s) => s.records);
  const clearStats = useStatsStore((s) => s.clearStats);
  const currentTrack = usePlayerStore((s) => s.currentTrack);

  const summary = useMemo(() => getStatsSummary(records), [records]);
  const maxSlot = Math.max(1, ...summary.timeOfDay);

  const confirmClear = () => {
    Alert.alert(
      "Borrar estadísticas",
      "¿Deseas reiniciar tu Cápsula Musical local?",
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Borrar", style: "destructive", onPress: clearStats },
      ],
    );
  };

  return (
    <ThemeBackground variant="gradient">
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <View style={styles.topBar}>
          <Pressable
            onPress={() => navigation.goBack()}
            hitSlop={10}
            style={styles.backBtn}
          >
            <Ionicons name="arrow-back" size={24} color={c.textPrimary} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: c.textPrimary }]}>
            Cápsula Musical
          </Text>
          {records.length > 0 ? (
            <Pressable onPress={confirmClear} hitSlop={10}>
              <Ionicons name="trash-outline" size={20} color={c.textSecondary} />
            </Pressable>
          ) : (
            <View style={{ width: 24 }} />
          )}
        </View>

        {records.length === 0 ? (
          <EmptyState
            icon="stats-chart-outline"
            title="Tu cápsula está vacía"
            subtitle="Escucha canciones al menos 30 segundos para empezar a registrar tus minutos, artistas favoritos y horarios."
          />
        ) : (
          <ScrollView
            contentContainerStyle={{
              padding: spacing.lg,
              paddingBottom: getListBottomPadding(Boolean(currentTrack)),
              gap: 14,
            }}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.kpiRow}>
              <View
                style={[
                  styles.kpiCard,
                  { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
                ]}
              >
                <Text style={[styles.kpiVal, { color: c.accentPrimary }]}>
                  {summary.totalPlays}
                </Text>
                <Text style={[styles.kpiLabel, { color: c.textSecondary }]}>
                  Reproducciones
                </Text>
              </View>
              <View
                style={[
                  styles.kpiCard,
                  { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
                ]}
              >
                <Text style={[styles.kpiVal, { color: c.accentPrimary }]}>
                  {summary.totalMinutes >= 60
                    ? `${summary.totalHours}h`
                    : `${summary.totalMinutes}m`}
                </Text>
                <Text style={[styles.kpiLabel, { color: c.textSecondary }]}>
                  Tiempo total
                </Text>
              </View>
              <View
                style={[
                  styles.kpiCard,
                  { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
                ]}
              >
                <Text style={[styles.kpiVal, { color: c.accentPrimary }]}>
                  {summary.uniqueArtists}
                </Text>
                <Text style={[styles.kpiLabel, { color: c.textSecondary }]}>
                  Artistas
                </Text>
              </View>
            </View>

            {summary.topTrack ? (
              <View
                style={[
                  styles.card,
                  { backgroundColor: c.bgSurface, borderColor: c.borderAccentSoft },
                ]}
              >
                <Text style={[styles.cardLabel, { color: c.accentPrimary }]}>
                  OBSESIÓN ACTUAL
                </Text>
                <View style={styles.obsessionRow}>
                  {summary.topTrack.coverUrl ? (
                    <Image
                      source={{ uri: summary.topTrack.coverUrl }}
                      style={styles.obsessionCover}
                    />
                  ) : (
                    <View
                      style={[
                        styles.obsessionCover,
                        { backgroundColor: c.bgElevated, alignItems: "center", justifyContent: "center" },
                      ]}
                    >
                      <Ionicons name="musical-note" size={24} color={c.accentPrimary} />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.itemTitle, { color: c.textPrimary }]} numberOfLines={1}>
                      {summary.topTrack.title}
                    </Text>
                    <Text style={[styles.itemSub, { color: c.textSecondary }]} numberOfLines={1}>
                      {summary.topTrack.artist} · {summary.topTrack.count} veces
                    </Text>
                  </View>
                </View>
              </View>
            ) : null}

            <View
              style={[
                styles.card,
                { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
              ]}
            >
              <Text style={[styles.cardTitle, { color: c.textPrimary }]}>
                Top Artistas
              </Text>
              {summary.topArtists.map((artist, i) => (
                <View key={artist.name} style={styles.listRow}>
                  <Text style={[styles.rank, { color: c.accentPrimary }]}>
                    {i + 1}
                  </Text>
                  <Text
                    style={[styles.itemTitle, { color: c.textPrimary, flex: 1 }]}
                    numberOfLines={1}
                  >
                    {artist.name}
                  </Text>
                  <Text style={[styles.itemSub, { color: c.textSecondary }]}>
                    {artist.count} plays
                  </Text>
                </View>
              ))}
            </View>

            <View
              style={[
                styles.card,
                { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
              ]}
            >
              <Text style={[styles.cardTitle, { color: c.textPrimary }]}>
                Top Canciones
              </Text>
              {summary.topTracks.map((track, i) => (
                <View key={track.id} style={styles.listRow}>
                  <Text style={[styles.rank, { color: c.accentPrimary }]}>
                    {i + 1}
                  </Text>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[styles.itemTitle, { color: c.textPrimary }]}
                      numberOfLines={1}
                    >
                      {track.title}
                    </Text>
                    <Text
                      style={[styles.itemSub, { color: c.textSecondary }]}
                      numberOfLines={1}
                    >
                      {track.artist}
                    </Text>
                  </View>
                  <Text style={[styles.itemSub, { color: c.textSecondary }]}>
                    {track.count}×
                  </Text>
                </View>
              ))}
            </View>

            <View
              style={[
                styles.card,
                { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
              ]}
            >
              <Text style={[styles.cardTitle, { color: c.textPrimary }]}>
                Horario de escucha
              </Text>
              {summary.timeOfDay.map((count, i) => (
                <View key={DAY_LABELS[i]} style={styles.slotRow}>
                  <Text style={[styles.slotLabel, { color: c.textSecondary }]}>
                    {DAY_LABELS[i]}
                  </Text>
                  <View style={[styles.slotTrack, { backgroundColor: c.bgElevated }]}>
                    <View
                      style={[
                        styles.slotFill,
                        {
                          width: `${(count / maxSlot) * 100}%`,
                          backgroundColor: c.accentPrimary,
                        },
                      ]}
                    />
                  </View>
                  <Text style={[styles.slotVal, { color: c.textPrimary }]}>
                    {count}
                  </Text>
                </View>
              ))}
            </View>
          </ScrollView>
        )}
      </SafeAreaView>
    </ThemeBackground>
  );
}

const styles = StyleSheet.create({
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
    backgroundColor: "rgba(0,0,0,0.3)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: "800",
  },
  kpiRow: {
    flexDirection: "row",
    gap: 10,
  },
  kpiCard: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 14,
    alignItems: "center",
    gap: 4,
  },
  kpiVal: {
    fontSize: 22,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  kpiLabel: {
    fontSize: 11.5,
    fontWeight: "600",
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: spacing.lg,
    gap: 12,
  },
  cardLabel: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "800",
  },
  obsessionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  obsessionCover: {
    width: 58,
    height: 58,
    borderRadius: radii.lg,
  },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  rank: {
    width: 20,
    fontSize: 15,
    fontWeight: "800",
    textAlign: "center",
  },
  itemTitle: {
    fontSize: 14.5,
    fontWeight: "700",
  },
  itemSub: {
    fontSize: 12.5,
  },
  slotRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  slotLabel: {
    width: 78,
    fontSize: 12.5,
    fontWeight: "600",
  },
  slotTrack: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
  },
  slotFill: {
    height: "100%",
    borderRadius: 4,
  },
  slotVal: {
    width: 28,
    textAlign: "right",
    fontSize: 12.5,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
});
