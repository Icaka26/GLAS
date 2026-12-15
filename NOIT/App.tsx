import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import CameraScreen from './src/screens/CameraScreen';
import ReviewAndRouteScreen from './src/screens/ReviewAndRouteScreen';
import HistoryScreen from './src/screens/HistoryScreen';
import AuthModal from './src/components/AuthModal';
import { Analysis } from './src/types';
import { NativeStackScreenProps } from '@react-navigation/native-stack';

export type RootStackParamList = {
  Camera: undefined;
  Review: {
    photoUri: string;
    latitude: number;
    longitude: number;
    language: 'bg' | 'en';
    analysis?: Analysis;
    offlineError?: string;
    draftId?: string;
  };
  History: undefined;
  Auth: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

function AuthRoute({ navigation }: NativeStackScreenProps<RootStackParamList, 'Auth'>) {
  return (
    <AuthModal
      visible
      onClose={() => navigation.goBack()}
      onAuthenticated={() => navigation.goBack()}
    />
  );
}

export default function App() {
  return (
    <NavigationContainer>
      <StatusBar style="dark" />
      <Stack.Navigator initialRouteName="Camera" screenOptions={{
        headerTintColor: '#216b4c',
        headerTitleStyle: { fontWeight: '800' },
        headerStyle: { backgroundColor: '#ffffff' },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: '#ffffff' },
      }}>
        <Stack.Screen name="Camera" component={CameraScreen} options={{ title: 'СигналБГ', headerShown: false, statusBarStyle: 'light' }} />
        <Stack.Screen name="Review" component={ReviewAndRouteScreen} options={{ title: 'Преглед на сигнала' }} />
        <Stack.Screen name="History" component={HistoryScreen} options={{ title: 'История' }} />
        <Stack.Screen name="Auth" component={AuthRoute} options={{ title: 'Вход', presentation: 'transparentModal', headerShown: false }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
