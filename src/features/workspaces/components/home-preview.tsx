import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { WorkspaceIcon } from '@/components/workspace-icon';
import { Grid, Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const examples = [
  ['briefcase', 'Work', 'Mail, Calendar'],
  ['heart', 'Personal', 'Photos, Music'],
] as const;

export function HomePreview() {
  const theme = useTheme();
  return (
    <View
      accessible
      accessibilityLabel="Example Home with Work and Personal folders, and Messages and Maps pinned"
      style={styles.preview}>
      <ThemedText type="section">Example Home</ThemedText>
      <View style={styles.folders}>
        {examples.map(([icon, name, apps]) => (
          <View key={icon} style={[styles.tile, { backgroundColor: theme.backgroundElement }]}>
            <WorkspaceIcon icon={icon} size={Grid.listIconSize} accent />
            <View>
              <ThemedText>{name}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {apps}
              </ThemedText>
            </View>
          </View>
        ))}
      </View>
      <ThemedText>Messages</ThemedText>
      <ThemedText>Maps</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  preview: { marginTop: Spacing.five, gap: Spacing.four },
  folders: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  tile: {
    flexGrow: 1,
    flexBasis: Grid.folderTileMinWidth,
    padding: Spacing.three,
    gap: Spacing.four,
    borderRadius: Radii.panel,
  },
});
