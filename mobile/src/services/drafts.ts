import AsyncStorage from "@react-native-async-storage/async-storage";
import type { LocalDraft } from "../types";

const KEY = "glas:offline-drafts";
const LEGACY_KEY = "signalbg:offline-drafts";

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

export async function getDrafts(): Promise<LocalDraft[]> {
  const value = await readStored();
  return value ? (JSON.parse(value) as LocalDraft[]) : [];
}

export async function saveDraft(draft: LocalDraft): Promise<void> {
  const drafts = await getDrafts();
  await AsyncStorage.setItem(KEY, JSON.stringify([draft, ...drafts.filter((item) => item.id !== draft.id)]));
}

export async function removeDraft(id: string): Promise<void> {
  const drafts = await getDrafts();
  await AsyncStorage.setItem(KEY, JSON.stringify(drafts.filter((item) => item.id !== id)));
}
