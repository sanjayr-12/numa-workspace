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
        Add apps to Home, or group them in a workspace.
      </ThemedText>

      <SettingsSection>
        <SettingsRow
          label="Add apps"
          description="Pick apps for Home."
          onPress={onAddApps}
          divider
        />
        <SettingsRow
          label="New workspace"
          description="Group apps in a folder."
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
