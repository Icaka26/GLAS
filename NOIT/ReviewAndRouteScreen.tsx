import React, { useEffect, useState } from 'react';
import { Alert, Image, Linking, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../App';
import { analyzeReport, submitReport } from '../services/api';
import { removeDraft, saveDraft } from '../services/drafts';
import { createComplaint } from '../services/complaint';
import { Analysis } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'Review'>;

export default function ReviewAndRouteScreen({ route, navigation }: Props) {
  const { photoUri, latitude, longitude, language, offlineError } = route.params;
  const [analysis, setAnalysis] = useState<Analysis | undefined>(route.params.analysis);
  const [email, setEmail] = useState('');
  const [complaint, setComplaint] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (analysis) setComplaint(createComplaint(analysis, latitude, longitude, email || 'your-email@example.com', language).complaint);
  }, [analysis, latitude, longitude, language]);

  function updateComplaint(next: string) {
    setComplaint(next);
  }

  async function retryAnalysis() {
    setBusy(true);
    try {
      const result = await analyzeReport(photoUri, latitude, longitude, language);
      setAnalysis(result);
      navigation.setParams({ analysis: result, offlineError: undefined });
    } catch (error) {
      Alert.alert('Анализът не бе успешен', error instanceof Error ? error.message : 'Проверете връзката и опитайте отново.');
    } finally {
      setBusy(false);
    }
  }

  async function sendReport() {
    if (!analysis || analysis.diagnosis.emergency) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      Alert.alert('Невалиден имейл', 'Въведете имейл за потвърждение и обратна връзка.');
      return;
    }
    setBusy(true);
    try {
      const payload = createComplaint(analysis, latitude, longitude, email.trim(), language);
      payload.complaint = complaint;
      const result = await submitReport(photoUri, payload);
      if (route.params.draftId) await removeDraft(route.params.draftId);
      Alert.alert(result.status === 'queued' ? 'Сигналът е приет' : 'Сигналът е записан', result.message, [
        { text: 'Добре', onPress: () => navigation.popToTop() },
      ]);
    } catch (error) {
      await saveDraft({
        id: route.params.draftId || `${Date.now()}`, photoUri, latitude, longitude,
        createdAt: new Date().toISOString(), status: 'pending',
      });
      Alert.alert('Неуспешно изпращане', error instanceof Error ? error.message : 'Сигналът е запазен като офлайн чернова.');
    } finally {
      setBusy(false);
    }
  }

  const diagnosis = analysis?.diagnosis;
  const emergency = diagnosis?.emergency === true;
  const institution = analysis?.routing?.institution;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Проверка на сигнала</Text>
        <Image source={{ uri: photoUri }} style={styles.photo} />
        <Text style={styles.coordinates}>{latitude.toFixed(6)}, {longitude.toFixed(6)}</Text>
        {offlineError && !analysis && (
          <View style={styles.offline}>
            <Text style={styles.offlineTitle}>Черновата е запазена на телефона</Text>
            <Text style={styles.body}>{offlineError}</Text>
            <Pressable style={styles.secondary} onPress={retryAnalysis} disabled={busy}><Text style={styles.secondaryText}>Опитай анализа отново</Text></Pressable>
          </View>
        )}
        {emergency && (
          <View style={styles.emergency}>
            <Text style={styles.emergencyTitle}>Възможна спешна ситуация — НЕ изпращайте сигнал за ремонт</Text>
            <Text style={styles.emergencyText}>{diagnosis?.emergency_reason || diagnosis?.explanation}</Text>
            <Pressable style={styles.callButton} onPress={() => Linking.openURL('tel:112')}><Text style={styles.callText}>Обади се на 112</Text></Pressable>
          </View>
        )}
        {diagnosis && !emergency && (
          <>
            <View style={styles.badges}>
              <Text style={styles.badge}>{diagnosis.category}</Text>
              <Text style={[styles.badge, diagnosis.severity === 'critical' || diagnosis.severity === 'high' ? styles.high : null]}>{diagnosis.severity}</Text>
              <Text style={styles.confidence}>Увереност {Math.round(diagnosis.confidence * 100)}%</Text>
            </View>
            <Text style={styles.section}>Какво е установено</Text>
            <Text style={styles.body}>{diagnosis.explanation}</Text>
            {institution && <View style={styles.route}><Text style={styles.routeTitle}>Предложен получател</Text><Text style={styles.routeName}>{institution}</Text><Text style={styles.body}>{analysis?.routing?.recipient_email || 'Няма потвърден имейл за автоматично изпращане.'}</Text></View>}
            <Text style={styles.section}>Адрес</Text>
            <Text style={styles.body}>{analysis?.address.display_name || 'Адресът не е разпознат; координатите са включени.'}</Text>
            <Pressable onPress={() => Linking.openURL(analysis?.maps_url || `https://maps.google.com/?q=${latitude},${longitude}`)}>
              <Text style={styles.link}>Отвори точното място в Google Maps</Text>
            </Pressable>
            <Text style={styles.section}>Текст на сигнала — можете да го редактирате</Text>
            <TextInput style={styles.complaint} multiline value={complaint} onChangeText={updateComplaint} />
            <TextInput style={styles.input} autoCapitalize="none" keyboardType="email-address" placeholder="Вашият имейл за обратна връзка" value={email} onChangeText={(value) => {
              setEmail(value);
              if (analysis) setComplaint(createComplaint(analysis, latitude, longitude, value || 'your-email@example.com', language).complaint);
            }} />
            <Pressable style={[styles.send, busy && styles.dim]} onPress={sendReport} disabled={busy}>
              <Text style={styles.sendText}>{busy ? 'Изпращане…' : 'Изпрати сигнал'}</Text>
            </Pressable>
          </>
        )}
        {diagnosis && emergency && <Text style={styles.blocked}>Насочването и изпращането са блокирани заради правилото за безопасност.</Text>}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#ffffff' },
  content: { padding: 20, gap: 14, paddingBottom: 44 },
  title: { fontSize: 28, fontWeight: '900', color: '#164a35', letterSpacing: -0.5 },
  photo: { width: '100%', height: 245, borderRadius: 20, backgroundColor: '#e8efe9' },
  coordinates: { color: '#64748b', fontVariant: ['tabular-nums'] },
  offline: { backgroundColor: '#fff9e8', borderColor: '#e2c76f', borderWidth: 1, padding: 14, borderRadius: 16, gap: 9 },
  offlineTitle: { color: '#765b10', fontWeight: '800', fontSize: 16 },
  secondary: { backgroundColor: '#216b4c', padding: 12, borderRadius: 12, alignItems: 'center' },
  secondaryText: { color: '#fff', fontWeight: '700' },
  emergency: { backgroundColor: '#b42318', borderRadius: 16, padding: 16, gap: 9 },
  emergencyTitle: { color: '#fff', fontWeight: '900', fontSize: 18 },
  emergencyText: { color: '#fff', lineHeight: 21 },
  callButton: { backgroundColor: '#fff', padding: 13, borderRadius: 10, alignItems: 'center' },
  callText: { color: '#b42318', fontWeight: '900', fontSize: 17 },
  badges: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  badge: { backgroundColor: '#e6f1e9', color: '#164a35', borderRadius: 20, paddingHorizontal: 11, paddingVertical: 6, overflow: 'hidden', fontWeight: '800' },
  high: { backgroundColor: '#fee4e2', color: '#912018' },
  confidence: { color: '#80620f', fontWeight: '700' },
  section: { fontSize: 17, fontWeight: '800', color: '#164a35', marginTop: 5 },
  body: { color: '#334155', lineHeight: 22 },
  route: { backgroundColor: '#eaf3ed', borderColor: '#c6ddce', borderWidth: 1, padding: 15, borderRadius: 16, gap: 5 },
  routeTitle: { color: '#216b4c', fontWeight: '800' },
  routeName: { color: '#164a35', fontWeight: '900', fontSize: 17 },
  link: { color: '#216b4c', fontWeight: '800', textDecorationLine: 'underline' },
  complaint: { minHeight: 190, textAlignVertical: 'top', backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#cbd5e1', padding: 14, color: '#0f172a' },
  input: { backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#cbd5e1', padding: 14, fontSize: 16 },
  send: { backgroundColor: '#216b4c', borderRadius: 14, padding: 17, alignItems: 'center' },
  sendText: { color: '#fff', fontWeight: '900', fontSize: 17 },
  dim: { opacity: 0.65 },
  blocked: { color: '#912018', fontWeight: '800' },
});
