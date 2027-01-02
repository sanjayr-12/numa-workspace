import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { WorkspaceIcon } from '@/components/workspace-icon';
import { Grid, Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type HomeEmptySetupProps = {
  onAddApps: () => void;
  onNewWorkspace: () => void;
  onImportLayout: () => void;
};

export function HomeEmptySetup({ onAddApps, onNewWorkspace, onImportLayout }: HomeEmptySetupProps) {
  const theme = useTheme();
  const actions = [
    ['star', 'Add apps', 'Pin favorites', onAddApps],
    ['folder', 'New workspace', 'Group apps', onNewWorkspace],
    ['globe', 'Import layout', 'Use a shared file', onImportLayout],
  ] as const;
  return (
    <View style={styles.row}>
      {actions.map(([icon, label, hint, onPress]) => (
        <Pressable
          key={icon}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={hint}
          onPress={onPress}
          style={({ pressed }) => [
            styles.tile,
            { backgroundColor: theme.backgroundElement },
            pressed && styles.pressed,
          ]}>
          <WorkspaceIcon icon={icon} size={Grid.folderIconSize} />
          <View>
            <ThemedText type="smallBold">{label}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {hint}
            </ThemedText>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  tile: {
    flexGrow: 1,
    flexBasis: Grid.folderTileMinWidth,
    padding: Spacing.three,
    gap: Spacing.three,
    borderRadius: Radii.panel,
  },
  pressed: { opacity: 0.6 },
});
