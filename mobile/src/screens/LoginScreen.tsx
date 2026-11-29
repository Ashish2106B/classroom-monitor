import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { AppScreen } from '../components/AppScreen';
import { colors } from '../theme';
import { ApiError } from '../services/apiClient';
import { useAuth } from '../state/AuthProvider';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AuthStackParamList } from '../types/navigation';

type Props = NativeStackScreenProps<AuthStackParamList, 'Login'>;

export function LoginScreen({ navigation }: Props) {
  const { state, signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(state.status === 'unauthenticated' ? state.message : null);
  const submissionInProgress = useRef(false);

  async function handleSignIn() {
    if (submissionInProgress.current) return;
    const normalizedEmail = email.trim();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }

    submissionInProgress.current = true;
    setSubmitting(true);
    setError(null);
    try {
      await signIn(normalizedEmail, password);
    } catch (cause) {
      setError(cause instanceof ApiError || (cause instanceof Error && cause.name === 'AuthStorageError')
        ? cause.message
        : 'Sign-in could not be completed. Please try again.');
    } finally {
      submissionInProgress.current = false;
      setSubmitting(false);
    }
  }

  return (
    <AppScreen topInset>
      <View style={styles.brandRow}>
        <View style={styles.brandMark}><Text style={styles.brandLetters}>CM</Text></View>
        <View><Text style={styles.brandName}>CLASSROOM</Text><Text style={styles.brandSub}>MONITOR</Text></View>
      </View>
      <View style={styles.hero}>
        <View style={styles.heroOrb} />
        <Text style={styles.eyebrow}>SKILL TRAINING PROGRAMME</Text>
        <Text style={styles.title}>A clearer view of every classroom.</Text>
        <Text style={styles.subtitle}>Bring session activity and classroom observations into one calm, focused workspace.</Text>
        <View style={styles.heroFooter}><View style={styles.heroDot} /><Text style={styles.heroFooterText}>Secure institution access</Text></View>
      </View>
      <View style={styles.formCard}>
        <View style={styles.formHeading}><Text style={styles.formTitle}>Welcome back</Text><Text style={styles.formHint}>Sign in to continue</Text></View>
        <View style={styles.form}>
        <Text style={styles.fieldLabel}>Email address</Text>
        <TextInput
          accessibilityLabel="Email address"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          placeholder="you@institution.org"
          placeholderTextColor={colors.muted}
          value={email}
          onChangeText={setEmail}
          editable={!submitting}
          style={styles.input}
        />
        <Text style={styles.fieldLabel}>Password</Text>
        <View style={styles.passwordField}>
          <TextInput
            accessibilityLabel="Password"
            autoCapitalize="none"
            autoComplete="password"
            placeholder="Enter your password"
            placeholderTextColor={colors.muted}
            secureTextEntry={!passwordVisible}
            value={password}
            onChangeText={setPassword}
            editable={!submitting}
            style={styles.passwordInput}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={passwordVisible ? 'Hide password' : 'Show password'}
            accessibilityState={{ selected: passwordVisible, disabled: submitting }}
            disabled={submitting}
            onPress={() => setPasswordVisible((visible) => !visible)}
            hitSlop={8}
          >
            <Text style={styles.toggleText}>{passwordVisible ? 'Hide' : 'Show'}</Text>
          </Pressable>
        </View>
        {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sign in"
          accessibilityState={{ disabled: submitting }}
          disabled={submitting}
          onPress={() => { void handleSignIn(); }}
          style={({ pressed }) => [styles.submitButton, pressed && !submitting && styles.pressed, submitting && styles.disabled]}
        >
          {submitting
            ? <ActivityIndicator color={colors.surface} />
            : <Text style={styles.submitLabel}>Sign in</Text>}
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Registration')} style={styles.registrationLink}>
          <Text style={styles.registrationCopy}>New to Classroom Monitor?</Text><Text style={styles.registrationAction}>Request access</Text>
        </Pressable>
        <Text style={styles.note}>Your account is secured by your institution.</Text>
        </View>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  brandMark: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.primary,
  },
  brandLetters: { color: colors.surface, fontSize: 14, fontWeight: '800', letterSpacing: 0.8 },
  brandName: { color: colors.ink, fontSize: 11, fontWeight: '800', letterSpacing: 1.4 },
  brandSub: { color: colors.muted, fontSize: 9, fontWeight: '700', letterSpacing: 2.4, marginTop: 2 },
  hero: { position: 'relative', overflow: 'hidden', gap: 10, padding: 21, borderRadius: 23, backgroundColor: colors.ink },
  heroOrb: { position: 'absolute', width: 165, height: 165, borderRadius: 83, top: -92, right: -35, borderWidth: 28, borderColor: '#FFFFFF12' },
  eyebrow: { color: '#9FE6D8', fontSize: 9, fontWeight: '800', letterSpacing: 1.15 },
  title: { maxWidth: 290, color: colors.surface, fontSize: 26, lineHeight: 31, fontWeight: '800', letterSpacing: -0.45 },
  subtitle: { color: '#D6DDF0', fontSize: 13, lineHeight: 19 },
  heroFooter: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 4 },
  heroDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#67D6BD' },
  heroFooterText: { color: '#D6DDF0', fontSize: 11, fontWeight: '600' },
  formCard: { gap: 15, padding: 18, borderWidth: 1, borderColor: colors.border, borderRadius: 22, backgroundColor: colors.surface, elevation: 2, shadowColor: colors.ink, shadowOpacity: 0.05, shadowRadius: 15, shadowOffset: { width: 0, height: 6 } },
  formHeading: { gap: 3 },
  formTitle: { color: colors.ink, fontSize: 19, fontWeight: '800' },
  formHint: { color: colors.muted, fontSize: 12 },
  form: { gap: 10 },
  fieldLabel: { color: colors.ink, fontSize: 12, fontWeight: '700', marginTop: 3 },
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 13,
    backgroundColor: colors.surface,
    color: colors.ink,
    fontSize: 14,
  },
  passwordField: {
    minHeight: 49,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 15,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 13,
    backgroundColor: colors.surface,
  },
  passwordInput: { flex: 1, minHeight: 48, paddingHorizontal: 14, color: colors.ink, fontSize: 14 },
  toggleText: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  error: { color: colors.danger, fontSize: 12, lineHeight: 18 },
  submitButton: {
    minHeight: 49,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    paddingHorizontal: 20,
    borderRadius: 14,
    backgroundColor: colors.primary,
  },
  pressed: { opacity: 0.84 },
  disabled: { opacity: 0.62 },
  submitLabel: { color: colors.surface, fontSize: 15, fontWeight: '700' },
  note: { color: colors.muted, fontSize: 10, textAlign: 'center' },
  registrationLink: { flexDirection: 'row', justifyContent: 'center', gap: 5, paddingVertical: 4 },
  registrationCopy: { color: colors.muted, fontSize: 12 },
  registrationAction: { color: colors.primary, fontSize: 12, fontWeight: '800' },
});
