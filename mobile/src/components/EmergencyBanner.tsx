import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, styles } from "../theme";

export function EmergencyBanner({ reason }: { reason: string }) {
  return (
    <View style={emergencyStyles.card}>
      <View style={emergencyStyles.header}>
        <View style={emergencyStyles.icon}>
          <Ionicons accessible={false} name="warning" size={20} color={colors.red} />
        </View>
        <View style={emergencyStyles.copy}>
          <Text style={emergencyStyles.title}>Не изпращайте сигнал през приложението</Text>
          <Text style={emergencyStyles.text}>
            {reason || "Изглежда има непосредствена опасност. ГЛАС не обработва спешни случаи. Обадете се на 112."}
          </Text>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Обадете се на 112"
        onPress={() => Linking.openURL("tel:112")}
        style={[styles.button, emergencyStyles.button]}
      >
        <Ionicons accessible={false} name="call" size={17} color="#FFFFFF" />
        <Text style={[styles.buttonText, { color: "#FFFFFF" }]}>Обадете се на 112</Text>
      </Pressable>
    </View>
  );
}

const emergencyStyles = StyleSheet.create({
  card: {
    gap: 12,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#5A2B2E",
    backgroundColor: colors.redPale,
  },
  header: { flexDirection: "row", alignItems: "flex-start", gap: 11 },
  icon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 123, 114, 0.12)",
  },
  copy: { flex: 1, gap: 3 },
  title: { color: colors.red, fontSize: 15, lineHeight: 20, fontWeight: "600" },
  text: { color: colors.ink, fontSize: 13, lineHeight: 19 },
  button: { flexDirection: "row", gap: 8, backgroundColor: colors.red },
});
