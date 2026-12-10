import { Linking, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

type Props = {
  visible: boolean;
  reason: string;
  onClose: () => void;
};

export function Emergency112Modal({ visible, reason, onClose }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.iconWrap}>
            <Ionicons name="warning" size={32} color="#fff" />
          </View>
          <Text style={styles.title}>Възможен спешен случай</Text>
          <Text style={styles.reason}>{reason || "При опасност за живота обадете се веднага на 112."}</Text>
          <Pressable accessibilityRole="button" onPress={() => void Linking.openURL("tel:112")} style={styles.callButton}>
            <Ionicons name="call" size={20} color="#fff" />
            <Text style={styles.callText}>Обади се на 112</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.closeButton}>
            <Text style={styles.closeText}>Затвори</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(3,7,18,.92)", alignItems: "center", justifyContent: "center", padding: 24 },
  card: { width: "100%", maxWidth: 420, borderRadius: 20, borderWidth: 1, borderColor: "#EF4444", backgroundColor: "#131A2B", padding: 20, alignItems: "center" },
  iconWrap: { width: 56, height: 56, borderRadius: 28, backgroundColor: "#EF4444", alignItems: "center", justifyContent: "center" },
  title: { color: "#F8FAFC", fontSize: 22, fontWeight: "800", marginTop: 16, textAlign: "center" },
  reason: { color: "#CBD5E1", fontSize: 15, lineHeight: 22, marginTop: 8, textAlign: "center" },
  callButton: { height: 52, width: "100%", borderRadius: 12, backgroundColor: "#EF4444", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 18 },
  callText: { color: "#fff", fontWeight: "800", fontSize: 16 },
  closeButton: { marginTop: 12, padding: 10 },
  closeText: { color: "#94A3B8", fontWeight: "700" },
});
