import { useCallback, useEffect, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import type { Session } from "@supabase/supabase-js";
import { fetchHistory, fetchReportStatus } from "../services/api";
import { getDrafts } from "../services/drafts";
import { getTrackedReports, type TrackedReport } from "../services/tracking";
import { supabase } from "../services/supabase";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { colors, styles } from "../theme";
import type { LocalDraft, ReportSummary } from "../types";
import { Card, Chip, ScreenIntro, SectionHeading, Stat } from "../components/ui";

type Props = {
  session: Session | null;
  onLogin: () => void;
  onOpenLegal: () => void;
  onReviewDraft: (draft: LocalDraft) => void;
};

type StatusTone = "neutral" | "success" | "danger" | "info" | "accent";

const templateLabels: Record<string, string> = {
  VIK: "Авария ВиК",
  ELECTRICITY: "Авария електромрежа",
  MUNICIPALITY_APK: "Официален сигнал по чл. 107 АПК",
  ROAD_API: "Републиканска пътна мрежа",
};

function statusTone(status: string): StatusTone {
  const normalized = status.toLowerCase();
  if (
    normalized.includes("resolved")
    || normalized.includes("реш")
    || normalized.includes("acknowledged")
    || normalized.includes("sent")
  ) return "success";
  if (
    normalized.includes("failed")
    || normalized.includes("blocked")
    || normalized.includes("no duty")
    || normalized.includes("not configured")
  ) return "danger";
  if (normalized.includes("test")) return "info";
  if (normalized.includes("dispatch")) return "accent";
  return "neutral";
}

function initials(name?: string, email?: string | null): string {
  const source = (name ?? email ?? "Г").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

export function HistoryScreen({ session, onLogin, onOpenLegal, onReviewDraft }: Props) {
  const [history, setHistory] = useState<ReportSummary[]>([]);
  const [tracked, setTracked] = useState<TrackedReport[]>([]);
  const [drafts, setDrafts] = useState<LocalDraft[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    const [savedDrafts, savedTracked] = await Promise.all([getDrafts(), getTrackedReports()]);
    setDrafts(savedDrafts);
    if (session?.access_token) {
      try {
        setHistory(await fetchHistory(session.access_token));
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : "Историята не може да бъде заредена.");
      }
    } else {
      setHistory([]);
      let refreshFailed = false;
      const refreshed = await Promise.all(savedTracked.map(async (report) => {
        try {
          const status = await fetchReportStatus(report.id, report.token);
          return { ...report, ...status };
        } catch {
          refreshFailed = true;
          return report;
        }
      }));
      setTracked(refreshed);
      if (refreshFailed) setError("Някои статуси не можаха да се обновят. Проверете интернет връзката и опитайте отново.");
    }
  }, [session?.access_token]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 60_000);
    return () => clearInterval(timer);
  }, [load]);

  async function signOut() {
    await supabase?.auth.signOut();
  }

  async function exportApkPdf() {
    const reports = session ? history : tracked;
    const rows = reports.map((report) =>
      `<li>${"institution" in report ? report.institution ?? "" : ""} — ${report.status ?? ""}</li>`
    ).join("");
    const html = `
      <html lang="bg"><head><meta charset="utf-8"><title>Сигнал по чл. 107 от АПК</title></head>
      <body style="font-family:sans-serif;padding:32px">
        <h1>Сигнал по чл. 107 от Административнопроцесуалния кодекс</h1>
        <p>Подателят предлага незабавна проверка на описания инфраструктурен проблем.</p>
        <h2>Подадени сигнали</h2><ul>${rows || "<li>Няма подадени сигнали</li>"}</ul>
      </body></html>`;
    const file = await Print.printToFileAsync({ html });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, { mimeType: "application/pdf", dialogTitle: "Сигнал по чл. 107 от АПК" });
    }
  }

  const reports = session ? history : tracked;
  const completed = reports.filter((report) => statusTone(report.status) === "success").length;
  const pending = reports.length - completed;
  const metadata = session?.user.user_metadata ?? {};
  const fullName = typeof metadata.full_name === "string" ? metadata.full_name : undefined;
  const phone = typeof metadata.phone === "string" ? metadata.phone : undefined;

  return (
    <SafeAreaView edges={["left", "right"]} style={styles.safe}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.scroll}>
        <ScreenIntro
          eyebrow="История и проследяване"
          title="Моите сигнали"
          description={
            session
              ? "Сигналите, свързани с профила ви, и черновите на това устройство."
              : "Гост-сигналите се пазят само на това устройство."
          }
          accessory={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Обнови историята"
              onPress={() => void load()}
              style={historyStyles.iconButton}
            >
              <Ionicons accessible={false} name="refresh-outline" size={18} color={colors.accent} />
            </Pressable>
          }
        />

        {session ? (
          <Card style={historyStyles.profileCard}>
            <View style={historyStyles.avatar}>
              <Text style={historyStyles.avatarText}>{initials(fullName, session.user.email)}</Text>
            </View>
            <View style={historyStyles.profileCopy}>
              <Text style={historyStyles.profileName} numberOfLines={1}>
                {fullName ?? "Профил на гражданин"}
              </Text>
              <Text style={historyStyles.profileLine} numberOfLines={1}>{session.user.email}</Text>
              {phone ? <Text style={historyStyles.profileLine}>{phone}</Text> : null}
            </View>
            <Pressable accessibilityRole="button" onPress={() => void signOut()} hitSlop={8} style={historyStyles.signOutButton}>
              <Ionicons accessible={false} name="log-out-outline" size={18} color={colors.red} />
            </Pressable>
          </Card>
        ) : (
          <Card style={historyStyles.guestCard}>
            <View style={historyStyles.guestIcon}>
              <Ionicons accessible={false} name="person-add-outline" size={20} color={colors.accent} />
            </View>
            <View style={historyStyles.guestCopy}>
              <Text style={historyStyles.guestTitle}>Запазете историята си</Text>
              <Text style={historyStyles.guestText}>
                Създайте профил с име и телефон, за да намирате сигналите си при смяна на устройството.
              </Text>
              <Pressable onPress={onLogin} style={historyStyles.loginLink}>
                <Text style={historyStyles.loginLinkText}>Вход или регистрация</Text>
                <Ionicons accessible={false} name="arrow-forward" size={15} color={colors.accent} />
              </Pressable>
            </View>
          </Card>
        )}

        <Card style={historyStyles.statsCard}>
          <Stat value={String(reports.length)} label="Общо сигнали" />
          <View style={historyStyles.statDivider} />
          <Stat value={String(pending)} label="В процес" />
          <View style={historyStyles.statDivider} />
          <Stat value={String(completed)} label="Приключени" />
        </Card>

        <View style={historyStyles.toolbar}>
          <View style={historyStyles.mode}>
            <Ionicons
              accessible={false}
              name={session ? "person-circle-outline" : "phone-portrait-outline"}
              size={15}
              color={colors.faint}
            />
            <Text style={historyStyles.modeText}>{session ? "Профил" : "Гост режим"}</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={() => void exportApkPdf()} style={historyStyles.pdfButton}>
            <Ionicons accessible={false} name="document-text-outline" size={15} color={colors.accent} />
            <Text style={historyStyles.pdfText}>АПК PDF</Text>
          </Pressable>
        </View>

        {error ? (
          <Card style={historyStyles.errorCard}>
            <Ionicons accessible={false} name="alert-circle-outline" size={18} color={colors.red} />
            <Text style={[styles.error, { flex: 1 }]}>{error}</Text>
          </Card>
        ) : null}

        {reports.length === 0 ? (
          <Card style={historyStyles.emptyCard}>
            <View style={historyStyles.emptyIcon}>
              <Ionicons accessible={false} name="file-tray-outline" size={22} color={colors.muted} />
            </View>
            <View style={historyStyles.emptyCopy}>
              <Text style={historyStyles.emptyTitle}>Още няма подадени сигнали</Text>
              <Text style={historyStyles.emptyText}>
                {session
                  ? "Изпратените сигнали ще се появят тук със своя статус."
                  : "Изпратените като гост сигнали ще се показват на това устройство."}
              </Text>
            </View>
          </Card>
        ) : null}

        {!session
          ? tracked.map((report) => (
              <ReportCard
                key={report.id}
                title={report.institution}
                meta={`№ ${report.id.slice(0, 8)}`}
                status={report.status}
                templateType={report.template_type}
                emailStatus={report.status}
                smsStatus={report.sms_status}
                date={new Date(report.createdAt).toLocaleString("bg-BG")}
              />
            ))
          : null}
        {session
          ? history.map((report) => (
              <ReportCard
                key={report.id}
                title={report.institution}
                meta={`${report.category} · ${report.address || report.municipality}`}
                status={report.status}
                templateType={report.template_type ?? report.email_template_used}
                emailStatus={report.status}
                smsStatus={report.sms_status}
                date={new Date(report.created_at).toLocaleString("bg-BG")}
              />
            ))
          : null}

        <SectionHeading
          title="Чернови на устройството"
          caption="Пазят се локално, докато не ги изпратите или изтриете."
          action={<Text style={historyStyles.count}>{drafts.length}</Text>}
        />
        {drafts.length === 0 ? (
          <View style={historyStyles.emptyDraft}>
            <Ionicons accessible={false} name="document-text-outline" size={18} color={colors.faint} />
            <Text style={historyStyles.emptyDraftText}>Няма запазени чернови.</Text>
          </View>
        ) : null}
        {drafts.map((draft) => (
          <Pressable key={draft.id} onPress={() => onReviewDraft(draft)} style={historyStyles.draftCard}>
            <Image source={{ uri: draft.photoUri }} style={historyStyles.draftImage} />
            <View style={historyStyles.draftCopy}>
              <Text style={historyStyles.draftTitle}>
                {draft.isSample ? "Пробна снимка" : "Чернова на сигнал"}
              </Text>
              <Text style={historyStyles.draftDate}>{new Date(draft.createdAt).toLocaleString("bg-BG")}</Text>
            </View>
            <Ionicons accessible={false} name="chevron-forward" size={18} color={colors.faint} />
          </Pressable>
        ))}

        <Pressable accessibilityRole="button" onPress={onOpenLegal} style={historyStyles.legalLink}>
          <Ionicons accessible={false} name="shield-checkmark-outline" size={15} color={colors.faint} />
          <Text style={historyStyles.legalText}>Правила, поверителност и контакти</Text>
          <Ionicons accessible={false} name="open-outline" size={13} color={colors.faint} />
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function ReportCard({
  title,
  meta,
  status,
  templateType,
  emailStatus,
  smsStatus,
  date,
}: {
  title: string;
  meta: string;
  status: string;
  templateType?: string;
  emailStatus: string;
  smsStatus?: string;
  date: string;
}) {
  const tone = statusTone(status);
  const emailTone = statusTone(emailStatus);
  const smsTone = statusTone(smsStatus ?? "Pending");
  return (
    <Card style={historyStyles.reportCard}>
      <View style={historyStyles.reportHeader}>
        <Text style={historyStyles.reportTitle} numberOfLines={1}>{title}</Text>
        <Chip label={status} tone={tone} />
      </View>
      <Text style={historyStyles.reportMeta} numberOfLines={1}>{meta}</Text>
      {templateType ? (
        <Text style={historyStyles.reportMeta}>Шаблон: {templateLabels[templateType] ?? templateType}</Text>
      ) : null}
      <View style={historyStyles.deliveryPills}>
        <Chip
          label={`Официален имейл: ${emailTone === "danger" ? "Неуспешен" : emailTone === "accent" ? "Изпратен" : "В процес"}`}
          tone={emailTone}
        />
        <Chip
          label={`Автоматичен SMS: ${smsStatus ?? "Pending"}`}
          tone={smsTone}
        />
      </View>
      <Text style={historyStyles.reportDate}>{date}</Text>
    </Card>
  );
}

const historyStyles = StyleSheet.create({
  iconButton: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.raised,
  },
  profileCard: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 16, padding: 16 },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.accentPale,
    borderWidth: 1,
    borderColor: "#4A3A18",
  },
  avatarText: { color: colors.accent, fontSize: 16, fontWeight: "600" },
  profileCopy: { flex: 1, gap: 2 },
  profileName: { color: colors.ink, fontSize: 15, fontWeight: "600" },
  profileLine: { color: colors.muted, fontSize: 12 },
  signOutButton: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  guestCard: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginTop: 16, padding: 16 },
  guestIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.accentPale,
  },
  guestCopy: { flex: 1, gap: 5 },
  guestTitle: { color: colors.ink, fontSize: 14, fontWeight: "600" },
  guestText: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  loginLink: { minHeight: 32, flexDirection: "row", alignItems: "center", gap: 5, marginTop: 2 },
  loginLinkText: { color: colors.accent, fontSize: 13, fontWeight: "600" },
  statsCard: { flexDirection: "row", alignItems: "center", marginTop: 12, paddingVertical: 16, paddingHorizontal: 18 },
  statDivider: { width: 1, height: 30, backgroundColor: colors.border, marginHorizontal: 10 },
  toolbar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 20, marginBottom: 10 },
  mode: { flexDirection: "row", alignItems: "center", gap: 6 },
  modeText: { color: colors.faint, fontSize: 12, fontWeight: "500" },
  pdfButton: {
    minHeight: 34,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  pdfText: { color: colors.accent, fontSize: 12, fontWeight: "600" },
  errorCard: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginTop: 10, padding: 13, borderColor: "#4A2326" },
  emptyCard: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginTop: 10, padding: 16 },
  emptyIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.raised,
  },
  emptyCopy: { flex: 1, gap: 3 },
  emptyTitle: { color: colors.ink, fontSize: 14, fontWeight: "600" },
  emptyText: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  count: { color: colors.faint, fontSize: 12, fontVariant: ["tabular-nums"] },
  reportCard: { marginTop: 10, padding: 15, gap: 6 },
  reportHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  reportTitle: { flex: 1, color: colors.ink, fontSize: 14, fontWeight: "600" },
  reportMeta: { color: colors.muted, fontSize: 12 },
  deliveryPills: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 },
  reportDate: { color: colors.faint, fontSize: 11 },
  emptyDraft: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 14 },
  emptyDraftText: { color: colors.faint, fontSize: 12 },
  draftCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 10,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  draftImage: { width: 48, height: 48, borderRadius: 10, backgroundColor: colors.raised },
  draftCopy: { flex: 1, gap: 3 },
  draftTitle: { color: colors.ink, fontSize: 13, fontWeight: "600" },
  draftDate: { color: colors.faint, fontSize: 11 },
  legalLink: { minHeight: 42, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 24 },
  legalText: { color: colors.faint, fontSize: 12 },
});
