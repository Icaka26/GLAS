import { Platform, StyleSheet } from "react-native";

/**
 * ГЛАС design tokens.
 *
 * Direction: a civic beacon after dark. Graphite-blue surfaces, warm paper
 * text and one signal-amber accent. Colour is earned by the content (photo,
 * map, status), never sprayed across the chrome.
 */
export const colors = {
  paper: "#090B0F",
  paperDeep: "#06080B",
  card: "#11151C",
  raised: "#171C25",
  raisedHigh: "#1E2430",
  border: "#252C38",
  borderSoft: "#1A2029",
  overlay: "rgba(6, 8, 11, 0.72)",

  ink: "#F5F3ED",
  muted: "#9BA4B2",
  faint: "#6C7685",

  accent: "#F4B942",
  accentStrong: "#FFD166",
  accentPale: "#2A2110",
  onAccent: "#1A1404",

  green: "#5BD6A2",
  greenPale: "#12261E",
  red: "#FF7B72",
  redPale: "#2B1618",
  amber: "#F4B942",

  // Soft semantic washes used by status chips and notes.
  blue: "#7FB6FF",
  bluePale: "#131F30",
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  sheet: 28,
  full: 999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const type = {
  display: 30,
  title: 25,
  subtitle: 18,
  body: 15,
  caption: 13,
  micro: 11,
} as const;

export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  viewport: { flex: 1, backgroundColor: colors.paperDeep },
  webViewport: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 20,
    backgroundColor: colors.paperDeep,
  },
  appShell: { flex: 1, width: "100%", maxWidth: 480, overflow: "hidden", backgroundColor: colors.paper },
  webShell: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: "#000000",
    shadowOpacity: 0.5,
    shadowRadius: 40,
    shadowOffset: { width: 0, height: 24 },
  },
  screen: { flex: 1, paddingHorizontal: 20 },
  scroll: { paddingBottom: 32 },
  top: { minHeight: 64, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  brandMark: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.border,
  },
  brand: { color: colors.ink, fontSize: 18, fontWeight: "600", letterSpacing: 0.4 },
  brandSub: { color: colors.muted, fontSize: 11, marginTop: 1 },
  accountAction: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.border,
  },
  accountActionText: { color: colors.ink, fontWeight: "500", fontSize: 13 },
  heading: { color: colors.ink, fontSize: 30, lineHeight: 36, fontWeight: "600", letterSpacing: -0.5 },
  paragraph: { color: colors.muted, fontSize: 15, lineHeight: 23, marginTop: 8 },
  label: { color: colors.faint, fontSize: 12, lineHeight: 16, fontWeight: "600", letterSpacing: 0.2 },
  button: {
    minHeight: 54,
    borderRadius: 14,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.accent,
  },
  buttonText: { color: colors.onAccent, fontSize: 15, fontWeight: "600" },
  secondaryButton: {
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.border,
  },
  secondaryButtonText: { color: colors.ink },
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
  },
  input: {
    backgroundColor: colors.raised,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
    color: colors.ink,
  },
  error: { color: colors.red, fontSize: 14, lineHeight: 20 },
  tabBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 6,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  tab: { flex: 1, minHeight: 52, alignItems: "center", justifyContent: "center", gap: 4, borderRadius: 13 },
  tabActive: { backgroundColor: colors.accentPale },
  tabText: { color: colors.faint, fontSize: 11, lineHeight: 14, fontWeight: "500" },
  tabTextActive: { color: colors.accent, fontWeight: "600" },
  sectionGap: { marginTop: 24 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
});

/** On web the desktop shell gets a soft neutral shadow; native keeps flat depth. */
export const webShellShadow = Platform.select({
  web: styles.webShell,
  default: undefined,
});
