import { useEffect, useState } from "react";
import type { ComponentProps } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { EmergencyBanner } from "../components/EmergencyBanner";
import { GlasMascot } from "../components/GlasMascot";
import { Card, Chip, IconTile, PrimaryButton, SecondaryButton, SectionHeading } from "../components/ui";
import { severityLabels } from "../components/mapLabels";
import { analyzePhoto, chatAboutAnalysis, createReport, fetchAppConfig, type AppConfig } from "../services/api";
import {
  requestVoicePermission,
  startVoiceRecognition,
  useVoiceSpeechEvent,
  voiceInputAvailable,
} from "../services/voice";
import { removeDraft } from "../services/drafts";
import { addTrackedReport } from "../services/tracking";
import { colors, styles } from "../theme";
import type { Analysis, ChatTurn, LocalDraft, RoadContext, TemplateType } from "../types";
import NetInfo from "@react-native-community/netinfo";
import { queueDraft } from "../services/offlineQueue";

type Props = {
  draft: LocalDraft;
  accountEmail?: string;
  accountPhone?: string;
  accountAccessToken?: string;
  onOpenLegal: () => void;
  onBack: () => void;
  onSent: () => void;
};

type IconName = ComponentProps<typeof Ionicons>["name"];
type Tone = "accent" | "neutral" | "success" | "danger" | "info";

const categoryNames: Record<Analysis["category"], string> = {
  electricity: "Електричество",
  water: "ВиК",
  municipal: "Общинска инфраструктура",
  unknown: "Неопределена категория",
};

const categoryIcons: Record<Analysis["category"], IconName> = {
  electricity: "flash-outline",
  water: "water-outline",
  municipal: "business-outline",
  unknown: "help-circle-outline",
};

const templateLabels: Record<TemplateType, string> = {
  VIK: "Шаблон: Авария ВиК",
  ELECTRICITY: "Шаблон: Авария електромрежа",
  MUNICIPALITY_APK: "Шаблон: Официален сигнал по чл. 107 АПК",
  ROAD_API: "Шаблон: Републиканска пътна мрежа",
};

const photoAssessment: Record<
  Analysis["photo_assessment"],
  { title: string; note: string; tone: Tone; icon: IconName }
> = {
  no_obvious_issue: {
    title: "Не се виждат очевидни несъответствия",
    note: "Това не означава, че снимката е доказано истинска.",
    tone: "success",
    icon: "checkmark-circle-outline",
  },
  possible_manipulation: {
    title: "Възможни следи от редакция",
    note: "AI преценява, че изображението може да е редактирано или синтетично. Проверете го внимателно.",
    tone: "danger",
    icon: "warning-outline",
  },
  possible_location_mismatch: {
    title: "Възможно несъответствие с мястото",
    note: "Снимката може да не съответства на описания проблем или на GPS местоположението.",
    tone: "accent",
    icon: "location-outline",
  },
  uncertain: {
    title: "Не може да се прецени",
    note: "AI не разполага с достатъчно сигурни признаци за автентичност или място.",
    tone: "neutral",
    icon: "help-circle-outline",
  },
};

const roadOptions: { id: RoadContext; title: string; caption: string }[] = [
  { id: "local_road", title: "Общинска улица или път", caption: "Общината поддържа местната пътна мрежа." },
  { id: "national_road", title: "Републикански път", caption: "I, II или III клас, автомагистрала — АПИ." },
  { id: "other", title: "Друга общинска инфраструктура", caption: "Тротоар, осветление, парк, сграда." },
];

function severityTone(severity: string): Tone {
  if (severity === "critical") return "danger";
  if (severity === "high") return "danger";
  if (severity === "medium") return "accent";
  if (severity === "low") return "success";
  return "neutral";
}

export function ReviewAndRouteScreen({
  draft,
  accountEmail,
  accountPhone,
  accountAccessToken,
  onOpenLegal,
  onBack,
  onSent,
}: Props) {
  const legacySample = draft.isSample === true && draft.locationSource !== "device_gps";
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [busy, setBusy] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [english, setEnglish] = useState(false);
  const [email, setEmail] = useState(accountEmail ?? "");
  const [phone, setPhone] = useState(accountPhone ?? "");
  const [complaint, setComplaint] = useState("");
  const [success, setSuccess] = useState("");
  const [testSuccess, setTestSuccess] = useState("");
  const [roadContext, setRoadContext] = useState<RoadContext | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState("");
  const [chatInput, setChatInput] = useState("");
  const [chatTurns, setChatTurns] = useState<ChatTurn[]>([]);
  const [voiceListening, setVoiceListening] = useState(false);
  const [acceptedReportNotice, setAcceptedReportNotice] = useState(false);
  const [appConfig, setAppConfig] = useState<AppConfig | null>(null);
  const [configLoaded, setConfigLoaded] = useState(false);

  useVoiceSpeechEvent("result", (event) => {
    const transcript = event.results?.[0]?.transcript?.trim();
    if (transcript) setComplaint((value) => value ? `${value} ${transcript}` : transcript);
  });
  useVoiceSpeechEvent("end", () => setVoiceListening(false));

  async function startVoiceInput() {
    if (!voiceInputAvailable) {
      setError(
        "Гласовото въвеждане не е достъпно в Expo Go. Въведете текста ръчно или използвайте development build.",
      );
      return;
    }
    const granted = await requestVoicePermission();
    if (!granted) {
      setError("Разрешете микрофона, за да диктувате текста на български.");
      return;
    }
    setVoiceListening(true);
    startVoiceRecognition();
  }

  async function runAnalysis() {
    if (legacySample) {
      setAnalysis(null);
      setError("Тази стара примерна чернова има фиксирано тестово местоположение. Върнете се и заредете снимката отново, за да използваме GPS на устройството.");
      setBusy(false);
      return;
    }
    setBusy(true);
    setError("");
    setRoadContext(null);
    setChatTurns([]);
    setChatError("");
    setChatInput("");
    try {
      const result = await analyzePhoto(draft.photoUri, draft.location);
      setAnalysis(result);
      setComplaint(result.complaint_bg);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Анализът не бе успешен.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void runAnalysis();
    // A new draft always triggers a fresh analysis.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.id]);

  useEffect(() => {
    if (accountEmail) setEmail(accountEmail);
  }, [accountEmail]);

  useEffect(() => {
    if (accountPhone) setPhone(accountPhone);
  }, [accountPhone]);

  useEffect(() => {
    let active = true;
    void fetchAppConfig()
      .then((config) => {
        if (active) setAppConfig(config);
      })
      .catch(() => {
        if (active) setAppConfig(null);
      })
      .finally(() => {
        if (active) setConfigLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  async function sendChatMessage() {
    const message = chatInput.trim();
    if (!analysis || !message || chatBusy) return;

    setChatBusy(true);
    setChatError("");
    setChatInput("");
    try {
      const { reply } = await chatAboutAnalysis(
        analysis.analysis_id,
        draft.photoUri,
        message,
        chatTurns.slice(-8),
      );
      setChatTurns((turns) => [
        ...turns,
        { role: "user", content: message },
        { role: "assistant", content: reply },
      ]);
    } catch (reason) {
      setChatInput(message);
      setChatError(reason instanceof Error ? reason.message : "Чатът не можа да отговори.");
    } finally {
      setChatBusy(false);
    }
  }

  async function submit(testDelivery = false) {
    if (
      !analysis
      || (!testDelivery && !selectedRoute)
      || !email.trim()
      || !phone.trim()
      || complaint.trim().length < 10
      || !acceptedReportNotice
    ) return;
    setSending(true);
    setError("");
    try {
      const report = await createReport(
        analysis.analysis_id,
        email.trim(),
        phone.trim(),
        complaint.trim(),
        draft.photoUri,
        roadContext ?? undefined,
        accountAccessToken,
        testDelivery,
      );
      await addTrackedReport({
        id: report.id,
        token: report.tracking_token,
        status: report.status,
        institution: report.institution,
        template_type: report.template_type,
        email_template_used: report.template_type,
        sms_status: "Pending",
        createdAt: report.created_at,
      });
      await removeDraft(draft.id);
      if (testDelivery) {
        setTestSuccess(`Тестовото писмо е поставено на опашка до служебната поща, не до институцията. № ${report.id.slice(0, 8)}`);
      } else {
        setSuccess(`Сигналът е приет. Номер: ${report.id.slice(0, 8)} · статус: ${report.status}`);
      }
    } catch (reason) {
      const network = await NetInfo.fetch();
      if (network.isConnected === false || network.isInternetReachable === false) {
        await queueDraft({
          id: draft.id,
          photoUri: draft.photoUri,
          latitude: draft.location.latitude,
          longitude: draft.location.longitude,
          email: email.trim(),
          phone: phone.trim(),
          createdAt: draft.createdAt,
        });
        setSuccess("Сигналът е запазен в офлайн опашката и ще бъде синхронизиран при връзка.");
        setSending(false);
        return;
      }
      setError(reason instanceof Error ? reason.message : "Неуспешно изпращане.");
    } finally {
      setSending(false);
    }
  }

  const mapUrl = `https://maps.google.com/?q=${draft.location.latitude},${draft.location.longitude}`;
  const selectedRoute = analysis
    ? analysis.category === "municipal"
      ? roadContext ? analysis.route_options[roadContext] ?? null : null
      : analysis.route
    : null;
  const testOnly = draft.isTest === true || draft.isSample === true;
  const canSubmit = !testOnly
    && Boolean(selectedRoute?.available && selectedRoute.verified)
    && (analysis?.category !== "municipal" || roadContext !== null)
    && Boolean(email.trim())
    && /^\+359[0-9]{8,9}$/.test(phone.trim())
    && complaint.trim().length >= 10
    && acceptedReportNotice
    && appConfig?.live_dispatch_enabled === true
    && !sending;
  const canSendTest = Boolean(
    analysis && !analysis.emergency && !testOnly && email.trim()
    && /^\+359[0-9]{8,9}$/.test(phone.trim()) && complaint.trim().length >= 10
    && acceptedReportNotice && appConfig?.test_delivery_enabled === true && !sending
  );
  const assessment = analysis ? photoAssessment[analysis.photo_assessment] : null;

  return (
    <SafeAreaView edges={["left", "right"]} style={styles.safe}>
      <ScrollView style={styles.screen} contentContainerStyle={reviewStyles.content} keyboardShouldPersistTaps="handled">
        <View style={reviewStyles.topBar}>
          <Pressable accessibilityRole="button" accessibilityLabel="Назад към камерата" onPress={onBack} style={reviewStyles.backButton}>
            <Ionicons accessible={false} name="arrow-back" size={18} color={colors.ink} />
          </Pressable>
          <Text style={reviewStyles.topTitle}>Преглед на сигнала</Text>
          <View style={reviewStyles.topSpacer} />
        </View>

        <View style={reviewStyles.photoWrap}>
          <Image source={{ uri: draft.photoUri }} resizeMode="cover" style={reviewStyles.photo} />
          <View style={reviewStyles.photoTop}>
            <View style={reviewStyles.photoBadge}>
              <Ionicons accessible={false} name="scan-outline" size={13} color={colors.ink} />
              <Text style={reviewStyles.photoBadgeText}>AI анализ</Text>
            </View>
            {testOnly ? (
              <View style={[reviewStyles.photoBadge, reviewStyles.photoBadgeTest]}>
                <Text style={reviewStyles.photoBadgeTestText}>Само преглед</Text>
              </View>
            ) : null}
          </View>
          <View style={reviewStyles.photoBottom}>
            <Ionicons accessible={false} name="lock-closed-outline" size={12} color={colors.ink} />
            <Text style={reviewStyles.photoBottomText}>Изпраща се само след вашето потвърждение</Text>
          </View>
        </View>

        {testOnly ? (
          <Card style={reviewStyles.testBanner}>
            <Ionicons accessible={false} name="flask-outline" size={18} color={colors.accent} />
            <View style={reviewStyles.testBannerCopy}>
              <Text style={reviewStyles.testBannerTitle}>Пробен режим</Text>
              <Text style={reviewStyles.testBannerText}>
                Тази снимка се използва само за проверка на AI анализа. Сигналът не може да бъде изпратен.
              </Text>
            </View>
          </Card>
        ) : null}

        {busy ? (
          <Card style={reviewStyles.scanningCard}>
            <View style={reviewStyles.scanningIcon}>
              <GlasMascot state="scanning" size={24} />
            </View>
            <View style={reviewStyles.scanningCopy}>
              <Text style={reviewStyles.scanningTitle}>AI преглежда снимката</Text>
              <Text style={reviewStyles.scanningText}>
                Проверяваме категория, тежест и признаци за манипулация или несъответствие.
              </Text>
            </View>
            <ActivityIndicator color={colors.accent} />
          </Card>
        ) : null}

        {error ? (
          <Card style={reviewStyles.errorCard}>
            <View style={reviewStyles.errorHeader}>
              <IconTile icon="cloud-offline-outline" tone="danger" size={38} />
              <View style={reviewStyles.errorCopy}>
                <Text style={reviewStyles.errorTitle}>AI проверката не е достъпна</Text>
                <Text style={reviewStyles.errorText}>{error}</Text>
              </View>
            </View>
            {!legacySample ? (
              <SecondaryButton
                title="Опитай отново"
                icon="refresh-outline"
                onPress={() => void runAnalysis()}
                style={reviewStyles.retryButton}
              />
            ) : null}
            <Text style={reviewStyles.errorHint}>
              Ако тествате локално, уверете се, че API сървърът работи и EXPO_PUBLIC_API_URL сочи към него.
            </Text>
          </Card>
        ) : null}

        {analysis?.emergency ? (
          <View style={{ marginTop: 16 }}><EmergencyBanner reason={analysis.emergency_reason} /></View>
        ) : null}

        {analysis && !analysis.emergency ? (
          <>
            <Card style={reviewStyles.analysisCard}>
              <View style={reviewStyles.analysisHeader}>
                <IconTile
                  icon={categoryIcons[analysis.category]}
                  tone={analysis.category === "electricity" ? "accent" : analysis.category === "water" ? "info" : "neutral"}
                  size={42}
                />
                <View style={reviewStyles.analysisTitleGroup}>
                  <Text style={reviewStyles.analysisCategory}>{categoryNames[analysis.category]}</Text>
                  <Text style={reviewStyles.analysisConfidence}>
                    Увереност {Math.round(analysis.confidence * 100)}%
                  </Text>
                </View>
                <Chip
                  label={`Тежест: ${severityLabels[analysis.severity] ?? analysis.severity}`}
                  tone={severityTone(analysis.severity)}
                />
              </View>
              <View style={reviewStyles.confidenceTrack}>
                <View style={[reviewStyles.confidenceFill, { width: `${Math.round(analysis.confidence * 100)}%` }]} />
              </View>
              <Text style={reviewStyles.explanation}>
                {english ? analysis.explanation_en : analysis.explanation_bg}
              </Text>
              <View style={reviewStyles.inlineActions}>
                <Pressable onPress={() => setEnglish((value) => !value)} hitSlop={8}>
                  <Text style={reviewStyles.link}>{english ? "Покажи на български" : "Show in English"}</Text>
                </Pressable>
                <Text style={reviewStyles.analysisNote}>Автоматична оценка · проверете текста</Text>
              </View>
            </Card>

            {assessment ? (
              <Card style={[reviewStyles.assessmentCard, { borderLeftColor: assessment.tone === "danger" ? colors.red : assessment.tone === "success" ? colors.green : colors.accent }]}>
                <View style={reviewStyles.assessmentHeader}>
                  <IconTile icon={assessment.icon} tone={assessment.tone} size={38} />
                  <View style={reviewStyles.assessmentCopy}>
                    <Text style={reviewStyles.assessmentLabel}>Проверка на изображението</Text>
                    <Text style={reviewStyles.assessmentTitle}>{assessment.title}</Text>
                  </View>
                  <Chip label="AI преценка" tone="neutral" />
                </View>
                <Text style={reviewStyles.assessmentNote}>
                  {analysis.photo_assessment_note_bg || assessment.note}
                </Text>
                <Text style={reviewStyles.assessmentDisclaimer}>
                  Това не е доказателство за автентичност и не замества проверка от човек или фототехническа експертиза.
                </Text>
                <Pressable accessibilityRole="button" onPress={() => void runAnalysis()} style={reviewStyles.recheckLink}>
                  <Ionicons accessible={false} name="refresh-outline" size={14} color={colors.accent} />
                  <Text style={reviewStyles.link}>Провери снимката отново</Text>
                </Pressable>
              </Card>
            ) : null}

            <Card style={reviewStyles.chatCard}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: chatOpen }}
                onPress={() => setChatOpen((open) => !open)}
                style={reviewStyles.chatToggle}
              >
                <View style={reviewStyles.chatToggleCopy}>
                  <Text style={reviewStyles.chatTitle}>Не сте съгласни с оценката?</Text>
                  <Text style={reviewStyles.chatCaption}>Попитайте AI за второ мнение. Чатът не изпраща сигнала.</Text>
                </View>
                <Ionicons
                  accessible={false}
                  name={chatOpen ? "chevron-up" : "chatbubble-ellipses-outline"}
                  size={19}
                  color={colors.accent}
                />
              </Pressable>
              {chatOpen ? (
                <View style={reviewStyles.chatBody}>
                  <Text style={reviewStyles.chatHelp}>
                    Снимката и въпросът се обработват от Gemini. До 8 въпроса за този анализ. Чатът не променя оценката в сигнала.
                  </Text>
                  {chatTurns.map((turn, index) => (
                    <View
                      key={`${turn.role}-${index}`}
                      style={[
                        reviewStyles.chatTurn,
                        turn.role === "user" ? reviewStyles.chatTurnUser : reviewStyles.chatTurnAssistant,
                      ]}
                    >
                      <Text style={reviewStyles.chatTurnText}>{turn.content}</Text>
                    </View>
                  ))}
                  {chatError ? <Text style={styles.error}>{chatError}</Text> : null}
                  <TextInput
                    multiline
                    maxLength={1000}
                    onChangeText={setChatInput}
                    placeholder="Напр. Защо увереността е 72%?"
                    placeholderTextColor={colors.faint}
                    textAlignVertical="top"
                    value={chatInput}
                    style={[styles.input, reviewStyles.chatInput]}
                  />
                  <Pressable
                    accessibilityRole="button"
                    disabled={!chatInput.trim() || chatBusy}
                    onPress={() => void sendChatMessage()}
                    style={[reviewStyles.chatSend, (!chatInput.trim() || chatBusy) && reviewStyles.disabled]}
                  >
                    {chatBusy ? (
                      <ActivityIndicator color={colors.onAccent} size="small" />
                    ) : (
                      <>
                        <Text style={reviewStyles.chatSendText}>Изпрати въпроса</Text>
                        <Ionicons accessible={false} name="arrow-up" size={15} color={colors.onAccent} />
                      </>
                    )}
                  </Pressable>
                </View>
              ) : null}
            </Card>

            {analysis.category === "municipal" ? (
              <View>
                <SectionHeading title="Какъв е пътят или обектът?" caption="Това определя правилния получател." />
                <View style={reviewStyles.roadOptions}>
                  {roadOptions.map((option) => {
                    const selected = roadContext === option.id;
                    return (
                      <Pressable
                        key={option.id}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: selected }}
                        onPress={() => setRoadContext(option.id)}
                        style={[reviewStyles.roadOption, selected && reviewStyles.roadOptionActive]}
                      >
                        <View style={[reviewStyles.radio, selected && reviewStyles.radioActive]}>
                          {selected ? <View style={reviewStyles.radioDot} /> : null}
                        </View>
                        <View style={reviewStyles.roadCopy}>
                          <Text style={[reviewStyles.roadTitle, selected && { color: colors.ink }]}>{option.title}</Text>
                          <Text style={reviewStyles.roadCaption}>{option.caption}</Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={reviewStyles.roadNote}>
                  Изберете АПИ за републикански път, обозначен с I, II или III клас, или автомагистрала. Не определяме собствеността само по снимката.
                </Text>
              </View>
            ) : null}

            <SectionHeading title="Маршрут на сигнала" caption="Проверете получателя и GPS точката преди изпращане." />
            <Card style={reviewStyles.routeCard}>
              <View style={reviewStyles.routeTimeline}>
                <View style={reviewStyles.routeStartDot} />
                <View style={reviewStyles.routeLine} />
                <View style={reviewStyles.routeEndDot}>
                  <Ionicons accessible={false} name="business" size={12} color={colors.onAccent} />
                </View>
              </View>
              <View style={reviewStyles.routeCopy}>
                {selectedRoute ? (
                  <>
                    <Text style={reviewStyles.routeInstitution}>{selectedRoute.institution}</Text>
                    {selectedRoute.template_type ? (
                      <View style={reviewStyles.templateBadge}>
                        <Text style={reviewStyles.templateBadgeText}>
                          {templateLabels[selectedRoute.template_type]}
                        </Text>
                      </View>
                    ) : null}
                    <Text style={reviewStyles.routeMeta}>
                      {selectedRoute.municipality} · {selectedRoute.email || "Няма потвърден имейл"}
                    </Text>
                    {selectedRoute.note ? <Text style={reviewStyles.routeNote}>{selectedRoute.note}</Text> : null}
                  </>
                ) : (
                  <>
                    <Text style={reviewStyles.routeInstitution}>Изберете вида на пътя</Text>
                    <Text style={reviewStyles.routeMeta}>
                      Получателят се определя след избора за общинска инфраструктура.
                    </Text>
                  </>
                )}
                <View style={reviewStyles.routeDivider} />
                <Text style={reviewStyles.routeMeta}>Адрес по карта: {analysis.location.address}</Text>
                <Text style={reviewStyles.routeMeta}>
                  {draft.location.latitude.toFixed(6)}, {draft.location.longitude.toFixed(6)}
                  {draft.location.accuracyMeters !== undefined
                    ? ` · GPS ±${Math.round(draft.location.accuracyMeters)} м`
                    : ""}
                </Text>
                <Pressable onPress={() => Linking.openURL(mapUrl)} style={reviewStyles.mapLink}>
                  <Ionicons accessible={false} name="map-outline" size={14} color={colors.accent} />
                  <Text style={reviewStyles.link}>Отворете GPS точката в Google Maps</Text>
                </Pressable>
              </View>
            </Card>
            <Text style={reviewStyles.routeDisclaimer}>
              Координатите са от GPS на устройството; адресът от картата е ориентировъчен. Проверете точката преди изпращане.
            </Text>

            <SectionHeading title="Текст на сигнала" caption="Редактирайте описанието, преди да го изпратите." />
            <View style={reviewStyles.textActions}>
              <SecondaryButton
                title={voiceListening ? "Слушам…" : "Диктувай на български"}
                icon="mic-outline"
                busy={voiceListening}
                onPress={() => void startVoiceInput()}
                style={reviewStyles.voiceButton}
              />
              <Text style={reviewStyles.charCount}>{complaint.trim().length}/10+</Text>
            </View>
            <TextInput
              multiline
              onChangeText={setComplaint}
              placeholder="Опишете какво виждате и откога."
              placeholderTextColor={colors.faint}
              textAlignVertical="top"
              value={complaint}
              style={[styles.input, reviewStyles.complaintInput]}
            />

            <Text style={reviewStyles.fieldLabel}>Имейл за потвърждение и проследяване</Text>
            <TextInput
              autoCapitalize="none"
              autoComplete="email"
              editable={!accountEmail}
              keyboardType="email-address"
              onChangeText={setEmail}
              placeholder="name@example.com"
              placeholderTextColor={colors.faint}
              value={email}
              style={styles.input}
            />
            {accountEmail ? (
              <Text style={reviewStyles.fieldHelper}>Сигналът ще бъде свързан с профила ви.</Text>
            ) : null}

            <Text style={reviewStyles.fieldLabel}>Телефон (+359...)</Text>
            <TextInput
              autoCapitalize="none"
              autoComplete="tel"
              editable={!accountPhone}
              keyboardType="phone-pad"
              onChangeText={setPhone}
              placeholder="+359888123456"
              placeholderTextColor={colors.faint}
              value={phone}
              style={styles.input}
            />
            {accountPhone ? (
              <Text style={reviewStyles.fieldHelper}>Телефонът е взет от профила ви.</Text>
            ) : null}

            <Card style={reviewStyles.consentCard}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: acceptedReportNotice }}
                onPress={() => setAcceptedReportNotice((value) => !value)}
                style={reviewStyles.consentRow}
              >
                <View style={[reviewStyles.checkbox, acceptedReportNotice && reviewStyles.checkboxChecked]}>
                  {acceptedReportNotice ? <Ionicons name="checkmark" size={14} color={colors.onAccent} /> : null}
                </View>
                <Text style={reviewStyles.consentText}>
                  Потвърждавам, че снимката е моя или имам право да я изпратя, че описанието е добросъвестно и че
                  желая снимката, координатите и текстът да бъдат изпратени до посочената институция.
                </Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={onOpenLegal} style={reviewStyles.legalLink}>
                <Ionicons accessible={false} name="shield-checkmark-outline" size={14} color={colors.accent} />
                <Text style={reviewStyles.link}>Поверителност, условия и ограничения</Text>
              </Pressable>
            </Card>

            <Card style={reviewStyles.deliveryCard}>
              <View style={reviewStyles.deliveryHeader}>
                <Text style={reviewStyles.deliveryTitle}>Тестова доставка</Text>
                <Chip
                  label={
                    !configLoaded
                      ? "Проверка…"
                      : appConfig?.test_delivery_enabled
                        ? "Включена"
                        : "Изключена"
                  }
                  tone={appConfig?.test_delivery_enabled ? "success" : "neutral"}
                />
              </View>
              <Text style={reviewStyles.deliveryText}>
                {appConfig?.test_delivery_enabled
                  ? "Тестовото писмо отива до служебната поща, не до институцията. Използвайте го, за да проверите имейла и снимката."
                  : configLoaded
                    ? "Администраторът е изключил тестовата доставка. Това не влияе на AI проверката на снимката."
                    : "Статусът на тестовата доставка не е достъпен, защото API сървърът не отговаря."}
              </Text>
              {testSuccess ? <Text style={reviewStyles.successInline}>{testSuccess}</Text> : null}
              {appConfig?.test_delivery_enabled ? (
                <SecondaryButton
                  title={sending ? "Изпраща се тестът…" : "Изпрати тестово писмо"}
                  icon="mail-outline"
                  disabled={!canSendTest}
                  onPress={() => void submit(true)}
                  style={reviewStyles.testDeliveryButton}
                />
              ) : null}
            </Card>

            {success ? (
              <Card style={reviewStyles.successCard}>
                <View style={reviewStyles.successIcon}>
                  <Ionicons accessible={false} name="checkmark" size={20} color={colors.onAccent} />
                </View>
                <Text style={reviewStyles.successTitle}>Сигналът е приет</Text>
                <Text style={reviewStyles.successText}>{success}</Text>
                <Text style={reviewStyles.successHint}>
                  Проследяването е запазено на това устройство в „Моите“.
                </Text>
                <PrimaryButton title="Към моите сигнали" onPress={onSent} style={reviewStyles.successButton} />
              </Card>
            ) : (
              <>
                <PrimaryButton
                  title={
                    sending
                      ? "Изпращане…"
                      : testOnly
                        ? "Пробен преглед — без изпращане"
                        : "Изпрати сигнал"
                  }
                  icon={testOnly ? "eye-outline" : "paper-plane-outline"}
                  disabled={!canSubmit}
                  onPress={() => void submit()}
                  style={reviewStyles.submitButton}
                />
                {!canSubmit ? (
                  <Text style={reviewStyles.submitHint}>
                    {testOnly
                      ? "Пробните снимки не се изпращат. Върнете се, за да подадете реален сигнал."
                      : "Изпращането се включва след потвърден получател, текст и съгласие."}
                  </Text>
                ) : null}
              </>
            )}
          </>
        ) : null}

        <Pressable accessibilityRole="button" onPress={onOpenLegal} style={reviewStyles.footerLegal}>
          <Ionicons accessible={false} name="document-text-outline" size={14} color={colors.faint} />
          <Text style={reviewStyles.footerLegalText}>Правила, поверителност и контакти</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const reviewStyles = StyleSheet.create({
  content: { paddingTop: 12, paddingBottom: 36, gap: 0 },
  topBar: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  backButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 11,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.raised,
  },
  topTitle: { color: colors.ink, fontSize: 14, fontWeight: "600" },
  topSpacer: { width: 40 },
  photoWrap: { height: 250, marginTop: 12, borderRadius: 20, overflow: "hidden", backgroundColor: colors.raised },
  photo: { width: "100%", height: "100%" },
  photoTop: { position: "absolute", top: 12, left: 12, right: 12, flexDirection: "row", justifyContent: "space-between" },
  photoBadge: {
    minHeight: 27,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    borderRadius: 8,
    backgroundColor: "rgba(9, 11, 15, 0.78)",
    borderWidth: 1,
    borderColor: "rgba(245, 243, 237, 0.14)",
  },
  photoBadgeText: { color: colors.ink, fontSize: 11, fontWeight: "500" },
  photoBadgeTest: { backgroundColor: colors.accent, borderColor: colors.accent },
  photoBadgeTestText: { color: colors.onAccent, fontSize: 11, fontWeight: "700" },
  photoBottom: {
    position: "absolute",
    bottom: 12,
    left: 12,
    right: 12,
    minHeight: 28,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: "rgba(9, 11, 15, 0.78)",
  },
  photoBottomText: { color: colors.ink, fontSize: 10 },
  testBanner: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginTop: 12, padding: 14, borderColor: "#3D3218", backgroundColor: colors.accentPale },
  testBannerCopy: { flex: 1, gap: 2 },
  testBannerTitle: { color: colors.accent, fontSize: 13, fontWeight: "600" },
  testBannerText: { color: colors.muted, fontSize: 11, lineHeight: 17 },
  scanningCard: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 14, padding: 16 },
  scanningIcon: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: colors.accentPale,
  },
  scanningCopy: { flex: 1, gap: 2 },
  scanningTitle: { color: colors.ink, fontSize: 13, fontWeight: "600" },
  scanningText: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  errorCard: { marginTop: 14, padding: 16, gap: 12, borderColor: "#4A2326" },
  errorHeader: { flexDirection: "row", alignItems: "flex-start", gap: 11 },
  errorCopy: { flex: 1, gap: 3 },
  errorTitle: { color: colors.red, fontSize: 14, fontWeight: "600" },
  errorText: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  retryButton: { minHeight: 44 },
  errorHint: { color: colors.faint, fontSize: 11, lineHeight: 16 },
  analysisCard: { marginTop: 14, padding: 18, gap: 12 },
  analysisHeader: { flexDirection: "row", alignItems: "center", gap: 11 },
  analysisTitleGroup: { flex: 1, gap: 2 },
  analysisCategory: { color: colors.ink, fontSize: 16, fontWeight: "600" },
  analysisConfidence: { color: colors.muted, fontSize: 11 },
  confidenceTrack: { height: 5, borderRadius: 3, backgroundColor: colors.raised, overflow: "hidden" },
  confidenceFill: { height: "100%", borderRadius: 3, backgroundColor: colors.accent },
  explanation: { color: colors.ink, fontSize: 14, lineHeight: 21 },
  inlineActions: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  link: { color: colors.accent, fontSize: 12, lineHeight: 18, fontWeight: "600" },
  analysisNote: { color: colors.faint, fontSize: 10 },
  assessmentCard: { marginTop: 12, padding: 16, gap: 9, borderLeftWidth: 3 },
  assessmentHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  assessmentCopy: { flex: 1, gap: 1 },
  assessmentLabel: { color: colors.faint, fontSize: 10, fontWeight: "600" },
  assessmentTitle: { color: colors.ink, fontSize: 13, fontWeight: "600", lineHeight: 18 },
  assessmentNote: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  assessmentDisclaimer: { color: colors.faint, fontSize: 10, lineHeight: 15 },
  recheckLink: { minHeight: 28, flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start" },
  chatCard: { marginTop: 12, padding: 0, overflow: "hidden" },
  chatToggle: { minHeight: 66, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 12 },
  chatToggleCopy: { flex: 1, gap: 2 },
  chatTitle: { color: colors.ink, fontSize: 13, fontWeight: "600" },
  chatCaption: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  chatBody: { paddingHorizontal: 16, paddingBottom: 16, gap: 10, borderTopWidth: 1, borderTopColor: colors.border },
  chatHelp: { color: colors.faint, fontSize: 10, lineHeight: 15, paddingTop: 10 },
  chatTurn: { maxWidth: "92%", padding: 10, borderRadius: 11 },
  chatTurnUser: { alignSelf: "flex-end", backgroundColor: colors.accentPale },
  chatTurnAssistant: { alignSelf: "flex-start", backgroundColor: colors.raised },
  chatTurnText: { color: colors.ink, fontSize: 12, lineHeight: 18 },
  chatInput: { minHeight: 70, lineHeight: 18 },
  chatSend: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderRadius: 10,
    backgroundColor: colors.accent,
  },
  chatSendText: { color: colors.onAccent, fontSize: 12, fontWeight: "600" },
  disabled: { opacity: 0.4 },
  roadOptions: { gap: 8 },
  roadOption: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  roadOptionActive: { borderColor: "#4A3A18", backgroundColor: colors.accentPale },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.faint,
  },
  radioActive: { borderColor: colors.accent },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  roadCopy: { flex: 1, gap: 1 },
  roadTitle: { color: colors.muted, fontSize: 13, fontWeight: "600" },
  roadCaption: { color: colors.faint, fontSize: 11, lineHeight: 16 },
  roadNote: { color: colors.faint, fontSize: 10, lineHeight: 15, marginTop: 8 },
  routeCard: { flexDirection: "row", alignItems: "flex-start", gap: 12, padding: 16 },
  routeTimeline: { alignItems: "center", width: 22, paddingTop: 3 },
  routeStartDot: { width: 9, height: 9, borderRadius: 5, borderWidth: 2, borderColor: colors.accent },
  routeLine: { width: 1, flex: 1, minHeight: 34, backgroundColor: colors.border, marginVertical: 3 },
  routeEndDot: { width: 20, height: 20, borderRadius: 6, alignItems: "center", justifyContent: "center", backgroundColor: colors.accent },
  routeCopy: { flex: 1, gap: 4 },
  routeInstitution: { color: colors.ink, fontSize: 15, fontWeight: "600" },
  templateBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: colors.accentPale,
  },
  templateBadgeText: { color: colors.accent, fontSize: 10, fontWeight: "600" },
  routeMeta: { color: colors.muted, fontSize: 11, lineHeight: 17 },
  routeNote: { color: colors.accent, fontSize: 11, lineHeight: 17 },
  routeDivider: { height: 1, backgroundColor: colors.border, marginVertical: 5 },
  mapLink: { minHeight: 30, flexDirection: "row", alignItems: "center", gap: 5 },
  routeDisclaimer: { color: colors.faint, fontSize: 10, lineHeight: 15, marginTop: 8 },
  textActions: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 8 },
  voiceButton: { flex: 1, minHeight: 42 },
  charCount: { color: colors.faint, fontSize: 11, fontVariant: ["tabular-nums"] },
  complaintInput: { minHeight: 150, lineHeight: 22 },
  fieldLabel: { color: colors.ink, fontSize: 13, fontWeight: "500", marginTop: 18, marginBottom: 8 },
  fieldHelper: { color: colors.faint, fontSize: 11, marginTop: 6 },
  consentCard: { marginTop: 18, padding: 16, gap: 8 },
  consentRow: { minHeight: 40, flexDirection: "row", alignItems: "flex-start", gap: 10 },
  checkbox: {
    width: 22,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.faint,
    borderRadius: 6,
    marginTop: 1,
  },
  checkboxChecked: { borderColor: colors.accent, backgroundColor: colors.accent },
  consentText: { flex: 1, color: colors.muted, fontSize: 12, lineHeight: 18 },
  legalLink: { minHeight: 30, flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start" },
  deliveryCard: { marginTop: 12, padding: 16, gap: 9 },
  deliveryHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  deliveryTitle: { color: colors.ink, fontSize: 13, fontWeight: "600" },
  deliveryText: { color: colors.muted, fontSize: 11, lineHeight: 17 },
  successInline: { color: colors.green, fontSize: 11, lineHeight: 17 },
  testDeliveryButton: { minHeight: 44 },
  successCard: { marginTop: 16, padding: 20, alignItems: "center", gap: 8, backgroundColor: colors.greenPale, borderColor: "#1D4133" },
  successIcon: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: colors.green },
  successTitle: { color: colors.ink, fontSize: 16, fontWeight: "600" },
  successText: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: "center" },
  successHint: { color: colors.faint, fontSize: 11, textAlign: "center" },
  successButton: { width: "100%", marginTop: 6 },
  submitButton: { marginTop: 18, flexDirection: "row" },
  submitHint: { color: colors.faint, fontSize: 10, lineHeight: 15, textAlign: "center", marginTop: 8 },
  footerLegal: { minHeight: 40, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 24 },
  footerLegalText: { color: colors.faint, fontSize: 11 },
});
