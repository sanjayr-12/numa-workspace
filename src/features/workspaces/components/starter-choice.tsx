import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen, ScreenHeader } from '@/components/screen';
import { SettingsRow } from '@/components/settings-row';
import { SettingsSection } from '@/components/settings-section';
import { ThemedScrollView } from '@/components/themed-scroll-view';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

type StarterChoiceProps = {
  ready: boolean;
  hasMatches: boolean;
  onStarter: () => void;
  onManual: () => void;
};

export function StarterChoice({ ready, hasMatches, onStarter, onManual }: StarterChoiceProps) {
  const insets = useSafeAreaInsets();
  const starterAvailable = ready && hasMatches;
  const starterDescription = !ready
    ? 'Looking for apps already on your phone…'
    : !hasMatches
      ? 'No apps matched the starter groups. Set up manually instead.'
      : 'We’ll group apps already on your phone. You can change everything before saving.';

  return (
    <Screen>
      <ScreenHeader title="Set up Home" />
      <ThemedScrollView
        scrollbarInsetBottom={insets.bottom}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}>
        <ThemedText type="small" themeColor="textSecondary">
          Your Home screen can show apps directly and workspaces, which are folders of apps. Choose
          how you want to start. Nothing is saved until you review the setup.
        </ThemedText>

        <SettingsSection title="START">
          <SettingsRow
            label="Use starter setup"
            description={starterDescription}
            onPress={starterAvailable ? onStarter : undefined}
            accessibilityLabel={
              starterAvailable ? 'Use starter setup' : `Use starter setup, ${starterDescription}`
            }
            accessibilityState={starterAvailable ? undefined : { disabled: true }}
            divider
          />
          <SettingsRow
            label="Set up manually"
            description="Start with an empty Home screen and add apps or a workspace yourself."
            onPress={onManual}
            accessibilityLabel="Set up manually"
          />
        </SettingsSection>

        <ThemedText type="small" themeColor="textTertiary">
          Starter setup creates Social, Work, and Entertainment workspaces when matching apps are
          found. Other apps stay in All apps.
        </ThemedText>
      </ThemedScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.four,
    gap: Spacing.four,
  },
});
