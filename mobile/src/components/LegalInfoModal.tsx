import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radii } from "../theme";
import {
  CRITICAL_NOTICE,
  LEGAL_DOCUMENTS,
  LEGAL_NOTICE_VERSION,
  LEGAL_OPERATOR,
} from "../legal";

export { LEGAL_NOTICE_VERSION } from "../legal";

type Props = {
  visible: boolean;
  onClose: () => void;
};

export function LegalInfoModal({ visible, onClose }: Props) {
  const [active, setActive] = useState<string>("summary");
  const document = LEGAL_DOCUMENTS.find((item) => item.id === active) ?? LEGAL_DOCUMENTS[0];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={legalStyles.backdrop}>
        <View style={legalStyles.panel}>
          <View style={legalStyles.header}>
            <View style={legalStyles.headerMark}>
              <Ionicons accessible={false} name="shield-checkmark-outline" size={20} color={colors.accent} />
            </View>
            <View style={legalStyles.headerCopy}>
              <Text style={legalStyles.title}>Правен център</Text>
              <Text style={legalStyles.subtitle}>Поверителност · условия · ограничения</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Затвори" onPress={onClose} style={legalStyles.close}>
              <Ionicons accessible={false} name="close" size={20} color={colors.muted} />
            </Pressable>
          </View>

          <View style={legalStyles.critical}>
            <Ionicons accessible={false} name="warning-outline" size={18} color={colors.red} />
            <Text style={legalStyles.criticalText}>{CRITICAL_NOTICE}</Text>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={legalStyles.tabs}
          >
            {LEGAL_DOCUMENTS.map((item) => {
              const selected = item.id === document.id;
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  onPress={() => setActive(item.id)}
                  style={[legalStyles.tab, selected && legalStyles.tabActive]}
                >
                  <Text style={[legalStyles.tabText, selected && legalStyles.tabTextActive]}>{item.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <ScrollView contentContainerStyle={legalStyles.content} showsVerticalScrollIndicator={false}>
            {LEGAL_OPERATOR.reviewPending ? (
              <View style={legalStyles.pending}>
                <Ionicons accessible={false} name="construct-outline" size={18} color={colors.accent} />
                <Text style={legalStyles.pendingText}>
                  Проектен текст. Преди публично пускане администраторът трябва да попълни юридическото лице,
                  ЕИК, адрес и контакти и да поиска преглед от български юрист.
                </Text>
              </View>
            ) : null}

            <View style={legalStyles.docHeading}>
              <Text style={legalStyles.docTitle}>{document.title}</Text>
              <Text style={legalStyles.docMeta}>Версия {LEGAL_NOTICE_VERSION}</Text>
            </View>

            {document.sections.map((section) => (
              <View key={section.title} style={legalStyles.section}>
                <Text style={legalStyles.sectionTitle}>{section.title}</Text>
                <Text style={legalStyles.body}>{section.body}</Text>
              </View>
            ))}

            <Text style={legalStyles.footerNote}>
              Този текст е информационен проект и не заменя правен съвет. При несъгласие не използвайте услугата.
            </Text>
          </ScrollView>

          <View style={legalStyles.actions}>
            <Pressable accessibilityRole="button" onPress={onClose} style={legalStyles.done}>
              <Text style={legalStyles.doneText}>Разбрах</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const legalStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
    backgroundColor: "rgba(3, 5, 8, 0.86)",
  },
  panel: {
    width: "100%",
    maxWidth: 560,
    maxHeight: "92%",
    backgroundColor: colors.paper,
    borderRadius: radii.sheet,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  header: { flexDirection: "row", alignItems: "center", gap: 11, padding: 18, paddingBottom: 14 },
  headerMark: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: colors.accentPale,
    borderWidth: 1,
    borderColor: "#4A3A18",
  },
  headerCopy: { flex: 1, gap: 2 },
  title: { color: colors.ink, fontSize: 18, fontWeight: "600" },
  subtitle: { color: colors.muted, fontSize: 11 },
  close: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.border,
  },
  critical: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    marginHorizontal: 18,
    padding: 12,
    borderRadius: 11,
    backgroundColor: colors.redPale,
    borderWidth: 1,
    borderColor: "#4A2326",
  },
  criticalText: { flex: 1, color: colors.ink, fontSize: 11, lineHeight: 17 },
  tabs: { gap: 6, paddingHorizontal: 18, paddingVertical: 14 },
  tab: {
    minHeight: 34,
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  tabActive: { borderColor: "#4A3A18", backgroundColor: colors.accentPale },
  tabText: { color: colors.muted, fontSize: 12, fontWeight: "500" },
  tabTextActive: { color: colors.accent, fontWeight: "600" },
  content: { paddingHorizontal: 18, paddingBottom: 20, gap: 16 },
  pending: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    padding: 12,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: "#3D3218",
    backgroundColor: colors.accentPale,
  },
  pendingText: { flex: 1, color: colors.muted, fontSize: 11, lineHeight: 17 },
  docHeading: { gap: 2 },
  docTitle: { color: colors.ink, fontSize: 20, fontWeight: "600" },
  docMeta: { color: colors.faint, fontSize: 11 },
  section: { gap: 5 },
  sectionTitle: { color: colors.ink, fontSize: 14, fontWeight: "600", lineHeight: 20 },
  body: { color: colors.muted, fontSize: 13, lineHeight: 20 },
  footerNote: { color: colors.faint, fontSize: 11, lineHeight: 17, marginTop: 4 },
  actions: { padding: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
  done: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: colors.accent,
  },
  doneText: { color: colors.onAccent, fontSize: 14, fontWeight: "600" },
});
