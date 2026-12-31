import { StyleSheet, View } from 'react-native';

import { SettingsRow } from '@/components/settings-row';
import { SettingsSection } from '@/components/settings-section';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

type HomeEmptySetupProps = {
  onAddApps: () => void;
  onNewWorkspace: () => void;
};

export function HomeEmptySetup({ onAddApps, onNewWorkspace }: HomeEmptySetupProps) {
  return (
    <View style={styles.container}>
      <ThemedText type="small" themeColor="textSecondary">
        Add apps directly to Home, or create a workspace for a group of apps. You can add more later
        in Options on the All apps screen.
      </ThemedText>

      <SettingsSection>
        <SettingsRow
          label="Add apps"
          description="Choose apps to show directly on Home."
          onPress={onAddApps}
          divider
        />
        <SettingsRow
          label="New workspace"
          description="A folder of apps shown on Home."
          onPress={onNewWorkspace}
        />
      </SettingsSection>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.three,
  },
});
