import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { colors } from '../theme';
import { useSessions } from '../state/useSessions';
import type { AppTabParamList, AuthenticatedStackParamList } from '../types/navigation';
import type { TrainingSession } from '../types/domain';
import { ScreenHeading } from '../components/ScreenHeading';
import { StatusBadge } from '../components/StatusBadge';

type Props = CompositeScreenProps<
  BottomTabScreenProps<AppTabParamList, 'Sessions'>,
  NativeStackScreenProps<AuthenticatedStackParamList, 'Main'>
>;

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function statusLabel(status: TrainingSession['status']): string {
  return status.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function errorCopy(status: number | null, kind: string): string {
  if (status === 401) return 'Your sign-in has expired. Please sign in again.';
  if (status === 403) return 'Your account does not have access to training sessions.';
  if (status === 404) return 'The sessions service could not be found.';
  if (kind === 'network') return 'Could not reach the server. Check your connection and try again.';
  return 'Sessions could not be loaded. Please try again.';
}

export function SessionsScreen({ navigation }: Props) {
  const { sessions, source, cachedAt, loading, refreshing, error, refresh } = useSessions();
  const hasCachedSessions = source === 'cache';

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
    <FlatList
      contentContainerStyle={styles.content}
      data={sessions}
      keyExtractor={(session) => session.id}
      refreshing={refreshing}
      onRefresh={() => { void refresh(); }}
      ListHeaderComponent={(
        <View style={styles.header}>
          <ScreenHeading eyebrow="Training activity" title="Sessions" subtitle="Review the training activity available to your account." />
          {hasCachedSessions && (
            <View style={[styles.cacheBanner, error && styles.offlineBanner]}>
              <Text style={styles.cacheText}>
                {error
                  ? `Offline · showing saved data from ${cachedAt ? formatDateTime(cachedAt) : 'an earlier visit'}`
                  : 'Saved data · checking for updates'}
              </Text>
              {error && <Pressable accessibilityRole="button" onPress={() => { void refresh(); }}><Text style={styles.retryLink}>Retry</Text></Pressable>}
            </View>
          )}
          {sessions.length > 0 && error && !hasCachedSessions && (
            <View style={styles.errorBanner}><Text style={styles.errorText}>{errorCopy(error.status, error.kind)}</Text></View>
          )}
        </View>
      )}
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open ${item.title}, ${statusLabel(item.status)}`}
          onPress={() => navigation.navigate('SessionDetail', { sessionId: item.id })}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          <View style={styles.rowTop}>
            <View style={styles.titleGroup}>
              <Text style={styles.rowTitle}>{item.title}</Text>
              <Text style={styles.courseName}>{item.courseName}</Text>
            </View>
            <StatusBadge status={item.status} />
          </View>
          <View style={styles.timeRow}><Text style={styles.timeIcon}>◷</Text><Text style={styles.date}>{formatDateTime(item.startTime)} – {formatDateTime(item.endTime)}</Text></View>
          {item.trainerName && <Text style={styles.meta}>Trainer · {item.trainerName}</Text>}
          {item.jobRole && <Text style={styles.meta}>Role · {item.jobRole}</Text>}
          <View style={styles.cardDivider} />
          <View style={styles.rowBottom}><Text style={styles.room}>Classroom session</Text><Text style={styles.chevron}>→</Text></View>
        </Pressable>
      )}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      ListEmptyComponent={(
        <View style={styles.emptyState}>
          {loading ? (
            <>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.emptyTitle}>Loading sessions</Text>
              <Text style={styles.emptyCopy}>Getting the latest training activity.</Text>
            </>
          ) : error ? (
            <>
              <Text style={styles.emptyTitle}>{error.status === 403 ? 'Access unavailable' : 'Sessions unavailable'}</Text>
              <Text style={styles.emptyCopy}>{errorCopy(error.status, error.kind)}</Text>
              {error.status !== 401 && (
                <Pressable accessibilityRole="button" onPress={() => { void refresh(); }} style={styles.retryButton}>
                  <Text style={styles.retryButtonText}>Try again</Text>
                </Pressable>
              )}
            </>
          ) : (
            <>
              <Text style={styles.emptyTitle}>No sessions yet</Text>
              <Text style={styles.emptyCopy}>Sessions available to your account will appear here.</Text>
            </>
          )}
        </View>
      )}
    />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 32 },
  header: { gap: 8, marginBottom: 18 },
  eyebrow: { color: colors.primary, fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  title: { color: colors.ink, fontSize: 29, fontWeight: '800', letterSpacing: -0.6 },
  subtitle: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  cacheBanner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 4, padding: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 13, backgroundColor: colors.surface },
  offlineBanner: { backgroundColor: '#FFF4DF' },
  cacheText: { flex: 1, color: colors.ink, fontSize: 12, lineHeight: 17 },
  retryLink: { color: colors.primary, fontSize: 13, fontWeight: '700', padding: 4 },
  errorBanner: { padding: 12, borderRadius: 13, backgroundColor: colors.dangerSoft },
  errorText: { color: colors.danger, fontSize: 13, lineHeight: 18 },
  row: { gap: 10, padding: 15, borderWidth: 1, borderColor: colors.border, borderRadius: 19, backgroundColor: colors.surface, elevation: 2, shadowColor: colors.ink, shadowOpacity: 0.04, shadowRadius: 9, shadowOffset: { width: 0, height: 4 } },
  pressed: { opacity: 0.78 },
  rowTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  titleGroup: { flex: 1, gap: 3 },
  rowTitle: { color: colors.ink, fontSize: 15, fontWeight: '800', lineHeight: 21 },
  courseName: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  chevron: { color: colors.primary, fontSize: 15, fontWeight: '800' },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  timeIcon: { color: colors.accent, fontSize: 16 },
  date: { flex: 1, color: colors.ink, fontSize: 11, lineHeight: 17 },
  meta: { color: colors.muted, fontSize: 12 },
  rowBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardDivider: { height: 1, backgroundColor: colors.border },
  room: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  separator: { height: 12 },
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 9, marginTop: 28, paddingHorizontal: 24, paddingVertical: 44, borderWidth: 1, borderColor: colors.border, borderRadius: 20, backgroundColor: colors.surface },
  emptyTitle: { color: colors.ink, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  emptyCopy: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  retryButton: { marginTop: 7, paddingHorizontal: 18, paddingVertical: 11, borderRadius: 13, backgroundColor: colors.primary },
  retryButtonText: { color: colors.surface, fontSize: 13, fontWeight: '700' },
});
