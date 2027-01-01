import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Grid, Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { isDemoMode } from '@/features/preview/environment';
import { openHomeSettings, requestDefaultLauncher } from '../launcher';

type HomePromptProps = { refresh: () => void; stale: boolean; onDismiss: () => void };

export function HomePrompt({ refresh, stale, onDismiss }: HomePromptProps) {
  const theme = useTheme();
  const actionLabel = isDemoMode
    ? 'Simulate default'
    : stale
      ? 'Open Home settings'
      : 'Set as default home screen';
  const actionHint = isDemoMode
    ? 'Preview only. Your phone’s Home app won’t change.'
    : stale
      ? 'Choose Numa Space again in Android settings.'
      : 'Press Home to return here from any app.';

  return (
    <View style={[styles.prompt, { backgroundColor: theme.backgroundElement }]}>
      <View style={styles.leading}>
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.glyph}>
          <View style={[styles.roof, { borderColor: theme.accent }]} />
          <View style={[styles.walls, { borderColor: theme.accent }]} />
        </View>
        <ThemedText type="smallBold" numberOfLines={1} style={styles.label}>
          Set as default Home
        </ThemedText>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={actionLabel}
        accessibilityHint={actionHint}
        onPress={() => {
          void (stale ? openHomeSettings() : requestDefaultLauncher()).then(refresh);
        }}
        style={({ pressed }) => [styles.setButton, pressed && styles.pressed]}>
        <ThemedText type="smallBold" themeColor="accent">
          Set
        </ThemedText>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Not now"
        onPress={onDismiss}
        style={({ pressed }) => [styles.dismissButton, pressed && styles.pressed]}>
        <ThemedText type="default" themeColor="textSecondary">
          ×
        </ThemedText>
      </Pressable>
    </View>
  );
}
const styles = StyleSheet.create({
  prompt: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    marginHorizontal: Spacing.four,
    marginBottom: Spacing.three,
    paddingLeft: Spacing.three,
    paddingRight: Spacing.one,
    borderRadius: Radii.panel,
  },
  leading: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  label: { flexShrink: 1 },
  glyph: {
    width: Grid.pickerIconSize,
    height: Grid.pickerIconSize,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roof: {
    position: 'absolute',
    top: 3,
    width: 11,
    height: 11,
    borderLeftWidth: 1.5,
    borderTopWidth: 1.5,
    transform: [{ rotate: '45deg' }],
  },
  walls: {
    position: 'absolute',
    bottom: 2,
    width: 11,
    height: 11,
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    borderBottomWidth: 1.5,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  setButton: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dismissButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.55 },
});
