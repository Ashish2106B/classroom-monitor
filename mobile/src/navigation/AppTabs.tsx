import { Text, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DashboardScreen } from '../screens/DashboardScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { SessionsScreen } from '../screens/SessionsScreen';
import type { AppTabParamList } from '../types/navigation';
import { colors } from '../theme';
import { useAuth } from '../state/AuthProvider';
import { getTabsForRole } from './roleTabs';

const Tab = createBottomTabNavigator<AppTabParamList>();

export function AppTabs() {
  const { state } = useAuth();
  const tabs = state.status === 'authenticated' ? getTabsForRole(state.user.role) : [];

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.ink,
        headerTitleStyle: { fontWeight: '700' },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { height: 66, paddingTop: 7, paddingBottom: 8, backgroundColor: colors.surface, borderTopColor: colors.border, elevation: 14 },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
        tabBarIconStyle: { marginBottom: 1 },
        tabBarIcon: ({ color, focused }) => <TabIcon color={color} focused={focused} name={route.name} />,
      })}
    >
      {tabs.includes('Dashboard') && (
        <Tab.Screen name="Dashboard" component={DashboardScreen} options={{ title: 'Overview' }} />
      )}
      {tabs.includes('Sessions') && (
        <Tab.Screen name="Sessions" component={SessionsScreen} options={{ title: 'Sessions' }} />
      )}
      {tabs.includes('Profile') && (
        <Tab.Screen name="Profile" component={ProfileScreen} options={{ title: 'Profile' }} />
      )}
    </Tab.Navigator>
  );
}

function TabIcon({ color, focused, name }: { color: string; focused: boolean; name: string }) {
  const glyph = name === 'Dashboard' ? '⌂' : name === 'Sessions' ? '▤' : '◉';
  return <View style={{ width: 29, height: 27, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: focused ? colors.primarySoft : 'transparent' }}><Text style={{ color, fontSize: 17, fontWeight: '700' }}>{glyph}</Text></View>;
}
