import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radii, Spacing } from '@/constants/theme';
import { useWorkspaces } from '@/features/workspaces/workspace-provider';
import { useTheme } from '@/hooks/use-theme';

const SUGGESTIONS = ['Work', 'Learning', 'Personal', 'Deep Focus'];

export default function NewWorkspaceScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const theme = useTheme();
  const { createWorkspace } = useWorkspaces();

  const [name, setName] = useState('');

  const trimmed = name.trim();
  const canCreate = trimmed.length > 0;

  const submit = () => {
    if (!canCreate) {
      return;
    }
    createWorkspace(trimmed);
    router.back();
  };

  return (
    <ThemedView style={[styles.container, { paddingTop: insets.top + Spacing.three }]}>
      <View style={styles.header}>
        <ThemedText type="subtitle">New workspace</ThemedText>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          hitSlop={Spacing.two}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
          <ThemedText type="small" themeColor="textSecondary">
            Cancel
          </ThemedText>
        </Pressable>
      </View>

      <View style={styles.content}>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Name"
          placeholderTextColor={theme.textTertiary}
          autoFocus
          maxLength={40}
          returnKeyType="done"
          onSubmitEditing={submit}
          style={[styles.input, { backgroundColor: theme.backgroundElement, color: theme.text }]}
          accessibilityLabel="Workspace name"
        />

        <View style={styles.suggestions}>
          {SUGGESTIONS.map((suggestion) => (
            <Pressable
              key={suggestion}
              onPress={() => setName(suggestion)}
              accessibilityRole="button"
              accessibilityLabel={`Use the name ${suggestion}`}
              style={({ pressed }) => [
                styles.chip,
                { borderColor: theme.border },
                pressed && styles.pressed,
              ]}>
              <ThemedText type="small" themeColor="textSecondary">
                {suggestion}
              </ThemedText>
            </Pressable>
          ))}
        </View>
      </View>

      <Pressable
        onPress={submit}
        disabled={!canCreate}
        accessibilityRole="button"
        accessibilityLabel="Create workspace"
        accessibilityState={{ disabled: !canCreate }}
        style={({ pressed }) => [
          styles.submit,
          {
            backgroundColor: canCreate ? theme.accent : theme.backgroundElement,
            paddingBottom: insets.bottom + Spacing.three,
          },
          pressed && canCreate && styles.pressed,
        ]}>
        <ThemedText
          type="smallBold"
          themeColor={canCreate ? 'text' : 'textTertiary'}
          style={canCreate ? styles.submitLabel : undefined}>
          Create
        </ThemedText>
      </Pressable>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.four,
  },
  action: {
    minHeight: 44,
    justifyContent: 'center',
  },
  content: {
    flex: 1,
    paddingHorizontal: Spacing.four,
    gap: Spacing.four,
  },
  input: {
    borderRadius: Radii.medium,
    paddingHorizontal: Spacing.three,
    minHeight: 52,
  },
  suggestions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  chip: {
    borderRadius: Radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three,
    minHeight: 44,
    justifyContent: 'center',
  },
  submit: {
    minHeight: 56,
    paddingTop: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitLabel: {
    color: '#FFFFFF',
  },
  pressed: {
    opacity: 0.55,
  },
});
