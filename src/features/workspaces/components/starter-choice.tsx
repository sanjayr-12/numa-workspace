import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PrimaryButton } from '@/components/primary-button';
import { Screen } from '@/components/screen';
import { ThemedScrollView } from '@/components/themed-scroll-view';
import { ThemedText } from '@/components/themed-text';
import { WorkspaceIcon } from '@/components/workspace-icon';
import { Grid, Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ThemePicker } from './theme-picker';
import { SetupHeader } from './setup-header';

type StarterChoiceProps = {
  ready: boolean;
  folders: string[];
  onStarter: () => void;
  onManual: () => void;
  onImport?: () => void;
  onBack?: () => void;
};

export function StarterChoice({
  ready,
  folders,
  onStarter,
  onManual,
  onImport,
  onBack,
}: StarterChoiceProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [manual, setManual] = useState(false);
  const available = ready && folders.length > 0;
  const starter = available && !manual;
  const description = !ready
    ? 'Checking your apps…'
    : !available
      ? 'No matches found. Start from scratch instead.'
      : 'Review suggested folders before saving.';
  return (
    <Screen>
      <SetupHeader step={1} onBack={onBack} />
      <ThemedScrollView contentContainerStyle={styles.content}>
        <ThemedText type="subtitle" accessibilityRole="header">
          Choose a layout
        </ThemedText>
        {([true, false] as const).map((suggested) => {
          const selected = suggested ? starter : manual || (ready && !available);
          const disabled = suggested && !available;
          const label = suggested ? 'Starter workspaces' : 'Start from scratch';
          return (
            <Pressable
              key={label}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityHint={suggested ? description : 'Begin with an empty Home.'}
              accessibilityState={{ checked: selected, disabled }}
              disabled={disabled}
              onPress={() => setManual(!suggested)}
              style={({ pressed }) => [
                styles.card,
                {
                  borderColor: selected ? theme.accent : theme.border,
                  backgroundColor: theme.backgroundElement,
                },
                pressed && styles.pressed,
              ]}>
              <View style={styles.row}>
                <WorkspaceIcon
                  icon={suggested ? 'bolt' : 'folder'}
                  size={Grid.folderIconSize}
                  accent={selected}
                />
                <ThemedText style={styles.label}>{label}</ThemedText>
                <View
                  style={[
                    styles.radio,
                    { borderColor: selected ? theme.accent : theme.textTertiary },
                  ]}>
                  {selected ? (
                    <View style={[styles.dot, { backgroundColor: theme.accent }]} />
                  ) : null}
                </View>
              </View>
              <ThemedText type="small" themeColor="textSecondary">
                {suggested ? description : 'Add your own apps and folders.'}
              </ThemedText>
              {suggested && available ? (
                <View style={styles.chips}>
                  {folders.map((name) => (
                    <ThemedText
                      key={name}
                      type="small"
                      style={[styles.chip, { backgroundColor: theme.backgroundSelected }]}>
                      {name}
                    </ThemedText>
                  ))}
                </View>
              ) : null}
            </Pressable>
          );
        })}
        {onImport ? (
          <Pressable
            onPress={onImport}
            accessibilityRole="button"
            accessibilityLabel="Import layout"
            accessibilityHint="Use a layout file shared with you."
            style={({ pressed }) => [
              styles.card,
              {
                borderColor: theme.border,
                backgroundColor: theme.backgroundElement,
              },
              pressed && styles.pressed,
            ]}>
            <View style={styles.row}>
              <WorkspaceIcon icon="globe" size={Grid.folderIconSize} />
              <ThemedText style={styles.label}>Import layout</ThemedText>
            </View>
            <ThemedText type="small" themeColor="textSecondary">
              Use a layout file shared with you.
            </ThemedText>
          </Pressable>
        ) : null}
        <View style={styles.theme}>
          <ThemedText type="section">Theme</ThemedText>
          <ThemePicker />
        </View>
      </ThemedScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.three }]}>
        <PrimaryButton
          label={
            !ready && !manual
              ? 'Checking apps…'
              : starter
                ? 'Review workspaces'
                : 'Create empty Home'
          }
          disabled={!ready && !manual}
          onPress={starter ? onStarter : onManual}
        />
      </View>
    </Screen>
  );
}
const styles = StyleSheet.create({
  content: { paddingHorizontal: Spacing.four, paddingVertical: Spacing.three, gap: Spacing.three },
  theme: { marginTop: Spacing.two, gap: Spacing.two },
  card: {
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radii.panel,
    borderWidth: Spacing.half,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  label: { flex: 1 },
  radio: {
    width: Grid.pickerIconSize,
    height: Grid.pickerIconSize,
    borderRadius: Radii.pill,
    borderWidth: Spacing.half,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: Spacing.two, height: Spacing.two, borderRadius: Radii.pill },
  chips: { flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap' },
  chip: { paddingHorizontal: Spacing.two, paddingVertical: Spacing.one, borderRadius: Radii.small },
  footer: { paddingHorizontal: Spacing.four, paddingTop: Spacing.three },
  pressed: { opacity: 0.65 },
});
