import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";

export type QueuedDraft = {
  id: string;
  photoUri: string;
  latitude: number;
  longitude: number;
  email: string;
  phone: string;
  createdAt: string;
};

const KEY = "glas:offline-report-queue";

export async function getQueuedDrafts(): Promise<QueuedDraft[]> {
  const raw = await AsyncStorage.getItem(KEY);
  return raw ? JSON.parse(raw) as QueuedDraft[] : [];
}

export async function queueDraft(draft: QueuedDraft): Promise<void> {
  const existing = await getQueuedDrafts();
  await AsyncStorage.setItem(KEY, JSON.stringify([draft, ...existing.filter((item) => item.id !== draft.id)]));
}

export async function removeQueuedDraft(id: string): Promise<void> {
  const drafts = await getQueuedDrafts();
  await AsyncStorage.setItem(KEY, JSON.stringify(drafts.filter((item) => item.id !== id)));
}

export function observeConnectivity(onChange: (connected: boolean) => void): () => void {
  const unsubscribe = NetInfo.addEventListener((state) => {
    onChange(state.isConnected === true && state.isInternetReachable !== false);
  });
  return unsubscribe;
}
