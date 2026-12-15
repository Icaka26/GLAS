import React, { useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { supabase } from '../services/supabase';

type Props = {
  visible: boolean;
  onClose: () => void;
  onAuthenticated: () => void;
};

export default function AuthModal({ visible, onClose, onAuthenticated }: Props) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function sendCode() {
    if (!supabase) {
      Alert.alert('Входът не е настроен', 'Добавете Supabase URL и anon key в mobile/.env.');
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
    setBusy(false);
    if (error) {
      Alert.alert('Неуспешно изпращане', error.message);
      return;
    }
    setSent(true);
  }

  async function verifyCode() {
    if (!supabase) return;
    setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) {
      Alert.alert('Невалиден код', error.message);
      return;
    }
    setSent(false);
    setCode('');
    onAuthenticated();
    onClose();
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Вход с имейл</Text>
          <Text style={styles.body}>Въведете имейла си, за да получите еднократен код и да преглеждате историята на сигналите.</Text>
          <TextInput
            style={styles.input}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="name@example.com"
            value={email}
            onChangeText={setEmail}
          />
          {sent && (
            <TextInput
              style={styles.input}
              keyboardType="number-pad"
              placeholder="Код от имейла"
              value={code}
              onChangeText={setCode}
            />
          )}
          <Pressable style={styles.primary} onPress={sent ? verifyCode : sendCode} disabled={busy || !email.trim()}>
            <Text style={styles.primaryText}>{busy ? 'Моля, изчакайте…' : sent ? 'Потвърди кода' : 'Изпрати код'}</Text>
          </Pressable>
          <Pressable onPress={onClose} style={styles.close}><Text style={styles.closeText}>Продължи като гост / Затвори</Text></Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#164a3588' },
  card: { backgroundColor: '#fff', padding: 24, borderTopLeftRadius: 26, borderTopRightRadius: 26, gap: 14 },
  title: { color: '#164a35', fontSize: 25, fontWeight: '900' },
  body: { color: '#475569', lineHeight: 21 },
  input: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 14, padding: 14, fontSize: 16 },
  primary: { backgroundColor: '#216b4c', borderRadius: 14, padding: 16, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  close: { alignItems: 'center', padding: 8 },
  closeText: { color: '#80620f', fontWeight: '700' },
});
