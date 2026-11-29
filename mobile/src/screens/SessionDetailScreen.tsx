import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppScreen } from '../components/AppScreen';
import { colors } from '../theme';
import { useSessionDetail } from '../state/useSessionDetail';
import { SessionImagesPanel } from '../components/SessionImagesPanel';
import { SessionAnalysisPanel } from '../components/SessionAnalysisPanel';
import { useSessionImages } from '../state/useSessionImages';
import type { AuthenticatedStackParamList } from '../types/navigation';
import type { TrainingSession } from '../types/domain';

type Props = NativeStackScreenProps<AuthenticatedStackParamList, 'SessionDetail'>;

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeStyle: 'short' }).format(date);
}

function statusLabel(status: TrainingSession['status']): string {
  return status.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function SessionDetailScreen({ route }: Props) {
  const { session, source, cachedAt, loading, refreshing, error, notFound, refresh } = useSessionDetail(route.params.sessionId);
  const sessionImages = useSessionImages(route.params.sessionId, Boolean(session));

  if (loading && !session) {
    return (
      <AppScreen>
        <View style={styles.feedback}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.feedbackTitle}>Loading session</Text>
          <Text style={styles.feedbackCopy}>Fetching the latest session details.</Text>
        </View>
      </AppScreen>
    );
  }

  if (notFound) {
    return (
      <AppScreen>
        <View style={styles.feedback}>
          <Text style={styles.feedbackTitle}>Session not found</Text>
          <Text style={styles.feedbackCopy}>This session may have been removed or is no longer available to your account.</Text>
        </View>
      </AppScreen>
    );
  }

  if (!session) {
    const message = error?.status === 403
      ? 'Your account does not have access to this session.'
      : error?.status === 401
        ? 'Your sign-in has expired. Please sign in again.'
        : error?.kind === 'network'
          ? 'Could not reach the server. Check your connection and try again.'
          : 'Session details could not be loaded.';
    return (
      <AppScreen>
        <View style={styles.feedback}>
          <Text style={styles.feedbackTitle}>{error?.status === 403 ? 'Access unavailable' : 'Session unavailable'}</Text>
          <Text style={styles.feedbackCopy}>{message}</Text>
          {error?.status !== 401 && (
            <Pressable accessibilityRole="button" onPress={() => { void refresh(); }} style={styles.retryButton}>
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          )}
        </View>
      </AppScreen>
    );
  }

  return (
    <AppScreen>
      {source === 'cache' && (
        <View style={[styles.cacheBanner, error && styles.offlineBanner]}>
          <Text style={styles.cacheText}>
            {error
              ? `Offline · saved details from ${cachedAt ? formatDateTime(cachedAt) : 'an earlier visit'}`
              : 'Saved details · checking with the server'}
          </Text>
          {refreshing && <ActivityIndicator color={colors.primary} size="small" />}
        </View>
      )}
      {error && source !== 'cache' && (
        <View style={styles.errorBanner}><Text style={styles.errorText}>Could not refresh session details.</Text></View>
      )}
      <View style={styles.heading}>
        <Text style={styles.eyebrow}>SESSION OVERVIEW</Text>
        <Text style={styles.title}>{session.title}</Text>
        <Text style={styles.course}>{session.courseName}</Text>
        <View style={styles.statusBadge}><Text style={styles.statusText}>{statusLabel(session.status)}</Text></View>
      </View>
      <View style={styles.detailCard}>
        <Text style={styles.label}>Start</Text>
        <Text style={styles.value}>{formatDateTime(session.startTime)}</Text>
        <View style={styles.divider} />
        <Text style={styles.label}>End</Text>
        <Text style={styles.value}>{formatDateTime(session.endTime)}</Text>
      </View>
      <View style={styles.detailCard}>
        <Text style={styles.cardTitle}>Session information</Text>
        {session.trainerName && <DetailField label="Trainer" value={session.trainerName} />}
        {session.jobRole && <DetailField label="Job role" value={session.jobRole} />}
        <DetailField label="Classroom ID" value={session.classroomId} selectable />
        <DetailField label="Session ID" value={session.id} selectable />
      </View>
      <SessionImagesPanel
        sessionId={session.id}
        images={sessionImages.images}
        loading={sessionImages.loading}
        refreshing={sessionImages.refreshing}
        error={sessionImages.error}
        refresh={sessionImages.refresh}
        refreshAfterUpload={sessionImages.refreshAfterUpload}
      />
      <SessionAnalysisPanel sessionId={session.id} imagesCount={sessionImages.images.length} />
      {refreshing && <Text style={styles.refreshingText}>Refreshing session details…</Text>}
    </AppScreen>
  );
}

function DetailField({ label, value, selectable = false }: { label: string; value: string; selectable?: boolean }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Text selectable={selectable} style={styles.value}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  feedback: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 20 },
  feedbackTitle: { color: colors.ink, fontSize: 17, fontWeight: '700', textAlign: 'center' },
  feedbackCopy: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  retryButton: { marginTop: 7, paddingHorizontal: 18, paddingVertical: 11, borderRadius: 12, backgroundColor: colors.primary },
  retryText: { color: colors.surface, fontSize: 13, fontWeight: '700' },
  cacheBanner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: 11, borderRadius: 11, backgroundColor: colors.primarySoft },
  offlineBanner: { backgroundColor: '#FFF4DF' },
  cacheText: { flex: 1, color: colors.ink, fontSize: 12, lineHeight: 17 },
  errorBanner: { padding: 11, borderRadius: 11, backgroundColor: '#FCEDEA' },
  errorText: { color: colors.danger, fontSize: 13 },
  heading: { gap: 9, paddingTop: 3 },
  eyebrow: { color: colors.primary, fontSize: 11, fontWeight: '800', letterSpacing: 1.1 },
  title: { color: colors.ink, fontSize: 25, fontWeight: '800', lineHeight: 32 },
  course: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  statusBadge: { alignSelf: 'flex-start', paddingHorizontal: 11, paddingVertical: 6, borderRadius: 20, backgroundColor: colors.primarySoft },
  statusText: { color: colors.primary, fontSize: 11, fontWeight: '700' },
  detailCard: { gap: 8, padding: 16, borderWidth: 1, borderColor: colors.border, borderRadius: 15, backgroundColor: colors.surface },
  cardTitle: { color: colors.ink, fontSize: 14, fontWeight: '700', marginBottom: 3 },
  field: { gap: 4, marginTop: 4 },
  label: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  value: { color: colors.ink, fontSize: 14, lineHeight: 20 },
  divider: { height: 1, marginVertical: 3, backgroundColor: colors.border },
  refreshingText: { color: colors.muted, fontSize: 12, textAlign: 'center' },
});
