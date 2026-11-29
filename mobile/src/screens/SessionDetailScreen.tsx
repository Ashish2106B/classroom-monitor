import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppScreen } from '../components/AppScreen';
import { colors } from '../theme';
import type { AuthenticatedStackParamList } from '../types/navigation';

type Props = NativeStackScreenProps<AuthenticatedStackParamList, 'SessionDetail'>;

export function SessionDetailScreen({ route }: Props) {
  return (
    <AppScreen>
      <View style={styles.status}><Text style={styles.statusText}>SESSION OVERVIEW</Text></View>
      <Text style={styles.title}>{route.params.title}</Text>
      <Text style={styles.description}>Session details and classroom observations will be available here.</Text>
      <View style={styles.detailCard}>
        <Text style={styles.label}>Session reference</Text>
        <Text selectable style={styles.value}>{route.params.sessionId}</Text>
      </View>
      <View style={styles.detailCard}>
        <Text style={styles.label}>Status</Text>
        <Text style={styles.value}>Waiting for live data</Text>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  status: { alignSelf: 'flex-start', paddingHorizontal: 11, paddingVertical: 7, borderRadius: 20, backgroundColor: colors.primarySoft },
  statusText: { color: colors.primary, fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  title: { color: colors.ink, fontSize: 26, fontWeight: '800', lineHeight: 33 },
  description: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  detailCard: { gap: 7, padding: 16, borderWidth: 1, borderColor: colors.border, borderRadius: 15, backgroundColor: colors.surface },
  label: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  value: { color: colors.ink, fontSize: 14 },
});
