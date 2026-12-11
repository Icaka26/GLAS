import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Asset } from "expo-asset";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { SafeAreaView } from "react-native-safe-area-context";
import { saveDraft } from "../services/drafts";
import { colors, radii, styles } from "../theme";
import type { LocalDraft, Location as Coordinates } from "../types";
import { Card, ScreenIntro, SectionHeading } from "../components/ui";

type Props = {
  onReview: (draft: LocalDraft) => void;
  onOpenLegal: () => void;
};

const SAMPLE_PHOTO = require("../../assets/sample-pothole.jpg") as number;
const SAMPLE_SOURCE_URL =
  "https://commons.wikimedia.org/wiki/File:A_pothole_in_Dilova_Street_in_Kyiv.jpg";

async function currentLocation(): Promise<Coordinates> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) {
    throw new Error("Разрешете достъп до местоположението, за да добавим адрес към сигнала.");
  }
  const servicesEnabled = await Location.hasServicesEnabledAsync();
  if (!servicesEnabled) {
    throw new Error("Включете GPS или услугите за местоположение на телефона.");
  }

  try {
    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
      mayShowUserSettingsDialog: true,
    });
    return {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      ...(position.coords.accuracy === null ? {} : { accuracyMeters: position.coords.accuracy }),
    };
  } catch {
    const cached = await Location.getLastKnownPositionAsync({
      maxAge: 10 * 60 * 1000,
      requiredAccuracy: 1000,
    });
    if (!cached) {
      throw new Error("Не успяхме да определим GPS местоположението. Излезте навън и опитайте отново.");
    }
    return {
      latitude: cached.coords.latitude,
      longitude: cached.coords.longitude,
      ...(cached.coords.accuracy === null ? {} : { accuracyMeters: cached.coords.accuracy }),
    };
  }
}

const steps = [
  { icon: "camera-outline" as const, label: "Снимка" },
  { icon: "scan-outline" as const, label: "AI проверка" },
  { icon: "paper-plane-outline" as const, label: "До институция" },
];

export function CameraScreen({ onReview, onOpenLegal }: Props) {
  const camera = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [busy, setBusy] = useState(false);
  const hasCamera = permission?.granted === true;

  async function keepPhoto(uri: string, testOnly = false) {
    setBusy(true);
    try {
      const location = await currentLocation();
      const draft: LocalDraft = {
        id: `${Date.now()}`,
        photoUri: uri,
        location,
        createdAt: new Date().toISOString(),
        locationSource: "device_gps",
        ...(testOnly ? { isTest: true } : {}),
      };
      await saveDraft(draft);
      onReview(draft);
    } catch (error) {
      Alert.alert("Неуспешно заснемане", error instanceof Error ? error.message : "Възникна грешка.");
    } finally {
      setBusy(false);
    }
  }

  async function useSamplePhoto() {
    setBusy(true);
    try {
      const location = await currentLocation();
      const asset = Asset.fromModule(SAMPLE_PHOTO);
      await asset.downloadAsync();
      const draft: LocalDraft = {
        id: `sample-${Date.now()}`,
        photoUri: asset.localUri ?? asset.uri,
        location,
        createdAt: new Date().toISOString(),
        isSample: true,
        isTest: true,
        locationSource: "device_gps",
      };
      await saveDraft(draft);
      onReview(draft);
    } catch (error) {
      Alert.alert("Неуспешно зареждане", error instanceof Error ? error.message : "Възникна грешка.");
    } finally {
      setBusy(false);
    }
  }

  async function capture() {
    try {
      if (!hasCamera) {
        const result = await requestPermission();
        if (!result.granted) {
          throw new Error("Разрешете достъп до камерата, за да снимате проблем.");
        }
      }
      if (!camera.current) {
        throw new Error("Камерата не е готова. Изчакайте малко и опитайте отново.");
      }
      const photo = await camera.current.takePictureAsync({ quality: 0.72, exif: false });
      if (!photo?.uri) {
        throw new Error("Снимката не беше заснета. Опитайте отново.");
      }
      await keepPhoto(photo.uri);
    } catch (error) {
      Alert.alert("Неуспешно заснемане", error instanceof Error ? error.message : "Възникна грешка.");
    }
  }

  async function choosePhoto(testOnly = false) {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        quality: 0.72,
      });
      if (!result.canceled && result.assets[0]?.uri) {
        await keepPhoto(result.assets[0].uri, testOnly);
      }
    } catch (error) {
      Alert.alert("Неуспешно избиране", error instanceof Error ? error.message : "Възникна грешка.");
    }
  }

  return (
    <SafeAreaView edges={["left", "right"]} style={styles.safe}>
      <ScrollView style={styles.screen} contentContainerStyle={cameraStyles.content}>
        <ScreenIntro
          eyebrow="Нов сигнал · България"
          title="Какво виждате?"
          description="Снимайте неаварийния проблем. ГЛАС проверява изображението и предлага къде да бъде изпратено."
        />

        <View style={cameraStyles.emergency}>
          <Ionicons accessible={false} name="warning-outline" size={18} color={colors.red} />
          <View style={cameraStyles.emergencyCopy}>
            <Text style={cameraStyles.emergencyTitle}>Само за неаварийни сигнали</Text>
            <Text style={cameraStyles.emergencyText}>
              При пожар, катастрофа с пострадали, медицинска помощ или престъпление се обадете на 112.
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Обади се на 112"
            onPress={() => Linking.openURL("tel:112")}
            style={cameraStyles.callButton}
          >
            <Ionicons accessible={false} name="call" size={15} color={colors.red} />
            <Text style={cameraStyles.callText}>112</Text>
          </Pressable>
        </View>

        <View style={cameraStyles.viewfinder}>
          {hasCamera ? (
            <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" />
          ) : (
            <View style={cameraStyles.placeholder}>
              <View style={cameraStyles.focusBox}>
                <Ionicons accessible={false} name="camera-outline" size={30} color={colors.muted} />
              </View>
              <Text style={cameraStyles.placeholderTitle}>Камерата чака разрешение</Text>
              <Text style={cameraStyles.placeholderText}>
                Може да изберете снимка и от галерията.
              </Text>
            </View>
          )}

          <View style={cameraStyles.bracketTopLeft} />
          <View style={cameraStyles.bracketTopRight} />
          <View style={cameraStyles.bracketBottomLeft} />
          <View style={cameraStyles.bracketBottomRight} />

          <View style={cameraStyles.previewTop}>
            <View style={cameraStyles.previewBadge}>
              <Ionicons accessible={false} name="location-outline" size={13} color={colors.ink} />
              <Text style={cameraStyles.previewBadgeText}>GPS към снимката</Text>
            </View>
            <View style={cameraStyles.previewBadge}>
              <View style={cameraStyles.liveDot} />
              <Text style={cameraStyles.previewBadgeText}>{hasCamera ? "Камера" : "Галерия"}</Text>
            </View>
          </View>

          {busy ? (
            <View style={cameraStyles.busyOverlay}>
              <ActivityIndicator size="large" color={colors.accent} />
              <Text style={cameraStyles.busyText}>Подготвяме снимката</Text>
            </View>
          ) : null}
        </View>

        <View style={cameraStyles.actions}>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => void (hasCamera ? capture() : requestPermission())}
            style={({ pressed }) => [
              styles.button,
              cameraStyles.primaryAction,
              busy && cameraStyles.disabled,
              pressed && !busy && cameraStyles.pressed,
            ]}
          >
            <Ionicons accessible={false} name={hasCamera ? "camera" : "lock-open-outline"} size={19} color={colors.onAccent} />
            <Text style={styles.buttonText}>{hasCamera ? "Направи снимка" : "Разреши камерата"}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => void choosePhoto()}
            style={({ pressed }) => [
              styles.button,
              styles.secondaryButton,
              cameraStyles.secondaryAction,
              busy && cameraStyles.disabled,
              pressed && !busy && cameraStyles.pressed,
            ]}
          >
            <Ionicons accessible={false} name="images-outline" size={18} color={colors.ink} />
            <Text style={[styles.buttonText, styles.secondaryButtonText]}>Избери от галерията</Text>
          </Pressable>
        </View>

        <Card style={cameraStyles.howCard}>
          <Text style={cameraStyles.howTitle}>Как работи</Text>
          <View style={cameraStyles.steps}>
            {steps.map((step, index) => (
              <View key={step.label} style={cameraStyles.step}>
                <View style={cameraStyles.stepIcon}>
                  <Ionicons accessible={false} name={step.icon} size={17} color={colors.accent} />
                </View>
                <Text style={cameraStyles.stepLabel}>{step.label}</Text>
                {index < steps.length - 1 ? <View style={cameraStyles.stepLine} /> : null}
              </View>
            ))}
          </View>
        </Card>

        <SectionHeading
          title="Проверка преди изпращане"
          caption="Вижте какво открива AI и дали снимката изглежда съмнителна — без да изпращате сигнал."
        />
        <Card style={cameraStyles.testCard}>
          <View style={cameraStyles.testRow}>
            <View style={cameraStyles.testIcon}>
              <Ionicons accessible={false} name="scan-outline" size={20} color={colors.accent} />
            </View>
            <View style={cameraStyles.testCopy}>
              <Text style={cameraStyles.testTitle}>Тест на изображението</Text>
              <Text style={cameraStyles.testText}>
                Пробната снимка минава през същия AI анализ. Резултатът е само за преглед и никога не се изпраща.
              </Text>
            </View>
          </View>
          <View style={cameraStyles.testActions}>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => void useSamplePhoto()}
              style={({ pressed }) => [
                cameraStyles.testButton,
                busy && cameraStyles.disabled,
                pressed && !busy && cameraStyles.pressed,
              ]}
            >
              <Ionicons accessible={false} name="flask-outline" size={16} color={colors.onAccent} />
              <Text style={cameraStyles.testButtonText}>{busy ? "Подготовка…" : "Пробвай с примерна снимка"}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => void choosePhoto(true)}
              style={cameraStyles.testLink}
            >
              <Text style={cameraStyles.testLinkText}>Избери своя снимка за тест</Text>
              <Ionicons accessible={false} name="arrow-forward" size={14} color={colors.accent} />
            </Pressable>
            <Pressable onPress={() => Linking.openURL(SAMPLE_SOURCE_URL)} hitSlop={6}>
              <Text style={cameraStyles.sourceLink}>Примерна снимка · Wikimedia Commons</Text>
            </Pressable>
          </View>
        </Card>

        <View style={cameraStyles.legalNote}>
          <Ionicons accessible={false} name="shield-checkmark-outline" size={17} color={colors.muted} />
          <Text style={cameraStyles.legalText}>
            AI проверката не е доказателство за автентичност. Не качвайте снимки на хора, документи или регистрационни номера.
          </Text>
        </View>
        <Pressable accessibilityRole="button" onPress={onOpenLegal} style={cameraStyles.legalLink}>
          <Text style={cameraStyles.legalLinkText}>Поверителност, условия и ограничения</Text>
          <Ionicons accessible={false} name="open-outline" size={14} color={colors.accent} />
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const cameraStyles = StyleSheet.create({
  content: { paddingTop: 20, paddingBottom: 32, gap: 16 },
  emergency: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#432326",
    backgroundColor: colors.redPale,
  },
  emergencyCopy: { flex: 1, gap: 2 },
  emergencyTitle: { color: colors.red, fontSize: 13, lineHeight: 18, fontWeight: "600" },
  emergencyText: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  callButton: {
    minHeight: 34,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "#5A2B2E",
  },
  callText: { color: colors.red, fontSize: 13, fontWeight: "600" },
  viewfinder: {
    height: 310,
    overflow: "hidden",
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.raised,
  },
  placeholder: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 28,
  },
  focusBox: {
    width: 74,
    height: 74,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.raisedHigh,
    marginBottom: 4,
  },
  placeholderTitle: { color: colors.ink, fontSize: 15, fontWeight: "600" },
  placeholderText: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: "center" },
  previewTop: {
    position: "absolute",
    top: 12,
    left: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  previewBadge: {
    minHeight: 28,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    borderRadius: 8,
    backgroundColor: "rgba(9, 11, 15, 0.74)",
    borderWidth: 1,
    borderColor: "rgba(245, 243, 237, 0.12)",
  },
  previewBadgeText: { color: colors.ink, fontSize: 11, fontWeight: "500" },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent },
  bracketTopLeft: { position: "absolute", top: 18, left: 18, width: 18, height: 18, borderTopWidth: 2, borderLeftWidth: 2, borderColor: colors.accent, borderTopLeftRadius: 4 },
  bracketTopRight: { position: "absolute", top: 18, right: 18, width: 18, height: 18, borderTopWidth: 2, borderRightWidth: 2, borderColor: colors.accent, borderTopRightRadius: 4 },
  bracketBottomLeft: { position: "absolute", bottom: 18, left: 18, width: 18, height: 18, borderBottomWidth: 2, borderLeftWidth: 2, borderColor: colors.accent, borderBottomLeftRadius: 4 },
  bracketBottomRight: { position: "absolute", bottom: 18, right: 18, width: 18, height: 18, borderBottomWidth: 2, borderRightWidth: 2, borderColor: colors.accent, borderBottomRightRadius: 4 },
  busyOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(9, 11, 15, 0.72)",
  },
  busyText: { color: colors.ink, marginTop: 10, fontSize: 13, fontWeight: "500" },
  actions: { flexDirection: "row", gap: 10 },
  primaryAction: { flex: 1.25, flexDirection: "row", gap: 8 },
  secondaryAction: { flex: 1, flexDirection: "row", gap: 8 },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.88, transform: [{ scale: 0.995 }] },
  howCard: { padding: 18, gap: 14 },
  howTitle: { color: colors.ink, fontSize: 14, fontWeight: "600" },
  steps: { flexDirection: "row", alignItems: "flex-start" },
  step: { flex: 1, alignItems: "center", gap: 7 },
  stepIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.accentPale,
    borderWidth: 1,
    borderColor: "#443615",
  },
  stepLabel: { color: colors.muted, fontSize: 11, lineHeight: 15, textAlign: "center" },
  stepLine: {
    position: "absolute",
    top: 17,
    left: "66%",
    width: "66%",
    height: 1,
    backgroundColor: colors.border,
  },
  testCard: { gap: 14, borderColor: "#3D3218" },
  testRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  testIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.accentPale,
  },
  testCopy: { flex: 1, gap: 3 },
  testTitle: { color: colors.ink, fontSize: 14, fontWeight: "600" },
  testText: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  testActions: { gap: 10 },
  testButton: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderRadius: 11,
    backgroundColor: colors.accent,
  },
  testButtonText: { color: colors.onAccent, fontSize: 13, fontWeight: "600" },
  testLink: { minHeight: 32, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 },
  testLinkText: { color: colors.accent, fontSize: 13, fontWeight: "600" },
  sourceLink: { color: colors.faint, fontSize: 11, textAlign: "center" },
  legalNote: { flexDirection: "row", alignItems: "flex-start", gap: 8, paddingHorizontal: 2 },
  legalText: { flex: 1, color: colors.faint, fontSize: 11, lineHeight: 16 },
  legalLink: { minHeight: 32, flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start" },
  legalLinkText: { color: colors.accent, fontSize: 12, fontWeight: "600" },
});
