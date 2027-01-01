import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = { onHome: () => void; onApps: () => void; onOptions: () => void };

export function PreviewControls({ onHome, onApps, onOptions }: Props) {
  const theme = useTheme();
  if (Platform.OS !== 'web') return null;
  return (
    <View style={[styles.row, { backgroundColor: theme.backgroundElement }]}>
      {(
        [
          ['Home', onHome],
          ['All apps', onApps],
          ['Options', onOptions],
        ] as const
      ).map(([label, action]) => (
        <Pressable
          key={label}
          accessibilityRole="button"
          accessibilityLabel={'Preview ' + label}
          onPress={action}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
          <ThemedText type="smallBold">{label}</ThemedText>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', paddingHorizontal: Spacing.two },
  action: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
