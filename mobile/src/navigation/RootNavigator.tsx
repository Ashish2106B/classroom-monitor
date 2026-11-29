import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuth } from '../state/AuthProvider';
import { AppTabs } from './AppTabs';
import { AuthNavigator } from './AuthNavigator';
import { SessionDetailScreen } from '../screens/SessionDetailScreen';
import type { AuthenticatedStackParamList } from '../types/navigation';
import { colors } from '../theme';

const Stack = createNativeStackNavigator<AuthenticatedStackParamList>();

function AuthenticatedNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.ink,
        headerTitleStyle: { fontWeight: '800', fontSize: 15 },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="Main" component={AppTabs} options={{ headerShown: false }} />
      <Stack.Screen
        name="SessionDetail"
        component={SessionDetailScreen}
        options={{ title: 'Session details' }}
      />
    </Stack.Navigator>
  );
}

export function RootNavigator() {
  const { state } = useAuth();

  if (state.status === 'initializing') {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} size="large" />
        <Text style={styles.loadingText}>Restoring your sign-in…</Text>
      </View>
    );
  }

  return state.status === 'authenticated' ? <AuthenticatedNavigator /> : <AuthNavigator />;
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: colors.background },
  loadingText: { color: colors.muted, fontSize: 14 },
});
