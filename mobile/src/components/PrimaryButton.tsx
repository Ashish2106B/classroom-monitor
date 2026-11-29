import type { PropsWithChildren } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { colors } from '../theme';

type PrimaryButtonProps = PropsWithChildren<{
  onPress: () => void;
  accessibilityLabel?: string;
}>;

export function PrimaryButton({ children, onPress, accessibilityLabel }: PrimaryButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Text style={styles.label}>{children}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    borderRadius: 16,
    backgroundColor: colors.primary,
  },
  pressed: { opacity: 0.84, transform: [{ scale: 0.99 }] },
  label: { color: colors.surface, fontSize: 15, fontWeight: '700', letterSpacing: 0.2 },
});
