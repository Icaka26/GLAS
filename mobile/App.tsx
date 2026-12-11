import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, Pressable, StatusBar, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Linking from "expo-linking";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import type { ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { AuthModal } from "./src/components/AuthModal";
import { GlasMascot } from "./src/components/GlasMascot";
import { LegalInfoModal } from "./src/components/LegalInfoModal";
import { CameraScreen } from "./src/screens/CameraScreen";
import { HistoryScreen } from "./src/screens/HistoryScreen";
import { MapScreen } from "./src/screens/MapScreen";
import { ReviewAndRouteScreen } from "./src/screens/ReviewAndRouteScreen";
import { supabase } from "./src/services/supabase";
import { colors, styles } from "./src/theme";
import type { LocalDraft } from "./src/types";

type Tab = "camera" | "map" | "history";

const tabItems = [
  { id: "camera", label: "Нов сигнал", icon: "camera-outline", activeIcon: "camera" },
  { id: "map", label: "Карта", icon: "map-outline", activeIcon: "map" },
  { id: "history", label: "Моите", icon: "file-tray-full-outline", activeIcon: "file-tray-full" },
] as const;

function ScreenEntrance({ children }: { children: ReactNode }) {
  const entrance = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.timing(entrance, {
      toValue: 1,
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    });
    animation.start();
    return () => animation.stop();
  }, [entrance]);

  return (
    <Animated.View
      style={{
        flex: 1,
        opacity: entrance,
        transform: [{ translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [5, 0] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

function TopStripe() {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: "row", height: 2 }}>
      <View style={{ flex: 1, backgroundColor: "#E9E7DF" }} />
      <View style={{ flex: 1, backgroundColor: "#4C9A72" }} />
      <View style={{ flex: 1, backgroundColor: "#C4575D" }} />
    </View>
  );
}

function BottomNavigation({ activeTab, onSelect }: { activeTab: Tab; onSelect: (tab: Tab) => void }) {
  return (
    <View style={styles.tabBar}>
      {tabItems.map((item) => {
        const active = activeTab === item.id;
        return (
          <Pressable
            accessibilityRole="tab"
            accessibilityLabel={item.label}
            accessibilityState={{ selected: active }}
            key={item.id}
            onPress={() => onSelect(item.id)}
            style={[styles.tab, active && styles.tabActive]}
          >
            <Ionicons
              accessible={false}
              name={active ? item.activeIcon : item.icon}
              size={20}
              color={active ? colors.accent : colors.faint}
            />
            <Text style={[styles.tabText, active && styles.tabTextActive]}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function AppContent() {
  const [tab, setTab] = useState<Tab>("camera");
  const [draft, setDraft] = useState<LocalDraft | null>(null);
  const [authVisible, setAuthVisible] = useState(false);
  const [legalVisible, setLegalVisible] = useState(false);
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    void client.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = client.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    const acceptAuthUrl = (url: string) => {
      const fragment = url.split("#")[1] ?? "";
      const params = new URLSearchParams(fragment);
      const accessToken = params.get("access_token");
      const refreshToken = params.get("refresh_token");
      if (accessToken && refreshToken) {
        void client.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
      }
    };
    void Linking.getInitialURL().then((url) => {
      if (url) acceptAuthUrl(url);
    });
    const urlListener = Linking.addEventListener("url", ({ url }) => acceptAuthUrl(url));
    return () => {
      listener.subscription.unsubscribe();
      urlListener.remove();
    };
  }, []);

  function showDraft(nextDraft: LocalDraft) {
    setDraft(nextDraft);
    setTab("camera");
  }

  return (
    <View style={[styles.viewport, Platform.OS === "web" && styles.webViewport]}>
      <StatusBar barStyle="light-content" />
      <SafeAreaView
        edges={["top", "bottom"]}
        style={[styles.appShell, Platform.OS === "web" && styles.webShell]}
      >
        <TopStripe />
        {draft ? (
          <ScreenEntrance key={`review-${draft.id}`}>
            <ReviewAndRouteScreen
              draft={draft}
              accountEmail={session?.user.email ?? undefined}
              accountPhone={
                typeof session?.user.user_metadata.phone === "string"
                  ? session.user.user_metadata.phone
                  : undefined
              }
              accountAccessToken={session?.access_token}
              onOpenLegal={() => setLegalVisible(true)}
              onBack={() => setDraft(null)}
              onSent={() => {
                setDraft(null);
                setTab("history");
              }}
            />
          </ScreenEntrance>
        ) : (
          <>
            <View style={{ paddingHorizontal: 20, backgroundColor: colors.paper }}>
              <View style={styles.top}>
                <View style={styles.brandRow}>
                  <View style={styles.brandMark}>
                    <GlasMascot state="idle" size={23} />
                  </View>
                  <View>
                    <Text style={styles.brand}>ГЛАС</Text>
                    <Text style={styles.brandSub}>Граждански сигнали · България</Text>
                  </View>
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Поверителност, условия и контакти"
                    onPress={() => setLegalVisible(true)}
                    style={[styles.accountAction, { width: 40, paddingHorizontal: 0 }]}
                  >
                    <Ionicons accessible={false} name="shield-checkmark-outline" size={18} color={colors.muted} />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={session ? "Профил" : "Вход"}
                    onPress={() => setAuthVisible(true)}
                    style={styles.accountAction}
                  >
                    <Ionicons accessible={false} name="person-outline" size={16} color={colors.ink} />
                    <Text style={styles.accountActionText}>{session ? "Профил" : "Вход"}</Text>
                  </Pressable>
                </View>
              </View>
            </View>
            <ScreenEntrance key={tab}>
              {tab === "camera" ? (
                <CameraScreen onReview={showDraft} onOpenLegal={() => setLegalVisible(true)} />
              ) : tab === "map" ? (
                <MapScreen />
              ) : (
                <HistoryScreen
                  session={session}
                  onLogin={() => setAuthVisible(true)}
                  onOpenLegal={() => setLegalVisible(true)}
                  onReviewDraft={showDraft}
                />
              )}
            </ScreenEntrance>
            <BottomNavigation activeTab={tab} onSelect={setTab} />
          </>
        )}
      </SafeAreaView>
      <AuthModal
        visible={authVisible}
        session={session}
        onClose={() => setAuthVisible(false)}
        onOpenLegal={() => setLegalVisible(true)}
      />
      <LegalInfoModal visible={legalVisible} onClose={() => setLegalVisible(false)} />
    </View>
  );
}

export default function App() {
  return <SafeAreaProvider><AppContent /></SafeAreaProvider>;
}
