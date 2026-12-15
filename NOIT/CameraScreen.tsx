import React, { useRef, useState } from 'react';
import { Alert, Linking, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { StatusBar } from 'expo-status-bar';
import * as Location from 'expo-location';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { analyzeReport } from '../services/api';
import { saveDraft } from '../services/drafts';
import { RootStackParamList } from '../../App';

type Props = NativeStackScreenProps<RootStackParamList, 'Camera'>;

export default function CameraScreen({ navigation }: Props) {
  const camera = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [busy, setBusy] = useState(false);
  const [language, setLanguage] = useState<'bg' | 'en'>('bg');
  const [cameraActive, setCameraActive] = useState(false);

  async function startCamera() {
    try {
      const result = permission?.granted ? permission : await requestPermission();
      if (!result.granted) {
        Alert.alert('Необходима е камера', 'Разрешете достъп до камерата, за да снимате проблема.');
        return;
      }
      setCameraActive(true);
    } catch (error) {
      Alert.alert('Камерата не е достъпна', error instanceof Error ? error.message : 'Опитайте отново.');
    }
  }

  async function capture() {
    if (!camera.current || busy) return;
    setBusy(true);
    try {
      const locationPermission = await Location.requestForegroundPermissionsAsync();
      if (locationPermission.status !== 'granted') throw new Error('Разрешете достъп до локацията, за да посочим точното място.');
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const picture = await camera.current.takePictureAsync({ quality: 0.8 });
      if (!picture?.uri) throw new Error('Камерата не върна снимка.');
      const coordinates = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      try {
        const analysis = await analyzeReport(picture.uri, coordinates.latitude, coordinates.longitude, language);
        navigation.navigate('Review', { photoUri: picture.uri, ...coordinates, analysis, language });
      } catch (error) {
        const draftId = `${Date.now()}`;
        await saveDraft({
          id: draftId,
          photoUri: picture.uri,
          ...coordinates,
          createdAt: new Date().toISOString(),
          status: 'pending',
        });
        navigation.navigate('Review', {
          photoUri: picture.uri, ...coordinates, language, draftId,
          analysis: undefined, offlineError: error instanceof Error ? error.message : 'Връзката с услугата не е налична.',
        });
      }
    } catch (error) {
      Alert.alert('Неуспешно заснемане', error instanceof Error ? error.message : 'Възникна неочаквана грешка.');
    } finally {
      setBusy(false);
    }
  }

  if (!cameraActive) {
    return (
      <SafeAreaView style={styles.home}>
        <StatusBar style="dark" />
        <ScrollView contentContainerStyle={styles.homeContent} showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <View style={styles.brand}>
              <View style={styles.brandMark}><Text style={styles.brandMarkText}>С</Text></View>
              <View>
                <Text style={styles.brandName}>СигналБГ</Text>
                <Text style={styles.brandCaption}>ЗА ПО-ДОБЪР ГРАД</Text>
              </View>
            </View>
            <Pressable style={styles.language} onPress={() => setLanguage(language === 'bg' ? 'en' : 'bg')}>
              <Text style={styles.languageText}>{language === 'bg' ? 'BG  /  EN' : 'EN  /  BG'}</Text>
            </Pressable>
          </View>

          <View style={styles.actions}>
            <Pressable style={styles.historyButton} onPress={() => navigation.navigate('History')}>
              <Text style={styles.historyText}>Моите сигнали</Text>
            </Pressable>
            <Pressable style={styles.loginButton} onPress={() => navigation.navigate('Auth')}>
              <Text style={styles.loginText}>Вход</Text>
            </Pressable>
          </View>

          <View style={styles.hero}>
            <View style={styles.heroOrbit} />
            <View style={styles.heroLabel}><Text style={styles.heroLabelText}>ГРАЖДАНСКИ СИГНАЛИ</Text></View>
            <Text style={styles.heroTitle}>Забеляза проблем?{'\n'}Нека го поправим.</Text>
            <Text style={styles.heroCopy}>Снимай го. Ще помогнем сигналът да стигне до правилното място.</Text>
            <Pressable style={styles.startButton} onPress={startCamera}>
              <Text style={styles.startButtonText}>Подай сигнал</Text>
              <Text style={styles.startButtonArrow}>→</Text>
            </Pressable>
            <Text style={styles.heroFootnote}>Около 2 минути · Не е нужна регистрация</Text>
          </View>

          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>Лесно е да помогнеш</Text>
            <Text style={styles.sectionSubtitle}>От снимката до правилния адресат</Text>
          </View>
          <View style={styles.steps}>
            <View style={styles.step}>
              <View style={styles.stepNumber}><Text style={styles.stepNumberText}>01</Text></View>
              <Text style={styles.stepTitle}>Снимай</Text>
              <Text style={styles.stepCopy}>Покажи проблема</Text>
            </View>
            <View style={styles.stepDivider} />
            <View style={styles.step}>
              <View style={styles.stepNumber}><Text style={styles.stepNumberText}>02</Text></View>
              <Text style={styles.stepTitle}>Провери</Text>
              <Text style={styles.stepCopy}>Редактирай сигнала</Text>
            </View>
            <View style={styles.stepDivider} />
            <View style={styles.step}>
              <View style={styles.stepNumber}><Text style={styles.stepNumberText}>03</Text></View>
              <Text style={styles.stepTitle}>Изпрати</Text>
              <Text style={styles.stepCopy}>До правилната служба</Text>
            </View>
          </View>

          <View style={styles.categories}>
            <Text style={styles.categoriesTitle}>За какво можеш да подадеш сигнал</Text>
            <View style={styles.chips}>
              {['Пътища', 'Вода', 'Осветление', 'Чистота'].map((item) => (
                <View key={item} style={styles.chip}><Text style={styles.chipText}>{item}</Text></View>
              ))}
            </View>
          </View>

          <Pressable style={styles.emergency} onPress={() => Linking.openURL('tel:112')}>
            <View style={styles.emergencyMark}><Text style={styles.emergencyMarkText}>!</Text></View>
            <View style={styles.emergencyCopy}>
              <Text style={styles.emergencyTitle}>Спешен случай?</Text>
              <Text style={styles.emergencyText}>Не подавай сигнал тук. Обади се на 112.</Text>
            </View>
            <Text style={styles.emergencyArrow}>→</Text>
          </Pressable>
          <Text style={styles.footer}>Снимай само от безопасно място.</Text>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" />
      <SafeAreaView style={styles.overlay}>
        <View style={styles.top}>
          <Pressable style={styles.smallButton} onPress={() => setCameraActive(false)}>
            <Text style={styles.smallButtonText}>Назад</Text>
          </Pressable>
          <Pressable style={styles.smallButton} onPress={() => setLanguage(language === 'bg' ? 'en' : 'bg')}>
            <Text style={styles.smallButtonText}>{language === 'bg' ? 'BG / EN' : 'EN / BG'}</Text>
          </Pressable>
        </View>
        <View style={styles.cameraFrame}>
          <View style={styles.frameCornerTopLeft} />
          <View style={styles.frameCornerTopRight} />
          <View style={styles.frameCornerBottomLeft} />
          <View style={styles.frameCornerBottomRight} />
          <Text style={styles.frameHint}>Постави проблема в рамката</Text>
        </View>
        <View style={styles.bottom}>
          <View style={styles.banner}>
            <Text style={styles.bannerTitle}>Само за неаварийни проблеми</Text>
            <Text style={styles.bannerText}>При пожар, пострадал човек или непосредствена опасност се отдалечи и се обади на 112.</Text>
            <Pressable onPress={() => Linking.openURL('tel:112')}><Text style={styles.call}>Обади се на 112 →</Text></Pressable>
          </View>
          <View style={styles.instruction}>
            <Text style={styles.accent}>СТЪПКА 1</Text>
            <Text style={styles.hint}>Снимай проблема от безопасно място.</Text>
          </View>
          <Pressable style={[styles.capture, busy && styles.disabled]} onPress={capture} disabled={busy}>
            <Text style={styles.captureText}>{busy ? 'Обработване…' : 'Снимай и анализирай'}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  home: { flex: 1, backgroundColor: '#ffffff' },
  homeContent: { paddingHorizontal: 22, paddingTop: 12, paddingBottom: 30, gap: 20 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#216b4c', alignItems: 'center', justifyContent: 'center' },
  brandMarkText: { color: '#ffffff', fontWeight: '900', fontSize: 24 },
  brandName: { color: '#164a35', fontWeight: '900', fontSize: 18 },
  brandCaption: { color: '#74877a', fontWeight: '800', fontSize: 9, letterSpacing: 1.1, marginTop: 2 },
  language: { backgroundColor: '#fffaf0', borderColor: '#ead9a6', borderWidth: 1, borderRadius: 18, paddingVertical: 8, paddingHorizontal: 12 },
  languageText: { color: '#80620f', fontSize: 12, fontWeight: '900' },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: -7 },
  historyButton: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 8 },
  historyText: { color: '#216b4c', fontWeight: '800', fontSize: 13 },
  loginButton: { paddingVertical: 8, paddingHorizontal: 15, borderRadius: 16, backgroundColor: '#eaf3ed' },
  loginText: { color: '#164a35', fontWeight: '800', fontSize: 13 },
  hero: { backgroundColor: '#164a35', borderRadius: 26, padding: 22, overflow: 'hidden', gap: 12 },
  heroOrbit: { position: 'absolute', right: -52, top: -50, width: 180, height: 180, borderRadius: 90, borderWidth: 1, borderColor: '#ffffff24' },
  heroLabel: { alignSelf: 'flex-start', backgroundColor: '#d8bd69', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 },
  heroLabelText: { color: '#164a35', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  heroTitle: { color: '#ffffff', fontSize: 30, fontWeight: '900', lineHeight: 35, letterSpacing: -0.5, marginTop: 4 },
  heroCopy: { color: '#d8e7dc', fontSize: 14, lineHeight: 21, maxWidth: 290 },
  startButton: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#ffffff', borderRadius: 15, paddingVertical: 15, paddingHorizontal: 17, marginTop: 3 },
  startButtonText: { color: '#164a35', fontWeight: '900', fontSize: 16 },
  startButtonArrow: { color: '#9a7413', fontSize: 21, fontWeight: '900' },
  heroFootnote: { color: '#c4d7ca', fontSize: 11, fontWeight: '600', textAlign: 'center' },
  sectionHeading: { gap: 4, marginTop: 1 },
  sectionTitle: { color: '#164a35', fontWeight: '900', fontSize: 19 },
  sectionSubtitle: { color: '#728077', fontSize: 12 },
  steps: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#f6f9f6', borderRadius: 19, padding: 14 },
  step: { flex: 1, gap: 5 },
  stepNumber: { width: 28, height: 28, borderRadius: 10, backgroundColor: '#e4efe7', alignItems: 'center', justifyContent: 'center' },
  stepNumberText: { color: '#216b4c', fontSize: 10, fontWeight: '900' },
  stepTitle: { color: '#164a35', fontWeight: '900', fontSize: 12 },
  stepCopy: { color: '#718078', fontSize: 9, lineHeight: 12 },
  stepDivider: { width: 1, height: 52, backgroundColor: '#dce8df', marginHorizontal: 7 },
  categories: { gap: 10 },
  categoriesTitle: { color: '#164a35', fontSize: 14, fontWeight: '900' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#dce8df', borderRadius: 15, paddingHorizontal: 11, paddingVertical: 7 },
  chipText: { color: '#426653', fontSize: 11, fontWeight: '700' },
  emergency: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: '#fff7f6', borderWidth: 1, borderColor: '#f3d4d0', borderRadius: 17, padding: 13 },
  emergencyMark: { width: 30, height: 30, borderRadius: 10, backgroundColor: '#b42318', alignItems: 'center', justifyContent: 'center' },
  emergencyMarkText: { color: '#ffffff', fontWeight: '900', fontSize: 18 },
  emergencyCopy: { flex: 1, gap: 2 },
  emergencyTitle: { color: '#912018', fontWeight: '900', fontSize: 12 },
  emergencyText: { color: '#75423e', fontSize: 10, lineHeight: 14 },
  emergencyArrow: { color: '#b42318', fontWeight: '900', fontSize: 19 },
  footer: { color: '#7b8880', textAlign: 'center', fontSize: 10, marginTop: -9 },
  screen: { flex: 1, backgroundColor: '#020617' },
  overlay: { flex: 1, justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 },
  top: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  smallButton: { backgroundColor: '#ffffffed', borderColor: '#216b4c', borderWidth: 1, paddingVertical: 9, paddingHorizontal: 13, borderRadius: 18 },
  smallButtonText: { color: '#164a35', fontWeight: '800' },
  cameraFrame: { width: '76%', height: 190, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  frameCornerTopLeft: { position: 'absolute', top: 0, left: 0, width: 25, height: 25, borderTopWidth: 3, borderLeftWidth: 3, borderColor: '#ffffff' },
  frameCornerTopRight: { position: 'absolute', top: 0, right: 0, width: 25, height: 25, borderTopWidth: 3, borderRightWidth: 3, borderColor: '#ffffff' },
  frameCornerBottomLeft: { position: 'absolute', bottom: 0, left: 0, width: 25, height: 25, borderBottomWidth: 3, borderLeftWidth: 3, borderColor: '#ffffff' },
  frameCornerBottomRight: { position: 'absolute', bottom: 0, right: 0, width: 25, height: 25, borderBottomWidth: 3, borderRightWidth: 3, borderColor: '#ffffff' },
  frameHint: { color: '#ffffff', fontWeight: '800', backgroundColor: '#00000066', borderRadius: 10, paddingVertical: 6, paddingHorizontal: 10 },
  bottom: { gap: 12, padding: 16, backgroundColor: '#ffffff', borderRadius: 24, borderWidth: 1, borderColor: '#e5eee8' },
  banner: { backgroundColor: '#b42318', borderRadius: 16, padding: 14 },
  bannerTitle: { color: '#fff', fontSize: 16, fontWeight: '900', marginBottom: 5 },
  bannerText: { color: '#fff', lineHeight: 18, fontSize: 13 },
  call: { color: '#fff', fontSize: 16, fontWeight: '900', textDecorationLine: 'underline', marginTop: 8 },
  instruction: { gap: 3 },
  accent: { color: '#9a7413', fontSize: 11, letterSpacing: 1.2, fontWeight: '900' },
  hint: { color: '#164a35', fontWeight: '700' },
  capture: { backgroundColor: '#216b4c', borderRadius: 15, alignItems: 'center', paddingVertical: 17 },
  disabled: { opacity: 0.7 },
  captureText: { color: '#fff', fontSize: 17, fontWeight: '800' },
});
