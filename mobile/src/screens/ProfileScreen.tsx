import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { AppScreen } from '../components/AppScreen';
import { colors } from '../theme';
import { ApiError } from '../services/apiClient';
import { useAuth } from '../state/AuthProvider';
import { getNotificationPermission, requestNotificationPermission } from '../services/notifications';
import type { NotificationPermissionResult } from '../services/notificationsCore';
import { ScreenHeading } from '../components/ScreenHeading';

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
    <AppScreen topInset>
      <ScreenHeading eyebrow="Account" title="Profile" subtitle="Your account and notification preferences." />
      <View style={styles.profileHero}>
        <View style={styles.profileTop}>
          <View style={styles.avatar}><Text style={styles.avatarLetters}>{user.fullName.trim().charAt(0).toUpperCase()}</Text></View>
          <View style={styles.roleBadge}><View style={styles.roleDot} /><Text style={styles.roleText}>{user.role.replaceAll('_', ' ')}</Text></View>
        </View>
        <Text style={styles.name}>{user.fullName}</Text>
        <Text style={styles.detail}>{user.email}</Text>
        <View style={styles.profileDivider} />
        <Text style={styles.profileLabel}>INSTITUTION</Text>
        <Text selectable style={styles.institution}>{user.institutionId ?? 'No institution assigned'}</Text>
      </View>
      <View style={styles.notificationCard}>
        <View style={styles.notificationHeading}><View style={styles.notificationIcon}><Text style={styles.notificationGlyph}>◉</Text></View><View style={styles.notificationCopyGroup}><Text style={styles.notificationTitle}>Local notifications</Text><Text style={styles.notificationLabel}>ON THIS DEVICE</Text></View></View>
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
  profileHero: { gap: 8, padding: 18, borderWidth: 1, borderColor: colors.border, borderRadius: 22, backgroundColor: colors.surface, elevation: 2, shadowColor: colors.ink, shadowOpacity: 0.05, shadowRadius: 14, shadowOffset: { width: 0, height: 5 } },
  profileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  avatar: { width: 62, height: 62, alignItems: 'center', justifyContent: 'center', borderRadius: 21, backgroundColor: colors.primarySoft },
  avatarLetters: { color: colors.primary, fontSize: 23, fontWeight: '800' },
  roleBadge: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 20, backgroundColor: colors.accentSoft },
  roleDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent },
  roleText: { color: colors.accent, fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },
  name: { color: colors.ink, fontSize: 18, fontWeight: '800' },
  detail: { color: colors.muted, fontSize: 12 },
  profileDivider: { height: 1, marginVertical: 7, backgroundColor: colors.border },
  profileLabel: { color: colors.muted, fontSize: 9, fontWeight: '800', letterSpacing: 0.8 },
  institution: { color: colors.ink, fontSize: 12, lineHeight: 18 },
  notificationCard: { gap: 10, padding: 16, borderWidth: 1, borderColor: colors.border, borderRadius: 20, backgroundColor: colors.surface },
  notificationHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  notificationIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.primarySoft },
  notificationGlyph: { color: colors.primary, fontSize: 15 },
  notificationCopyGroup: { gap: 2 },
  notificationTitle: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  notificationLabel: { color: colors.muted, fontSize: 8, fontWeight: '800', letterSpacing: 0.9 },
  notificationCopy: { color: colors.muted, fontSize: 11, lineHeight: 17 },
  notificationStatus: { color: colors.ink, fontSize: 11, lineHeight: 17 },
  notificationFootnote: { color: colors.muted, fontSize: 10, lineHeight: 15 },
  notificationButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, borderRadius: 12, backgroundColor: colors.primary },
  notificationButtonText: { color: colors.surface, fontSize: 11, fontWeight: '700' },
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
