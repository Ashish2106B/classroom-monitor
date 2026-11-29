import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { colors } from '../theme';
import type { AppTabParamList, AuthenticatedStackParamList } from '../types/navigation';

type Props = CompositeScreenProps<
  BottomTabScreenProps<AppTabParamList, 'Sessions'>,
  NativeStackScreenProps<AuthenticatedStackParamList, 'Main'>
>;

const sessions = [
  { id: 'session-001', title: 'Electrical Installation Basics', detail: 'Today · 9:00 AM', state: 'Scheduled' },
  { id: 'session-002', title: 'Workplace Safety', detail: 'Today · 1:30 PM', state: 'Scheduled' },
  { id: 'session-003', title: 'Welding Fundamentals', detail: 'Yesterday · 10:00 AM', state: 'Completed' },
];

export function SessionsScreen({ navigation }: Props) {
  return (
    <FlatList
      contentContainerStyle={styles.content}
      data={sessions}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={
        <View style={styles.intro}>
          <Text style={styles.eyebrow}>TRAINING ACTIVITY</Text>
          <Text style={styles.title}>Sessions</Text>
          <Text style={styles.subtitle}>A preview of the sessions workspace.</Text>
        </View>
      }
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open ${item.title}`}
          onPress={() => navigation.navigate('SessionDetail', { sessionId: item.id, title: item.title })}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          <View style={styles.rowTop}>
            <Text style={styles.rowTitle}>{item.title}</Text>
            <Text style={styles.chevron}>›</Text>
          </View>
          <Text style={styles.rowDetail}>{item.detail}</Text>
          <View style={styles.badge}><Text style={styles.badgeText}>{item.state}</Text></View>
        </Pressable>
      )}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
    />
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, padding: 24, paddingBottom: 32 },
  intro: { gap: 8, marginBottom: 18 },
  eyebrow: { color: colors.primary, fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  title: { color: colors.ink, fontSize: 29, fontWeight: '800', letterSpacing: -0.6 },
  subtitle: { color: colors.muted, fontSize: 14 },
  row: {
    gap: 8,
    padding: 17,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.8 },
  rowTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  rowTitle: { flex: 1, color: colors.ink, fontSize: 15, fontWeight: '700', lineHeight: 21 },
  chevron: { color: colors.primary, fontSize: 25, lineHeight: 25 },
  rowDetail: { color: colors.muted, fontSize: 13 },
  badge: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20, backgroundColor: colors.primarySoft },
  badgeText: { color: colors.primary, fontSize: 11, fontWeight: '700' },
  separator: { height: 12 },
});
