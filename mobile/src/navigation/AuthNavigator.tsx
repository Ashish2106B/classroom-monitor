import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { LoginScreen } from '../screens/LoginScreen';
import { RegistrationScreen } from '../screens/RegistrationScreen';
import type { AuthStackParamList } from '../types/navigation';
import { colors } from '../theme';

const Stack = createNativeStackNavigator<AuthStackParamList>();

export function AuthNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="Registration" component={RegistrationScreen} options={{ headerShown: true, title: 'Account access', headerStyle: { backgroundColor: colors.background }, headerTintColor: colors.ink, headerShadowVisible: false }} />
    </Stack.Navigator>
  );
}
