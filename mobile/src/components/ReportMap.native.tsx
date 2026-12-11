import { WebView } from "react-native-webview";
import type { PublicMapReport } from "../types";
import { buildMapHtml } from "./mapHtml";

type Props = {
  reports: PublicMapReport[];
};

export function ReportMap({ reports }: Props) {
  return (
    <WebView
      javaScriptEnabled
      domStorageEnabled
      originWhitelist={["*"]}
      source={{ html: buildMapHtml(reports) }}
      style={{ flex: 1, borderRadius: 20, overflow: "hidden" }}
    />
  );
}
