import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Colors, Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useWorkspaceActions, useWorkspaceSettings } from '../workspace-provider';

const choices = [
  ['dark', 'Black'],
  ['light', 'White'],
  ['midnight', 'Midnight'],
] as const;

export function ThemePicker() {
  const { theme } = useWorkspaceSettings();
  const { setTheme } = useWorkspaceActions();
  const colors = useTheme();
  return (
    <View style={styles.options} accessibilityRole="radiogroup">
      {choices.map(([key, label]) => {
        const checked = theme === key;
        return (
          <Pressable
            key={key}
            accessibilityRole="radio"
            accessibilityLabel={label + ' theme'}
            accessibilityState={{ checked }}
            onPress={() => setTheme(key)}
            style={({ pressed }) => [
              styles.button,
              {
                backgroundColor: Colors[key].background,
                borderColor: checked ? colors.accent : colors.border,
              },
              pressed && styles.pressed,
            ]}>
            <ThemedText type="smallBold" style={{ color: Colors[key].text }}>
              {label}
            </ThemedText>
            <View
              style={[
                styles.indicator,
                { backgroundColor: checked ? Colors[key].accent : Colors[key].background },
              ]}
            />
          </Pressable>
        );
      })}
    </View>
  );
}
const styles = StyleSheet.create({
  options: { flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap' },
  button: {
    flexGrow: 1,
    flexBasis: Spacing.six + Spacing.three,
    minHeight: 48,
    padding: Spacing.two,
    borderRadius: Radii.medium,
    borderWidth: Spacing.half,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
  },
  indicator: { height: Spacing.one, width: Spacing.four, borderRadius: Radii.pill },
  pressed: { opacity: 0.65 },
});
