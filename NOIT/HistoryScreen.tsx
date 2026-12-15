import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../App';
import { fetchMyReports } from '../services/api';
import { getDrafts } from '../services/drafts';
import { supabase } from '../services/supabase';
import { Draft, Report } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'History'>;

function statusLabel(status: string) {
  switch (status) {
    case 'ai_analyzed': return 'Записан';
    case 'dispatched': return 'Изпратен';
    case 'acknowledged': return 'Потвърден';
    default: return status;
  }
}

export default function HistoryScreen({ navigation }: Props) {
  const [reports, setReports] = useState<Report[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setDrafts(await getDrafts());
      const { data } = await supabase?.auth.getSession() ?? { data: { session: null } };
      if (data.session?.access_token) setReports(await fetchMyReports(data.session.access_token));
      else setReports([]);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Неуспешно зареждане.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Моите сигнали</Text>
        {loading && <ActivityIndicator color="#0f766e" />}
        {!!error && <Text style={styles.error}>{error}</Text>}
        {!loading && !supabase && <Text style={styles.note}>Входът и синхронизирана история изискват Supabase конфигурация.</Text>}
        {!loading && supabase && reports.length === 0 && <View style={styles.note}><Text style={styles.noteTitle}>Историята ви е готова</Text><Text style={styles.body}>Влезте с имейл, за да виждате сигналите и актуалните им статуси.</Text><Pressable onPress={() => navigation.navigate('Auth')}><Text style={styles.link}>Вход с имейл</Text></Pressable></View>}
        {reports.map((report) => (
          <View key={report.id} style={styles.card}>
            <View style={styles.row}><Text style={styles.cardTitle}>{report.institution}</Text><Text style={styles.status}>{statusLabel(report.status)}</Text></View>
            <Text style={styles.body}>{report.explanation}</Text>
            <Text style={styles.muted}>{report.category} · {report.severity} · {new Date(report.created_at).toLocaleString('bg-BG')}</Text>
          </View>
        ))}
        {!!drafts.length && <Text style={styles.section}>Чернови на това устройство ({drafts.length})</Text>}
        {drafts.map((draft) => (
          <Pressable key={draft.id} style={styles.card} onPress={() => navigation.navigate('Review', {
            photoUri: draft.photoUri,
            latitude: draft.latitude,
            longitude: draft.longitude,
            language: 'bg',
            draftId: draft.id,
            offlineError: 'Черновата е запазена на устройството. Свържете се с интернет и повторете анализа.',
          })}>
            <Text style={styles.cardTitle}>Чака анализ или изпращане · Натиснете, за да продължите</Text>
            <Text style={styles.muted}>{draft.latitude.toFixed(5)}, {draft.longitude.toFixed(5)} · {new Date(draft.createdAt).toLocaleString()}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#ffffff' },
  content: { padding: 20, gap: 14, paddingBottom: 40 },
  title: { fontSize: 28, fontWeight: '900', color: '#164a35', letterSpacing: -0.5 },
  section: { marginTop: 8, fontWeight: '800', fontSize: 18, color: '#164a35' },
  card: { backgroundColor: '#ffffff', padding: 16, borderRadius: 16, gap: 9, borderWidth: 1, borderColor: '#dce8df', borderLeftWidth: 4, borderLeftColor: '#216b4c' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  cardTitle: { flex: 1, color: '#164a35', fontWeight: '800' },
  status: { color: '#80620f', fontWeight: '900' },
  body: { color: '#334155', lineHeight: 20 },
  muted: { color: '#64748b', fontSize: 12 },
  error: { color: '#b42318' },
  note: { padding: 18, backgroundColor: '#eaf3ed', borderRadius: 16, gap: 8 },
  noteTitle: { color: '#164a35', fontWeight: '900', fontSize: 17 },
  link: { color: '#216b4c', fontWeight: '800', paddingTop: 8 },
});
