import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';

export function StatusBadge({ status }: { status: string }) {
  const normalized = status.toUpperCase();
  const tone = normalized === 'IN_PROGRESS' || normalized === 'PROCESSING' || normalized === 'PENDING'
    ? { badge: styles.activeBadge, text: styles.activeText }
    : normalized === 'COMPLETED'
      ? { badge: styles.completeBadge, text: styles.completeText }
      : normalized === 'FAILED' || normalized === 'CANCELLED'
        ? { badge: styles.failedBadge, text: styles.failedText }
        : { badge: styles.scheduledBadge, text: styles.scheduledText };
  const label = status.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
  return <View style={[styles.badge, tone.badge]}><View style={[styles.dot, tone.text]} /><Text style={[styles.label, tone.text]}>{label}</Text></View>;
}

const styles = StyleSheet.create({
  badge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 30, backgroundColor: colors.primarySoft },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary },
  label: { color: colors.primary, fontSize: 10, fontWeight: '800', letterSpacing: 0.25 },
  activeBadge: { backgroundColor: colors.accentSoft },
  activeText: { color: colors.accent, backgroundColor: colors.accentSoft },
  completeBadge: { backgroundColor: colors.successSoft },
  completeText: { color: colors.success, backgroundColor: colors.successSoft },
  failedBadge: { backgroundColor: colors.dangerSoft },
  failedText: { color: colors.danger, backgroundColor: colors.dangerSoft },
  scheduledBadge: { backgroundColor: colors.primarySoft },
  scheduledText: { color: colors.primary, backgroundColor: colors.primarySoft },
});
