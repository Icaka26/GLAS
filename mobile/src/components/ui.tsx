import type { ComponentProps, ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radii, styles } from "../theme";

type IconName = ComponentProps<typeof Ionicons>["name"];

type Tone = "accent" | "neutral" | "success" | "danger" | "info";

const toneStyles: Record<Tone, { bg: string; ink: string; border: string }> = {
  accent: { bg: colors.accentPale, ink: colors.accent, border: "#4A3A18" },
  neutral: { bg: colors.raised, ink: colors.muted, border: colors.border },
  success: { bg: colors.greenPale, ink: colors.green, border: "#1D4133" },
  danger: { bg: colors.redPale, ink: colors.red, border: "#4A2326" },
  info: { bg: colors.bluePale, ink: colors.blue, border: "#24364F" },
};

/** The Bulgarian tricolour used once as the product signature. */
export function FlagRule({ width = 26 }: { width?: number }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[ui.flagRule, { width }]}
    >
      <View style={[ui.flagStrip, { backgroundColor: "#E9E7DF" }]} />
      <View style={[ui.flagStrip, { backgroundColor: "#4C9A72" }]} />
      <View style={[ui.flagStrip, { backgroundColor: "#C4575D" }]} />
    </View>
  );
}

export function ScreenIntro({
  eyebrow,
  title,
  description,
  accessory,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  accessory?: ReactNode;
}) {
  return (
    <View style={ui.intro}>
      <View style={ui.introTop}>
        <View style={ui.introCopy}>
          {eyebrow ? <Text style={styles.label}>{eyebrow}</Text> : null}
          <Text style={styles.heading}>{title}</Text>
          {description ? <Text style={styles.paragraph}>{description}</Text> : null}
        </View>
        {accessory}
      </View>
    </View>
  );
}

export function Card({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionHeading({
  title,
  caption,
  action,
}: {
  title: string;
  caption?: string;
  action?: ReactNode;
}) {
  return (
    <View style={ui.sectionHeading}>
      <View style={ui.sectionHeadingCopy}>
        <Text style={ui.sectionTitle}>{title}</Text>
        {caption ? <Text style={ui.sectionCaption}>{caption}</Text> : null}
      </View>
      {action}
    </View>
  );
}

export function Chip({
  label,
  tone = "neutral",
  icon,
}: {
  label: string;
  tone?: Tone;
  icon?: IconName;
}) {
  const palette = toneStyles[tone];
  return (
    <View style={[ui.chip, { backgroundColor: palette.bg, borderColor: palette.border }]}>
      {icon ? <Ionicons accessible={false} name={icon} size={13} color={palette.ink} /> : null}
      <Text style={[ui.chipText, { color: palette.ink }]}>{label}</Text>
    </View>
  );
}

export function IconTile({
  icon,
  tone = "accent",
  size = 40,
}: {
  icon: IconName;
  tone?: Tone;
  size?: number;
}) {
  const palette = toneStyles[tone];
  return (
    <View
      style={[
        ui.iconTile,
        {
          width: size,
          height: size,
          borderRadius: Math.max(10, Math.round(size * 0.3)),
          backgroundColor: palette.bg,
          borderColor: palette.border,
        },
      ]}
    >
      <Ionicons accessible={false} name={icon} size={Math.round(size * 0.46)} color={palette.ink} />
    </View>
  );
}

type ButtonProps = {
  title: string;
  onPress: () => void;
  icon?: IconName;
  disabled?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
};

export function PrimaryButton({
  title,
  onPress,
  icon,
  disabled = false,
  busy = false,
  style,
  accessibilityLabel,
}: ButtonProps) {
  const inactive = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        ui.primaryButton,
        inactive && ui.buttonDisabled,
        pressed && !inactive && ui.buttonPressed,
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={colors.onAccent} />
      ) : icon ? (
        <Ionicons accessible={false} name={icon} size={18} color={colors.onAccent} />
      ) : null}
      <Text style={styles.buttonText}>{title}</Text>
    </Pressable>
  );
}

export function SecondaryButton({
  title,
  onPress,
  icon,
  disabled = false,
  busy = false,
  style,
  accessibilityLabel,
}: ButtonProps) {
  const inactive = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        styles.secondaryButton,
        ui.secondaryButton,
        inactive && ui.buttonDisabled,
        pressed && !inactive && ui.buttonPressed,
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={colors.ink} />
      ) : icon ? (
        <Ionicons accessible={false} name={icon} size={18} color={colors.ink} />
      ) : null}
      <Text style={[styles.buttonText, styles.secondaryButtonText]}>{title}</Text>
    </Pressable>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[ui.divider, style]} />;
}

export function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={ui.stat}>
      <Text style={ui.statValue}>{value}</Text>
      <Text style={ui.statLabel}>{label}</Text>
    </View>
  );
}

const ui = StyleSheet.create({
  flagRule: { flexDirection: "row", height: 3, borderRadius: 2, overflow: "hidden", gap: 1 },
  flagStrip: { flex: 1, height: "100%" },
  intro: { paddingTop: 20, gap: 8 },
  introTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 16 },
  introCopy: { flex: 1, gap: 6 },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 24,
    marginBottom: 12,
  },
  sectionHeadingCopy: { flex: 1, gap: 2 },
  sectionTitle: { color: colors.ink, fontSize: 16, fontWeight: "600" },
  sectionCaption: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  chip: {
    minHeight: 26,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  chipText: { fontSize: 11, fontWeight: "600", lineHeight: 15 },
  iconTile: { alignItems: "center", justifyContent: "center", borderWidth: 1 },
  primaryButton: { flexDirection: "row", gap: 9 },
  secondaryButton: { flexDirection: "row", gap: 9 },
  buttonDisabled: { opacity: 0.45 },
  buttonPressed: { opacity: 0.9, transform: [{ scale: 0.995 }] },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, width: "100%" },
  stat: { flex: 1, gap: 4 },
  statValue: {
    color: colors.ink,
    fontSize: 24,
    lineHeight: 28,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  statLabel: { color: colors.muted, fontSize: 12, lineHeight: 16 },
  innerRadius: { borderRadius: radii.md },
});
