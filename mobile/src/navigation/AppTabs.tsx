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
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.ink,
        headerTitleStyle: { fontWeight: '700' },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
      }}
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
