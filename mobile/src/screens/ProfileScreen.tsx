import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { AppScreen } from '../components/AppScreen';
import { colors } from '../theme';
import { ApiError } from '../services/apiClient';
import { useAuth } from '../state/AuthProvider';
import { getNotificationPermission, requestNotificationPermission } from '../services/notifications';
import type { NotificationPermissionResult } from '../services/notificationsCore';

export function ProfileScreen() {
  const { state, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermissionResult | null>(null);
  const [requestingNotifications, setRequestingNotifications] = useState(false);

  useEffect(() => {
    let active = true;
    const refreshPermission = () => {
      void getNotificationPermission().then((permission) => {
        if (active) setNotificationPermission(permission);
      });
    };
    refreshPermission();
    const subscription = AppState.addEventListener('change', (appState) => {
      if (appState === 'active') refreshPermission();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  async function enableNotifications() {
    if (requestingNotifications) return;
    setRequestingNotifications(true);
    const permission = await requestNotificationPermission();
    setNotificationPermission(permission);
    setRequestingNotifications(false);
  }

  async function openNotificationSettings() {
    try { await Linking.openSettings(); } catch { /* Notifications remain optional if settings cannot be opened. */ }
  }

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
    } catch (error) {
      Alert.alert(
        'Signed out',
        error instanceof ApiError ? error.message : 'Saved sign-in data could not be cleared.',
      );
    } finally {
      setSigningOut(false);
    }
  }

  if (state.status !== 'authenticated') return null;
  const { user } = state;

  return (
    <AppScreen>
      <View style={styles.intro}>
        <Text style={styles.eyebrow}>ACCOUNT</Text>
        <Text style={styles.title}>Profile</Text>
        <Text style={styles.subtitle}>Your account information from Classroom Monitor.</Text>
      </View>
      <View style={styles.avatar}><Text style={styles.avatarLetters}>{user.fullName.trim().charAt(0).toUpperCase()}</Text></View>
      <View style={styles.card}>
        <Text style={styles.name}>{user.fullName}</Text>
        <Text style={styles.detail}>{user.email}</Text>
        <View style={styles.divider} />
        <Text style={styles.label}>Role</Text>
        <Text style={styles.value}>{user.role}</Text>
        <Text style={styles.label}>Institution</Text>
        <Text style={styles.value}>{user.institutionId ?? 'No institution assigned'}</Text>
      </View>
      <View style={styles.notificationCard}>
        <Text style={styles.notificationTitle}>Local notifications</Text>
        <Text style={styles.notificationCopy}>
          Get an alert when an upload finishes after you leave its session or when an analysis status changes while you are elsewhere. These are on-device notifications; remote push is not configured.
        </Text>
        <Text style={styles.notificationStatus}>
          {notificationPermission?.status === 'granted'
            ? 'Notifications are enabled.'
            : notificationPermission?.status === 'unavailable'
              ? 'Notifications are unavailable on this runtime. The app remains fully usable.'
              : 'Notifications are off. You can continue using the app normally.'}
        </Text>
        {notificationPermission?.status !== 'granted' && notificationPermission?.status !== 'unavailable' && (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: requestingNotifications }}
            disabled={requestingNotifications}
            onPress={() => { void (notificationPermission?.canAskAgain ? enableNotifications() : openNotificationSettings()); }}
            style={({ pressed }) => [styles.notificationButton, (pressed || requestingNotifications) && styles.pressed]}
          >
            {requestingNotifications
              ? <ActivityIndicator color={colors.surface} />
              : <Text style={styles.notificationButtonText}>{notificationPermission?.canAskAgain ? 'Enable local notifications' : 'Open notification settings'}</Text>}
          </Pressable>
        )}
        {notificationPermission?.status === 'unavailable' && <Text style={styles.notificationFootnote}>The operating system or runtime did not provide notification permission APIs.</Text>}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Sign out"
        accessibilityState={{ disabled: signingOut }}
        disabled={signingOut}
        onPress={() => { void handleSignOut(); }}
        style={({ pressed }) => [styles.signOutButton, pressed && !signingOut && styles.pressed, signingOut && styles.disabled]}
      >
        {signingOut
          ? <ActivityIndicator color={colors.danger} />
          : <Text style={styles.signOutLabel}>Sign out</Text>}
      </Pressable>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: 8 },
  eyebrow: { color: colors.primary, fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  title: { color: colors.ink, fontSize: 29, fontWeight: '800' },
  subtitle: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  avatar: { width: 72, height: 72, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: colors.primarySoft },
  avatarLetters: { color: colors.primary, fontSize: 24, fontWeight: '800' },
  card: { gap: 8, padding: 17, borderWidth: 1, borderColor: colors.border, borderRadius: 15, backgroundColor: colors.surface },
  notificationCard: { gap: 9, padding: 16, borderWidth: 1, borderColor: colors.border, borderRadius: 15, backgroundColor: colors.surface },
  notificationTitle: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  notificationCopy: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  notificationStatus: { color: colors.ink, fontSize: 12, lineHeight: 18 },
  notificationFootnote: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  notificationButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, borderRadius: 11, backgroundColor: colors.primary },
  notificationButtonText: { color: colors.surface, fontSize: 12, fontWeight: '700' },
  name: { color: colors.ink, fontSize: 17, fontWeight: '700' },
  detail: { color: colors.muted, fontSize: 13 },
  divider: { height: 1, marginVertical: 6, backgroundColor: colors.border },
  label: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  value: { color: colors.ink, fontSize: 14, marginBottom: 5 },
  signOutButton: {
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  signOutLabel: { color: colors.danger, fontSize: 15, fontWeight: '700' },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.55 },
});
