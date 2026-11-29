import { useEffect, useMemo, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { createNavigationContainerRef, NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './src/state/AuthProvider';
import { RootNavigator } from './src/navigation/RootNavigator';
import { SessionNotificationBridge } from './src/navigation/SessionNotificationBridge';
import { configureNotificationChannel } from './src/services/notifications';
import { sessionLinking } from './src/services/sessionDeepLinks';
import type { RootNavigationParamList } from './src/types/navigation';

export default function App() {
  const navigationRef = useMemo(() => createNavigationContainerRef<RootNavigationParamList>(), []);
  const [navigationReady, setNavigationReady] = useState(false);

  useEffect(() => { void configureNotificationChannel(); }, []);

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <NavigationContainer ref={navigationRef} linking={sessionLinking} onReady={() => setNavigationReady(true)}>
          <StatusBar style="dark" />
          <SessionNotificationBridge navigationRef={navigationRef} navigationReady={navigationReady} />
          <RootNavigator />
        </NavigationContainer>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
