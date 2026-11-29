import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { AppScreen } from '../components/AppScreen';
import { colors } from '../theme';
import { ApiError } from '../services/apiClient';
import { useAuth } from '../state/AuthProvider';

export function LoginScreen() {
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
      <View style={styles.brandMark}><Text style={styles.brandLetters}>CM</Text></View>
      <View style={styles.heading}>
        <Text style={styles.eyebrow}>SKILL TRAINING PROGRAMME</Text>
        <Text style={styles.title}>Classroom Monitor</Text>
        <Text style={styles.subtitle}>A clearer view of learning environments.</Text>
      </View>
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
        <Text style={styles.note}>Use your Classroom Monitor account to continue.</Text>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  brandMark: {
    width: 58,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: colors.primary,
  },
  brandLetters: { color: colors.surface, fontSize: 18, fontWeight: '800', letterSpacing: 1 },
  heading: { gap: 8, marginTop: 20 },
  eyebrow: { color: colors.primary, fontSize: 11, fontWeight: '800', letterSpacing: 1.3 },
  title: { color: colors.ink, fontSize: 31, fontWeight: '800', letterSpacing: -0.8 },
  subtitle: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  form: { gap: 12, marginTop: 12 },
  fieldLabel: { color: colors.ink, fontSize: 13, fontWeight: '700', marginTop: 4 },
  input: {
    minHeight: 52,
    paddingHorizontal: 15,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 13,
    backgroundColor: colors.surface,
    color: colors.ink,
    fontSize: 15,
  },
  passwordField: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 15,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 13,
    backgroundColor: colors.surface,
  },
  passwordInput: { flex: 1, minHeight: 50, paddingHorizontal: 15, color: colors.ink, fontSize: 15 },
  toggleText: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  error: { color: '#B43D32', fontSize: 13, lineHeight: 18 },
  submitButton: {
    minHeight: 52,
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
  note: { color: colors.muted, fontSize: 12, textAlign: 'center' },
});
