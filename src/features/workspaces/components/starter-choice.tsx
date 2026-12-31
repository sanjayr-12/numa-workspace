import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen, ScreenHeader } from '@/components/screen';
import { SettingsRow } from '@/components/settings-row';
import { SettingsSection } from '@/components/settings-section';
import { ThemedScrollView } from '@/components/themed-scroll-view';
import { ThemedText } from '@/components/themed-text';
import { WorkspaceIcon } from '@/components/workspace-icon';
import { Grid, Spacing } from '@/constants/theme';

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
    ? 'Checking your apps…'
    : !hasMatches
      ? 'No matches found. Start from scratch instead.'
      : 'Group apps into ready-made workspaces.';

  return (
    <Screen>
      <ScreenHeader title="Set up Home" />
      <ThemedScrollView
        scrollbarInsetBottom={insets.bottom}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.four }]}>
        <ThemedText type="small" themeColor="textSecondary">
          Pick a starting point. You can change everything next.
        </ThemedText>

        <SettingsSection>
          <SettingsRow
            leading={<WorkspaceIcon icon="bolt" size={Grid.pickerIconSize} />}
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
            leading={<WorkspaceIcon icon="folder" size={Grid.pickerIconSize} muted />}
            label="Start from scratch"
            description="Begin with an empty Home."
            onPress={onManual}
            accessibilityLabel="Start from scratch"
          />
        </SettingsSection>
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
