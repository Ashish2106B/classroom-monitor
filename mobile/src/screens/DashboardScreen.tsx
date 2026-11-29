import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppScreen } from '../components/AppScreen';
import { StatusBadge } from '../components/StatusBadge';
import { colors } from '../theme';
import type { AppTabParamList, AuthenticatedStackParamList } from '../types/navigation';
import type { TrainingSession } from '../types/domain';
import { useAuth } from '../state/AuthProvider';
import { useSessions } from '../state/useSessions';
import { useClassrooms } from '../state/useClassrooms';
import { getDashboardMetrics } from '../services/dashboardMetrics';

type Props = CompositeScreenProps<
  BottomTabScreenProps<AppTabParamList, 'Dashboard'>,
  NativeStackScreenProps<AuthenticatedStackParamList, 'Main'>
>;

function dateLabel(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date);
}

function greeting(): string {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

export function DashboardScreen({ navigation }: Props) {
  const { state } = useAuth();
  const user = state.status === 'authenticated' ? state.user : null;
  const hasSessionAccess = user?.role !== 'MONITOR';
  const { sessions, source, cachedAt, loading, error, refresh } = useSessions(hasSessionAccess);
  const { classrooms, loading: classroomsLoading, error: classroomsError, refresh: refreshClassrooms } = useClassrooms(hasSessionAccess);
  const metrics = getDashboardMetrics(sessions);
  const hasSessionData = sessions.length > 0;
  const sessionMetricsUnavailable = (loading || error) && !hasSessionData;

  function openSession(session: TrainingSession) {
    navigation.navigate('SessionDetail', { sessionId: session.id });
  }

  return (
    <AppScreen topInset>
      <View style={styles.topRow}>
        <View style={styles.brandMark}><Text style={styles.brandLetters}>CM</Text></View>
        <View style={styles.workspacePill}><View style={styles.workspaceDot} /><Text style={styles.workspaceText}>WORKSPACE</Text></View>
      </View>

      <View style={styles.welcome}>
        <Text style={styles.greeting}>{greeting()}{user?.fullName ? `, ${user.fullName.split(' ')[0]}` : ''}</Text>
        <Text style={styles.welcomeCopy}>Your training activity, at a glance.</Text>
      </View>

      <View style={styles.heroCard}>
        <View style={styles.heroTop}><Text style={styles.heroEyebrow}>CLASSROOM MONITOR</Text><Text style={styles.heroSymbol}>◈</Text></View>
        <Text style={styles.heroTitle}>Learning happens{`\n`}one session at a time.</Text>
        <Text style={styles.heroCopy}>A focused workspace for your institution’s training activity.</Text>
        {hasSessionAccess && <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Sessions')} style={({ pressed }) => [styles.heroAction, pressed && styles.pressed]}><Text style={styles.heroActionText}>Explore sessions</Text><Text style={styles.heroArrow}>→</Text></Pressable>}
        <View style={styles.heroOrb} />
      </View>

      {hasSessionAccess ? (
        <>
          {error && !hasSessionData ? (
            <View style={styles.noticeCard}><Text style={styles.noticeTitle}>Session overview unavailable</Text><Text style={styles.noticeCopy}>We could not load session data. Check your connection and retry.</Text><Pressable accessibilityRole="button" onPress={() => { void refresh(); }}><Text style={styles.link}>Try again</Text></Pressable></View>
          ) : null}
          {error && hasSessionData ? (
            <View style={styles.cacheNotice}><Text style={styles.cacheNoticeText}>Offline · showing saved session data{cachedAt ? ` from ${dateLabel(cachedAt)}` : ''}</Text></View>
          ) : source === 'cache' ? (
            <View style={styles.cacheNotice}><Text style={styles.cacheNoticeText}>Saved session data · checking for updates</Text></View>
          ) : null}
          <View style={styles.sectionTop}><Text style={styles.sectionTitle}>Monitoring overview</Text>{loading && <ActivityIndicator size="small" color={colors.primary} />}</View>
          <View style={styles.statsRow}>
            <StatCard label="Total sessions" count={sessionMetricsUnavailable ? '—' : String(metrics.totalSessions)} tone="blue" />
            <StatCard label="Active now" count={sessionMetricsUnavailable ? '—' : String(metrics.activeSessions)} tone="teal" />
            <StatCard label="Upcoming" count={sessionMetricsUnavailable ? '—' : String(metrics.upcomingSessions)} tone="green" />
          </View>
          <View style={styles.statsRow}>
            <StatCard label="Completed" count={sessionMetricsUnavailable ? '—' : String(metrics.completedSessions)} tone="green" />
            <StatCard label="Classrooms" count={classroomsLoading ? '—' : classroomsError ? '—' : String(classrooms.length)} tone="teal" />
          </View>
          {classroomsError && <View style={styles.inlineError}><Text style={styles.inlineErrorText}>Classroom total unavailable.</Text><Pressable accessibilityRole="button" onPress={refreshClassrooms}><Text style={styles.link}>Retry</Text></Pressable></View>}

          <View style={styles.sectionTop}><View><Text style={styles.sectionTitle}>Weekly session activity</Text><Text style={styles.sectionHint}>Sessions starting this week</Text></View><Text style={styles.periodPill}>MON – SUN</Text></View>
          <View style={styles.chartCard}>
            {loading && !hasSessionData ? (
              <WidgetMessage loading title="Loading weekly activity" />
            ) : error && !hasSessionData ? (
              <WidgetMessage title="Activity unavailable" copy="Retry session loading to see this week’s activity." />
            ) : !hasSessionData ? (
              <WidgetMessage title="No sessions to chart yet" copy="Weekly activity will appear when sessions are added." />
            ) : (
              <View accessibilityLabel="Sessions starting each day this week" style={styles.chartBars}>
                {metrics.weeklyActivity.map((day) => {
                  const peak = Math.max(1, ...metrics.weeklyActivity.map((item) => item.count));
                  const barHeight = day.count === 0 ? 4 : Math.max(9, Math.round((day.count / peak) * 65));
                  return (
                    <View key={day.dateKey} style={styles.chartDay}>
                      <Text style={[styles.chartCount, day.count === 0 && styles.chartZero]}>{day.count}</Text>
                      <View style={styles.chartTrack}><View style={[styles.chartBar, { height: barHeight }, day.isToday ? styles.chartBarToday : null]} /></View>
                      <Text style={[styles.chartDayLabel, day.isToday && styles.chartDayToday]}>{day.label}</Text>
                      <Text style={[styles.chartDate, day.isToday && styles.chartDayToday]}>{day.shortDate}</Text>
                    </View>
                  );
                })}
              </View>
            )}
          </View>

          <View style={styles.sectionTop}><View><Text style={styles.sectionTitle}>Course distribution</Text><Text style={styles.sectionHint}>Sessions by course</Text></View></View>
          <View style={styles.distributionCard}>
            {loading && !hasSessionData ? (
              <WidgetMessage loading title="Loading course distribution" />
            ) : error && !hasSessionData ? (
              <WidgetMessage title="Course data unavailable" copy="Retry session loading to see this breakdown." />
            ) : metrics.courseDistribution.length === 0 ? (
              <WidgetMessage title="No course data yet" copy="Course distribution will appear when sessions are added." />
            ) : metrics.courseDistribution.map((course, index) => {
              const peak = Math.max(...metrics.courseDistribution.map((item) => item.count));
              const percent = Math.max(4, Math.round((course.count / peak) * 100));
              const tone = [styles.courseBarIndigo, styles.courseBarTeal, styles.courseBarNavy][index % 3];
              return (
                <View key={course.courseName} style={styles.courseRow}>
                  <View style={styles.courseLabelRow}><Text numberOfLines={1} style={styles.courseLabel}>{course.courseName}</Text><Text style={styles.courseCount}>{course.count}</Text></View>
                  <View style={styles.courseTrack}><View style={[styles.courseBar, tone, { width: `${percent}%` }]} /></View>
                </View>
              );
            })}
          </View>

          <View style={styles.sectionTop}><View><Text style={styles.sectionTitle}>{metrics.recentHeading}</Text><Text style={styles.sectionHint}>From current session records</Text></View>{sessions.length > 0 && <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Sessions')}><Text style={styles.link}>View all</Text></Pressable>}</View>
          {loading && !hasSessionData ? (
            <View style={styles.emptyCard}><ActivityIndicator color={colors.primary} /><Text style={styles.emptyCopy}>Loading your sessions…</Text></View>
          ) : error && !hasSessionData ? (
            <View style={styles.emptyCard}><Text style={styles.emptyTitle}>Sessions unavailable</Text><Text style={styles.emptyCopy}>Retry the overview above to load recent sessions.</Text></View>
          ) : metrics.recentSessions.length ? metrics.recentSessions.map((session) => (
            <Pressable key={session.id} accessibilityRole="button" accessibilityLabel={`Open ${session.title}`} onPress={() => openSession(session)} style={({ pressed }) => [styles.recentCard, pressed && styles.pressed]}>
              <View style={styles.recentIcon}><Text style={styles.recentGlyph}>▤</Text></View>
              <View style={styles.recentCopy}><Text numberOfLines={1} style={styles.recentTitle}>{session.title}</Text><Text numberOfLines={1} style={styles.recentMeta}>{session.courseName} · {dateLabel(session.startTime)}</Text></View>
              <StatusBadge status={session.status} />
            </Pressable>
          )) : (
            <View style={styles.emptyCard}><View style={styles.emptyIcon}><Text style={styles.emptyGlyph}>＋</Text></View><Text style={styles.emptyTitle}>No sessions yet</Text><Text style={styles.emptyCopy}>Sessions available to your account will appear here.</Text></View>
          )}
        </>
      ) : (
        <View style={styles.noticeCard}><Text style={styles.noticeTitle}>Your dashboard</Text><Text style={styles.noticeCopy}>Session management is available to institution staff. Your assigned monitoring tools appear in your account tabs.</Text></View>
      )}

      <View style={styles.footer}><Text style={styles.footerText}>CLASSROOM MONITOR</Text><Text style={styles.footerDot}>·</Text><Text style={styles.footerText}>{user?.role?.replaceAll('_', ' ') ?? 'ACCOUNT'}</Text></View>
    </AppScreen>
  );
}

function WidgetMessage({ loading = false, title, copy }: { loading?: boolean; title: string; copy?: string }) {
  return <View style={styles.widgetMessage}>{loading && <ActivityIndicator color={colors.primary} size="small" />}<Text style={styles.widgetMessageTitle}>{title}</Text>{copy && <Text style={styles.widgetMessageCopy}>{copy}</Text>}</View>;
}

function StatCard({ label, count, tone }: { label: string; count: string; tone: 'teal' | 'blue' | 'green' }) {
  return <View style={styles.statCard}><View style={[styles.statIcon, tone === 'teal' ? styles.teal : tone === 'blue' ? styles.blue : styles.green]}><View style={[styles.statDot, tone === 'teal' ? styles.tealDot : tone === 'blue' ? styles.blueDot : styles.greenDot]} /></View><Text style={styles.statCount}>{count}</Text><Text style={styles.statLabel}>{label}</Text></View>;
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brandMark: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.primary },
  brandLetters: { color: colors.surface, fontSize: 12, fontWeight: '900', letterSpacing: 0.6 },
  workspacePill: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, paddingVertical: 7, borderWidth: 1, borderColor: colors.border, borderRadius: 20, backgroundColor: colors.surface },
  workspaceDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent },
  workspaceText: { color: colors.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1 },
  welcome: { gap: 4, marginTop: 2 },
  greeting: { color: colors.ink, fontSize: 25, fontWeight: '800', letterSpacing: -0.55 },
  welcomeCopy: { color: colors.muted, fontSize: 13 },
  heroCard: { position: 'relative', overflow: 'hidden', gap: 11, padding: 20, borderRadius: 23, backgroundColor: colors.ink },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroEyebrow: { color: '#A7B5F5', fontSize: 9, fontWeight: '800', letterSpacing: 1.3 },
  heroSymbol: { color: '#8BE1D1', fontSize: 20 },
  heroTitle: { color: colors.surface, fontSize: 22, lineHeight: 27, fontWeight: '800', letterSpacing: -0.35 },
  heroCopy: { maxWidth: 275, color: '#D1D8EA', fontSize: 12, lineHeight: 18 },
  heroAction: { zIndex: 1, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 3, paddingHorizontal: 13, paddingVertical: 10, borderRadius: 12, backgroundColor: colors.primary },
  heroActionText: { color: colors.surface, fontSize: 12, fontWeight: '700' },
  heroArrow: { color: colors.surface, fontSize: 15, fontWeight: '700' },
  heroOrb: { position: 'absolute', width: 155, height: 155, borderRadius: 80, right: -88, bottom: -98, borderWidth: 24, borderColor: '#FFFFFF0C' },
  sectionTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  sectionTitle: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  statsRow: { flexDirection: 'row', gap: 9 },
  statCard: { flex: 1, minHeight: 96, gap: 5, padding: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 17, backgroundColor: colors.surface, elevation: 1 },
  statIcon: { width: 25, height: 25, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  teal: { backgroundColor: colors.accentSoft }, blue: { backgroundColor: colors.primarySoft }, green: { backgroundColor: colors.successSoft },
  statDot: { width: 8, height: 8, borderRadius: 4 }, tealDot: { backgroundColor: colors.accent }, blueDot: { backgroundColor: colors.primary }, greenDot: { backgroundColor: colors.success },
  statCount: { marginTop: 1, color: colors.ink, fontSize: 23, fontWeight: '800' },
  statLabel: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  sectionHint: { marginTop: 3, color: colors.muted, fontSize: 10 },
  periodPill: { paddingHorizontal: 9, paddingVertical: 6, borderRadius: 10, backgroundColor: colors.primarySoft, color: colors.primary, fontSize: 8, fontWeight: '800', letterSpacing: 0.7, overflow: 'hidden' },
  chartCard: { minHeight: 142, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 15, borderWidth: 1, borderColor: colors.border, borderRadius: 18, backgroundColor: colors.surface, elevation: 1 },
  chartBars: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 3 },
  chartDay: { flex: 1, alignItems: 'center', gap: 4 },
  chartCount: { color: colors.ink, fontSize: 10, fontWeight: '800' },
  chartZero: { color: colors.muted, fontWeight: '500' },
  chartTrack: { width: 18, height: 68, alignItems: 'center', justifyContent: 'flex-end', borderRadius: 9, backgroundColor: colors.background, overflow: 'hidden' },
  chartBar: { width: '100%', borderRadius: 9, backgroundColor: colors.accent },
  chartBarToday: { backgroundColor: colors.primary },
  chartDayLabel: { color: colors.muted, fontSize: 9, fontWeight: '700' },
  chartDate: { color: colors.muted, fontSize: 8 },
  chartDayToday: { color: colors.primary, fontWeight: '900' },
  distributionCard: { gap: 14, padding: 15, borderWidth: 1, borderColor: colors.border, borderRadius: 18, backgroundColor: colors.surface, elevation: 1 },
  courseRow: { gap: 7 },
  courseLabelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  courseLabel: { flex: 1, color: colors.ink, fontSize: 11, fontWeight: '700' },
  courseCount: { minWidth: 20, color: colors.muted, fontSize: 10, fontWeight: '800', textAlign: 'right' },
  courseTrack: { height: 7, borderRadius: 5, backgroundColor: colors.background, overflow: 'hidden' },
  courseBar: { height: '100%', borderRadius: 5 },
  courseBarIndigo: { backgroundColor: colors.primary },
  courseBarTeal: { backgroundColor: colors.accent },
  courseBarNavy: { backgroundColor: colors.ink },
  widgetMessage: { minHeight: 108, alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 14, paddingVertical: 16 },
  widgetMessageTitle: { color: colors.ink, fontSize: 12, fontWeight: '800', textAlign: 'center' },
  widgetMessageCopy: { color: colors.muted, fontSize: 10, lineHeight: 15, textAlign: 'center' },
  cacheNotice: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, backgroundColor: colors.warningSoft },
  cacheNoticeText: { color: colors.ink, fontSize: 11, lineHeight: 16 },
  inlineError: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: colors.dangerSoft },
  inlineErrorText: { color: colors.danger, fontSize: 11 },
  recentCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 16, backgroundColor: colors.surface },
  recentIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.primarySoft },
  recentGlyph: { color: colors.primary, fontSize: 16, fontWeight: '700' },
  recentCopy: { flex: 1, gap: 3 },
  recentTitle: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  recentMeta: { color: colors.muted, fontSize: 10 },
  emptyCard: { alignItems: 'center', gap: 7, padding: 22, borderWidth: 1, borderColor: colors.border, borderRadius: 18, backgroundColor: colors.surface },
  emptyIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.primarySoft },
  emptyGlyph: { color: colors.primary, fontSize: 21 },
  emptyTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  emptyCopy: { color: colors.muted, fontSize: 11, lineHeight: 16, textAlign: 'center' },
  noticeCard: { gap: 6, padding: 16, borderWidth: 1, borderColor: colors.border, borderRadius: 17, backgroundColor: colors.surface },
  noticeTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  noticeCopy: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  link: { color: colors.primary, fontSize: 12, fontWeight: '800' },
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: 2 },
  footerText: { color: colors.muted, fontSize: 8, fontWeight: '800', letterSpacing: 0.8 },
  footerDot: { color: colors.accent, fontSize: 12 },
  pressed: { opacity: 0.76 },
});
