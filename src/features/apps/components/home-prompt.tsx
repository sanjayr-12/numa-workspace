import { Pressable, StyleSheet, View } from 'react-native';
import { PrimaryButton } from '@/components/primary-button';
import { ThemedText } from '@/components/themed-text';
import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { isDemoMode } from '@/features/preview/environment';
import { openHomeSettings, requestDefaultLauncher } from '../launcher';

type HomePromptProps = { refresh: () => void; stale: boolean; onDismiss: () => void };

export function HomePrompt({ refresh, stale, onDismiss }: HomePromptProps) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <ThemedText type="smallBold">Make Numa Space your Home</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {isDemoMode
          ? 'Preview only. Your phone’s Home app won’t change.'
          : stale
            ? 'Choose Numa Space again in Android settings.'
            : 'Press Home to return here from any app.'}
      </ThemedText>
      <View style={styles.actions}>
        <PrimaryButton
          label={isDemoMode ? 'Simulate default' : stale ? 'Home settings' : 'Set as default'}
          onPress={() => {
            void (stale ? openHomeSettings() : requestDefaultLauncher()).then(refresh);
          }}
          style={styles.primary}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Not now"
          onPress={onDismiss}
          style={({ pressed }) => [styles.later, pressed && styles.pressed]}>
          <ThemedText type="smallBold">Not now</ThemedText>
        </Pressable>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  card: {
    marginHorizontal: Spacing.four,
    marginBottom: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radii.panel,
    gap: Spacing.two,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.two,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  primary: { minHeight: 44, paddingHorizontal: Spacing.three },
  later: { minHeight: 44, paddingHorizontal: Spacing.two, justifyContent: 'center' },
  pressed: { opacity: 0.55 },
});
