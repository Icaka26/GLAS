import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { ReportMap } from "../components/ReportMap";
import { categoryLabels, statusLabels } from "../components/mapLabels";
import { Card, Chip, IconTile, ScreenIntro } from "../components/ui";
import { fetchPublicMapReports } from "../services/api";
import { colors, styles } from "../theme";
import type { PublicMapReport } from "../types";

type Filter = "all" | "electricity" | "water" | "municipal";

const filters: { id: Filter; label: string; icon: "apps-outline" | "flash-outline" | "water-outline" | "business-outline" }[] = [
  { id: "all", label: "Всички", icon: "apps-outline" },
  { id: "electricity", label: "Ток", icon: "flash-outline" },
  { id: "water", label: "ВиК", icon: "water-outline" },
  { id: "municipal", label: "Община", icon: "business-outline" },
];

function categoryIcon(category: string) {
  if (category === "electricity") return "flash-outline" as const;
  if (category === "water") return "water-outline" as const;
  return "business-outline" as const;
}

function categoryTone(category: string): "accent" | "info" | "neutral" {
  if (category === "electricity") return "accent";
  if (category === "water") return "info";
  return "neutral";
}

export function MapScreen() {
  const [reports, setReports] = useState<PublicMapReport[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    setError("");
    try {
      setReports(await fetchPublicMapReports());
      setLoaded(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Картата не може да бъде заредена.");
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 5 * 60 * 1000);
    return () => clearInterval(timer);
  }, [load]);

  const visible = useMemo(
    () => (filter === "all" ? reports : reports.filter((report) => report.category === filter)),
    [filter, reports],
  );

  return (
    <SafeAreaView edges={["left", "right"]} style={styles.safe}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.scroll}>
        <ScreenIntro
          eyebrow="Публична карта · България"
          title="Сигнали около вас"
          description="Само сигнали от последните 24 часа. Позициите са приблизителни и всяка е непотвърдена."
          accessory={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Обнови картата"
              disabled={refreshing}
              onPress={() => void load()}
              style={({ pressed }) => [mapStyles.refreshButton, pressed && { opacity: 0.8 }]}
            >
              <Ionicons accessible={false} name="refresh-outline" size={18} color={colors.accent} />
            </Pressable>
          }
        />

        <View style={mapStyles.metaRow}>
          <View style={mapStyles.liveChip}>
            <View style={mapStyles.liveDot} />
            <Text style={mapStyles.liveText}>
              {loaded ? `${reports.length} ${reports.length === 1 ? "сигнал" : "сигнала"}` : "Зареждане"}
            </Text>
          </View>
          <Text style={mapStyles.metaText}>последни 24 часа</Text>
        </View>

        {error ? (
          <Card style={mapStyles.errorCard}>
            <Ionicons accessible={false} name="cloud-offline-outline" size={19} color={colors.red} />
            <Text style={[styles.error, { flex: 1 }]}>{error}</Text>
          </Card>
        ) : null}

        <View style={mapStyles.mapFrame}>
          <ReportMap reports={visible} />
          <View pointerEvents="none" style={mapStyles.mapOverlayTop}>
            <View style={mapStyles.mapChip}>
              <View style={mapStyles.flagMini}>
                <View style={[mapStyles.flagBar, { backgroundColor: "#E9E7DF" }]} />
                <View style={[mapStyles.flagBar, { backgroundColor: "#4C9A72" }]} />
                <View style={[mapStyles.flagBar, { backgroundColor: "#C4575D" }]} />
              </View>
              <Text style={mapStyles.mapChipText}>Само България</Text>
            </View>
          </View>
          <View pointerEvents="none" style={mapStyles.mapOverlayBottom}>
            <Text style={mapStyles.mapFootnote}>приблизително · ±1 км</Text>
          </View>
        </View>

        <View style={mapStyles.filters}>
          {filters.map((item) => {
            const active = filter === item.id;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setFilter(item.id)}
                style={[mapStyles.filter, active && mapStyles.filterActive]}
              >
                <Ionicons
                  accessible={false}
                  name={item.icon}
                  size={14}
                  color={active ? colors.accent : colors.faint}
                />
                <Text style={[mapStyles.filterText, active && mapStyles.filterTextActive]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={mapStyles.listHeader}>
          <Text style={mapStyles.listTitle}>Подадени сигнали</Text>
          <Text style={mapStyles.listCount}>{visible.length}</Text>
        </View>

        {loaded && visible.length === 0 ? (
          <Card style={mapStyles.emptyCard}>
            <View style={mapStyles.emptyIcon}>
              <Ionicons accessible={false} name="map-outline" size={22} color={colors.accent} />
            </View>
            <View style={mapStyles.emptyCopy}>
              <Text style={mapStyles.emptyTitle}>Няма сигнали за този период</Text>
              <Text style={mapStyles.emptyText}>
                Черновите и пробните снимки не се показват на обществената карта.
              </Text>
            </View>
          </Card>
        ) : null}

        {visible.map((report, index) => (
          <Card key={`${report.created_at}-${index}`} style={mapStyles.reportCard}>
            <View style={mapStyles.reportRow}>
              <IconTile icon={categoryIcon(report.category)} tone={categoryTone(report.category)} size={38} />
              <View style={mapStyles.reportCopy}>
                <Text style={mapStyles.reportTitle}>
                  {categoryLabels[report.category] ?? "Друг сигнал"}
                </Text>
                <Text style={mapStyles.reportPlace} numberOfLines={1}>
                  <Ionicons accessible={false} name="location-outline" size={11} color={colors.faint} />{" "}
                  {report.municipality}
                </Text>
              </View>
              <Chip
                label={statusLabels[report.status] ?? "Подаден"}
                tone={report.status === "Resolved" ? "success" : "neutral"}
              />
            </View>
            <View style={mapStyles.reportFooter}>
              <Text style={mapStyles.reportDate}>{new Date(report.created_at).toLocaleString("bg-BG")}</Text>
              <Text style={mapStyles.reportUnverified}>Непотвърден</Text>
            </View>
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const mapStyles = StyleSheet.create({
  refreshButton: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.raised,
  },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 16, marginBottom: 10 },
  liveChip: {
    minHeight: 28,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent },
  liveText: { color: colors.ink, fontSize: 12, fontWeight: "600" },
  metaText: { color: colors.faint, fontSize: 12 },
  errorCard: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginBottom: 12, padding: 14, borderColor: "#4A2326" },
  mapFrame: {
    height: 400,
    overflow: "hidden",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.raised,
  },
  mapOverlayTop: { position: "absolute", top: 12, left: 12 },
  mapChip: {
    minHeight: 28,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 9,
    borderRadius: 8,
    backgroundColor: "rgba(9, 11, 15, 0.82)",
    borderWidth: 1,
    borderColor: "rgba(245, 243, 237, 0.12)",
  },
  flagMini: { width: 15, height: 10, borderRadius: 2, overflow: "hidden" },
  flagBar: { flex: 1 },
  mapChipText: { color: colors.ink, fontSize: 11, fontWeight: "600" },
  mapOverlayBottom: { position: "absolute", bottom: 12, right: 12 },
  mapFootnote: {
    color: colors.muted,
    fontSize: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: "rgba(9, 11, 15, 0.82)",
    overflow: "hidden",
  },
  filters: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  filter: {
    minHeight: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  filterActive: { borderColor: "#4A3A18", backgroundColor: colors.accentPale },
  filterText: { color: colors.faint, fontSize: 12, fontWeight: "500" },
  filterTextActive: { color: colors.accent, fontWeight: "600" },
  listHeader: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginTop: 24, marginBottom: 2 },
  listTitle: { color: colors.ink, fontSize: 16, fontWeight: "600" },
  listCount: { color: colors.faint, fontSize: 12, fontVariant: ["tabular-nums"] },
  emptyCard: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginTop: 12, padding: 16 },
  emptyIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.accentPale,
  },
  emptyCopy: { flex: 1, gap: 3 },
  emptyTitle: { color: colors.ink, fontSize: 14, fontWeight: "600" },
  emptyText: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  reportCard: { marginTop: 10, padding: 14, gap: 10 },
  reportRow: { flexDirection: "row", alignItems: "center", gap: 11 },
  reportCopy: { flex: 1, gap: 2 },
  reportTitle: { color: colors.ink, fontSize: 14, fontWeight: "600" },
  reportPlace: { color: colors.muted, fontSize: 12 },
  reportFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  reportDate: { color: colors.faint, fontSize: 11 },
  reportUnverified: { color: colors.faint, fontSize: 11 },
});
