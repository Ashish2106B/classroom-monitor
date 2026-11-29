import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppScreen } from '../components/AppScreen';
import { colors } from '../theme';
import type { AuthStackParamList } from '../types/navigation';

type Props = NativeStackScreenProps<AuthStackParamList, 'Registration'>;

export function RegistrationScreen({ navigation }: Props) {
  return (
    <AppScreen>
      <View style={styles.hero}>
        <View style={styles.mark}><Text style={styles.markText}>CM</Text></View>
        <Text style={styles.eyebrow}>JOIN YOUR WORKSPACE</Text>
        <Text style={styles.title}>Get access to Classroom Monitor</Text>
        <Text style={styles.copy}>Accounts are provisioned by your institution so that every user is connected to the right classroom data.</Text>
      </View>
      <View style={styles.card}>
        <View style={styles.step}><Text style={styles.stepNumber}>01</Text><Text style={styles.stepCopy}>Contact your institution administrator.</Text></View>
        <View style={styles.rule} />
        <View style={styles.step}><Text style={styles.stepNumber}>02</Text><Text style={styles.stepCopy}>Ask them to create your account and assign your role.</Text></View>
        <View style={styles.rule} />
        <View style={styles.step}><Text style={styles.stepNumber}>03</Text><Text style={styles.stepCopy}>Sign in here with your institution email.</Text></View>
      </View>
      <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Login')} style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <Text style={styles.buttonLabel}>Back to sign in</Text>
      </Pressable>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  hero: { gap: 12, paddingVertical: 14 },
  mark: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 17, backgroundColor: colors.primary },
  markText: { color: colors.surface, fontSize: 16, fontWeight: '800', letterSpacing: 1 },
  eyebrow: { marginTop: 12, color: colors.accent, fontSize: 10, fontWeight: '800', letterSpacing: 1.3 },
  title: { color: colors.ink, fontSize: 28, fontWeight: '800', lineHeight: 34, letterSpacing: -0.5 },
  copy: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  card: { gap: 14, padding: 18, borderWidth: 1, borderColor: colors.border, borderRadius: 22, backgroundColor: colors.surface, elevation: 2, shadowColor: '#14213D', shadowOpacity: 0.05, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
  step: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  stepNumber: { color: colors.primary, fontSize: 12, fontWeight: '800' },
  stepCopy: { flex: 1, color: colors.ink, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  rule: { height: 1, backgroundColor: colors.border },
  button: { minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: colors.primary },
  buttonLabel: { color: colors.surface, fontSize: 14, fontWeight: '700' },
  pressed: { opacity: 0.8 },
});
