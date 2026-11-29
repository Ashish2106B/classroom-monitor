import { StyleSheet, Text, View } from 'react-native';
import { AppScreen } from '../components/AppScreen';
import { colors } from '../theme';

export function ProfileScreen() {
  return (
    <AppScreen>
      <View style={styles.intro}>
        <Text style={styles.eyebrow}>ACCOUNT</Text>
        <Text style={styles.title}>Profile</Text>
        <Text style={styles.subtitle}>Your account and institution settings will appear here.</Text>
      </View>
      <View style={styles.avatar}><Text style={styles.avatarLetters}>CM</Text></View>
      <View style={styles.card}>
        <Text style={styles.name}>Classroom Monitor user</Text>
        <Text style={styles.detail}>Account details are not connected yet.</Text>
      </View>
      <Text style={styles.note}>Profile information will load after authentication is implemented.</Text>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: 8 },
  eyebrow: { color: colors.primary, fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  title: { color: colors.ink, fontSize: 29, fontWeight: '800' },
  subtitle: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  avatar: { width: 72, height: 72, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: colors.primarySoft },
  avatarLetters: { color: colors.primary, fontSize: 20, fontWeight: '800' },
  card: { gap: 5, padding: 17, borderWidth: 1, borderColor: colors.border, borderRadius: 15, backgroundColor: colors.surface },
  name: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  detail: { color: colors.muted, fontSize: 13 },
  note: { color: colors.muted, fontSize: 12, lineHeight: 18 },
});
