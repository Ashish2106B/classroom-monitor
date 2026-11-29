import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSessionAnalyses } from '../state/useSessionAnalyses';
import { canUploadSessionImages } from '../services/imagePermissions';
import {
  getAnalysisErrorMessage,
  getAnalysisActionVisibility,
  getAnalysisPresentationState,
  getAnalysisStatusMessage,
  hasProcessorUnavailableState,
  isProcessorUnavailableAnalysis,
  processorUnavailableNotice,
} from '../services/analysisPresentation';
import { useAuth } from '../state/AuthProvider';
import type { SessionAnalysis } from '../types/domain';
import { colors } from '../theme';

type Props = { sessionId: string; imagesCount: number };

function statusLabel(status: SessionAnalysis['status']): string {
  return status.charAt(0) + status.slice(1).toLowerCase();
}

export function SessionAnalysisPanel({ sessionId, imagesCount }: Props) {
  const { state: authState } = useAuth();
  const { analyses, loading, refreshing, submitting, error, requestError, refresh, requestAnalysis } = useSessionAnalyses(sessionId);
  const user = authState.status === 'authenticated' ? authState.user : null;
  const canRequest = canUploadSessionImages(user);
  const presentation = getAnalysisPresentationState({ loading, analyses, error });
  const processorUnavailable = hasProcessorUnavailableState({ analyses, error, requestError });
  const actions = getAnalysisActionVisibility({ canRequest, processorUnavailable, error, requestError });

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <View style={styles.headingCopy}>
          <View style={styles.titleRow}><View style={styles.analysisIcon}><Text style={styles.analysisGlyph}>✦</Text></View><Text style={styles.title}>Image analysis</Text></View>
          <Text style={styles.subtitle}>Processing status and measured results for session images.</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Refresh analysis status" onPress={() => { void refresh(); }} disabled={refreshing} style={styles.refreshButton}>
          {refreshing ? <ActivityIndicator size="small" color={colors.primary} /> : <Text style={styles.refreshText}>Refresh</Text>}
        </Pressable>
      </View>

      {canRequest && (
        <View style={styles.requestCard}>
          <Text style={styles.helper}>
            {imagesCount > 0
              ? `${imagesCount} session image${imagesCount === 1 ? '' : 's'} available for analysis.`
              : 'Upload a session image before requesting analysis.'}
          </Text>
          {processorUnavailable ? (
            <View style={styles.configNotice}><View style={styles.noticeMark}><Text style={styles.noticeMarkText}>i</Text></View><Text accessibilityRole="alert" style={styles.infoText}>{processorUnavailableNotice}</Text></View>
          ) : actions.showRequest && imagesCount > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: submitting }}
              disabled={submitting}
              onPress={() => { void requestAnalysis(); }}
              style={({ pressed }) => [styles.primaryButton, (pressed || submitting) && styles.pressed]}
            >
              {submitting ? <ActivityIndicator color={colors.surface} /> : <Text style={styles.primaryButtonText}>Request analysis</Text>}
            </Pressable>
          )}
          {requestError && !processorUnavailable && <Text accessibilityRole="alert" style={styles.errorText}>{getAnalysisErrorMessage(requestError.status, requestError.kind, requestError.message)}</Text>}
        </View>
      )}

      {presentation === 'loading' ? (
        <View style={styles.feedback}><ActivityIndicator color={colors.primary} /><Text style={styles.helper}>Loading analysis status…</Text></View>
      ) : presentation === 'unavailable' ? (
        processorUnavailable
          ? (!canRequest ? <View style={styles.feedback}><Text accessibilityRole="alert" style={styles.infoText}>{processorUnavailableNotice}</Text></View> : null)
          : (
            <View style={styles.feedback}>
              <Text style={styles.errorText}>{getAnalysisErrorMessage(error?.status ?? null, error?.kind ?? 'http', error?.message ?? 'Analysis status is unavailable.')}</Text>
              {actions.showStatusRetry && <SmallButton label="Retry" onPress={() => { void refresh(); }} />}
            </View>
          )
      ) : presentation === 'empty' ? (
        <View style={styles.feedback}><Text style={styles.helper}>No analysis has been requested for this session.</Text></View>
      ) : (
        <>
          {presentation === 'stale' && (
            <View style={styles.staleBanner}>
              <Text style={styles.errorText}>Refresh failed. Showing last retrieved statuses; they may have changed.</Text>
              <SmallButton label="Retry" onPress={() => { void refresh(); }} />
            </View>
          )}
          <View style={styles.list}>
            {analyses.map((analysis) => (
              <View key={analysis.id} style={styles.analysisCard}>
              <View style={styles.analysisHeader}>
                <View style={styles.headingCopy}>
                  <Text numberOfLines={1} style={styles.imageName}>{analysis.image.originalName}</Text>
                  <Text style={styles.helper}>Requested {formatDate(analysis.createdAt)}</Text>
                </View>
                <View style={[styles.statusBadge, analysis.status === 'FAILED' && styles.failedBadge, analysis.status === 'COMPLETED' && styles.completedBadge]}>
                  <Text style={[styles.statusText, analysis.status === 'FAILED' && styles.failedText, analysis.status === 'COMPLETED' && styles.completedText]}>{statusLabel(analysis.status)}</Text>
                </View>
              </View>

              {(analysis.status === 'PENDING' || analysis.status === 'PROCESSING') && (
                <View style={styles.progressRow}><ActivityIndicator size="small" color={colors.primary} /><Text style={styles.helper}>{analysis.status === 'PENDING' ? 'Waiting to process this image…' : 'Processing this image…'}</Text></View>
              )}

              {analysis.status === 'FAILED' && (
                <>
                  {!isProcessorUnavailableAnalysis(analysis) && <Text style={styles.errorText}>{getAnalysisStatusMessage(analysis.errorMessage)}</Text>}
                  {actions.showAnalysisRetry && !isProcessorUnavailableAnalysis(analysis) && <SmallButton label="Retry this image" disabled={submitting} onPress={() => { void requestAnalysis([analysis.imageId]); }} />}
                </>
              )}

              {analysis.status === 'COMPLETED' && (
                <View style={styles.resultBlock}>
                  {analysis.peopleCount !== null && <ResultField label="People detected" value={String(analysis.peopleCount)} />}
                  {analysis.imageQualityScore !== null && <ResultField label="Image quality measurement" value={analysis.imageQualityScore.toFixed(2)} />}
                  {analysis.summary && <Text style={styles.summary}>{analysis.summary}</Text>}
                  {analysis.peopleCount === null && analysis.imageQualityScore === null && !analysis.summary && (
                    <Text style={styles.helper}>Processing completed, but no measurable result was returned.</Text>
                  )}
                  <Text style={styles.helper}>Results describe image measurements only; they do not assess identity, engagement, or learning.</Text>
                </View>
              )}

              {analysis.completedAt && <Text style={styles.helper}>Finished {formatDate(analysis.completedAt)}</Text>}
              </View>
            ))}
          </View>
        </>
      )}
    </View>
  );
}

function ResultField({ label, value }: { label: string; value: string }) {
  return <View style={styles.resultField}><Text style={styles.helper}>{label}</Text><Text style={styles.resultValue}>{value}</Text></View>;
}

function SmallButton({ label, onPress, disabled = false }: { label: string; onPress: () => void; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.smallButton, (pressed || disabled) && styles.pressed]}><Text style={styles.smallButtonText}>{label}</Text></Pressable>;
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

const styles = StyleSheet.create({
  section: { gap: 13, paddingTop: 5 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  headingCopy: { flex: 1, gap: 4 },
  title: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  analysisIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.primarySoft },
  analysisGlyph: { color: colors.primary, fontSize: 15, fontWeight: '800' },
  subtitle: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  refreshButton: { minWidth: 62, minHeight: 36, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  refreshText: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  requestCard: { gap: 10, padding: 15, borderRadius: 18, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  staleBanner: { gap: 8, padding: 12, borderRadius: 14, backgroundColor: colors.warningSoft },
  helper: { color: colors.muted, fontSize: 11, lineHeight: 17 },
  primaryButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 15, borderRadius: 12, backgroundColor: colors.primary },
  primaryButtonText: { color: colors.surface, fontSize: 12, fontWeight: '700' },
  pressed: { opacity: 0.65 },
  feedback: { alignItems: 'flex-start', gap: 9, paddingVertical: 5 },
  errorText: { color: colors.danger, fontSize: 12, lineHeight: 18 },
  infoText: { flex: 1, color: colors.ink, fontSize: 11, lineHeight: 16 },
  configNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, padding: 11, borderWidth: 1, borderColor: '#C9E8E1', borderRadius: 13, backgroundColor: colors.accentSoft },
  noticeMark: { width: 19, height: 19, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: colors.accent },
  noticeMarkText: { color: colors.surface, fontSize: 11, fontWeight: '800' },
  list: { gap: 10 },
  analysisCard: { gap: 10, padding: 14, borderRadius: 17, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, elevation: 1 },
  analysisHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  imageName: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  statusBadge: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 20, backgroundColor: colors.primarySoft },
  statusText: { color: colors.primary, fontSize: 10, fontWeight: '800', textTransform: 'uppercase' },
  failedBadge: { backgroundColor: '#FCEDEA' },
  failedText: { color: colors.danger },
  completedBadge: { backgroundColor: '#E7F3EE' },
  completedText: { color: '#16734D' },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  resultBlock: { gap: 8 },
  resultField: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  resultValue: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  summary: { color: colors.ink, fontSize: 13, lineHeight: 19 },
  smallButton: { alignSelf: 'flex-start', minHeight: 35, justifyContent: 'center', paddingHorizontal: 11, borderRadius: 9, borderWidth: 1, borderColor: colors.border },
  smallButtonText: { color: colors.primary, fontSize: 12, fontWeight: '700' },
});
