import { View } from "react-native";
import type { PublicMapReport } from "../types";
import { buildMapHtml } from "./mapHtml";

type Props = {
  reports: PublicMapReport[];
};

export function ReportMap({ reports }: Props) {
  return (
    <View style={{ flex: 1, overflow: "hidden", borderRadius: 20 }}>
      <iframe
        title="Сигнали само в България за последните 24 часа"
        srcDoc={buildMapHtml(reports)}
        style={{ width: "100%", height: "100%", border: 0, display: "block" }}
      />
    </View>
  );
}
