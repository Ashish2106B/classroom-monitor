import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppScreen } from '../components/AppScreen';
import { PrimaryButton } from '../components/PrimaryButton';
import { colors } from '../theme';
import type { RootStackParamList } from '../types/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'Login'>;

export function LoginScreen({ navigation }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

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
          style={styles.input}
        />
        <Text style={styles.fieldLabel}>Password</Text>
        <TextInput
          accessibilityLabel="Password"
          autoCapitalize="none"
          autoComplete="password"
          placeholder="Enter your password"
          placeholderTextColor={colors.muted}
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          style={styles.input}
        />
        <PrimaryButton
          accessibilityLabel="Continue to dashboard"
          onPress={() => navigation.replace('Main')}
        >
          Continue
        </PrimaryButton>
        <Text style={styles.note}>Sign-in will be connected in a later step.</Text>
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
  note: { color: colors.muted, fontSize: 12, textAlign: 'center' },
});
