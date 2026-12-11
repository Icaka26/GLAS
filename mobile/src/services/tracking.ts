import AsyncStorage from "@react-native-async-storage/async-storage";

export type TrackedReport = {
  id: string;
  token: string;
  status: string;
  institution: string;
  template_type?: "VIK" | "ELECTRICITY" | "MUNICIPALITY_APK" | "ROAD_API";
  email_template_used?: "VIK" | "ELECTRICITY" | "MUNICIPALITY_APK" | "ROAD_API";
  sms_status?: string;
  createdAt: string;
};

const KEY = "glas:tracking";
const LEGACY_KEY = "signalbg:tracking";

async function readStored(): Promise<string | null> {
  const value = await AsyncStorage.getItem(KEY);
  if (value !== null) return value;

  const legacy = await AsyncStorage.getItem(LEGACY_KEY);
  if (legacy !== null) {
    await AsyncStorage.setItem(KEY, legacy);
    await AsyncStorage.removeItem(LEGACY_KEY);
  }
  return legacy;
}

export async function getTrackedReports(): Promise<TrackedReport[]> {
  const value = await readStored();
  return value ? (JSON.parse(value) as TrackedReport[]) : [];
}

export async function addTrackedReport(report: TrackedReport): Promise<void> {
  const reports = await getTrackedReports();
  await AsyncStorage.setItem(KEY, JSON.stringify([report, ...reports.filter((item) => item.id !== report.id)]));
}
