import { StyleSheet, Text, View } from 'react-native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { AppScreen } from '../components/AppScreen';
import { PrimaryButton } from '../components/PrimaryButton';
import { colors } from '../theme';
import type { AppTabParamList } from '../types/navigation';
import { useAuth } from '../state/AuthProvider';

type Props = BottomTabScreenProps<AppTabParamList, 'Dashboard'>;

export function DashboardScreen({ navigation }: Props) {
  const { state } = useAuth();
  const role = state.status === 'authenticated' ? state.user.role : null;
  return (
    <AppScreen>
      <View style={styles.welcome}>
        <Text style={styles.eyebrow}>MONITORING OVERVIEW</Text>
        <Text style={styles.title}>Good morning</Text>
        <Text style={styles.subtitle}>Keep track of training sessions and classroom activity.</Text>
      </View>
      <View style={styles.statusCard}>
        <View style={styles.statusDot} />
        <View style={styles.statusCopy}>
          <Text style={styles.cardTitle}>Your workspace is ready</Text>
          <Text style={styles.cardBody}>Session summaries will appear here when connected.</Text>
        </View>
      </View>
      <View style={styles.sectionHeading}>
        <Text style={styles.sectionTitle}>Stay up to date</Text>
        <Text style={styles.sectionCopy}>Review upcoming sessions and recent observations.</Text>
      </View>
      {role !== 'MONITOR' && (
        <PrimaryButton onPress={() => navigation.navigate('Sessions')}>
          Browse sessions
        </PrimaryButton>
      )}
      <View style={styles.placeholderCard}>
        <Text style={styles.placeholderNumber}>—</Text>
        <Text style={styles.cardTitle}>Active sessions</Text>
        <Text style={styles.cardBody}>Connect your account to load live data.</Text>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  welcome: { gap: 9, paddingTop: 4 },
  eyebrow: { color: colors.primary, fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  title: { color: colors.ink, fontSize: 30, fontWeight: '800', letterSpacing: -0.7 },
  subtitle: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 17,
    borderRadius: 16,
    backgroundColor: colors.primarySoft,
  },
  statusDot: { width: 10, height: 10, marginTop: 5, borderRadius: 5, backgroundColor: colors.primary },
  statusCopy: { flex: 1, gap: 4 },
  cardTitle: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  cardBody: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  sectionHeading: { gap: 5, marginTop: 6 },
  sectionTitle: { color: colors.ink, fontSize: 19, fontWeight: '700' },
  sectionCopy: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  placeholderCard: {
    gap: 6,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  placeholderNumber: { color: colors.primary, fontSize: 25, fontWeight: '800' },
});
