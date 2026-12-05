import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen, ScreenHeader } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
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
    <Screen>
      <ScreenHeader title="New workspace" actionLabel="Cancel" onAction={() => router.back()} />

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
            height: 56,
            marginBottom: insets.bottom,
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
    </Screen>
  );
}

const styles = StyleSheet.create({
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
