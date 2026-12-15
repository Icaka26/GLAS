import AsyncStorage from '@react-native-async-storage/async-storage';
import { Draft } from '../types';

const KEY = 'signalbg.offline-drafts.v1';

export async function saveDraft(draft: Draft): Promise<void> {
  const drafts = await getDrafts();
  await AsyncStorage.setItem(KEY, JSON.stringify([draft, ...drafts.filter((item) => item.id !== draft.id)]));
}

export async function getDrafts(): Promise<Draft[]> {
  const value = await AsyncStorage.getItem(KEY);
  if (!value) return [];
  try {
    return JSON.parse(value) as Draft[];
  } catch (error) {
    throw new Error(`Could not read offline report drafts: ${String(error)}`);
  }
}

export async function removeDraft(id: string): Promise<void> {
  const drafts = await getDrafts();
  await AsyncStorage.setItem(KEY, JSON.stringify(drafts.filter((draft) => draft.id !== id)));
}
