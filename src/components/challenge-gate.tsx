import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputInstance } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radii, Spacing } from '@/constants/theme';
import {
  Challenge,
  generateChallenge,
  isCorrectAnswer,
  promptFor,
} from '@/features/challenge/challenge';
import { useTheme } from '@/hooks/use-theme';

type ChallengeGateProps = {
  onSolved: () => void;
};

/**
 * Sits at the end of the workspace list, so it is only found by deliberately scrolling past every
 * app. Answering correctly unlocks the full app list.
 */
export function ChallengeGate({ onSolved }: ChallengeGateProps) {
  const theme = useTheme();

  const [challenge, setChallenge] = useState<Challenge>(generateChallenge);
  const [input, setInput] = useState('');
  const [wrongAttempt, setWrongAttempt] = useState(false);
  const inputRef = useRef<TextInputInstance>(null);

  const submit = useCallback(() => {
    if (isCorrectAnswer(challenge, input)) {
      onSolved();
      return;
    }

    // A wrong answer raises a fresh question instead of punishing the user: the goal is a pause,
    // not a lockout.
    setChallenge(generateChallenge());
    setInput('');
    setWrongAttempt(true);
    inputRef.current?.focus();
  }, [challenge, input, onSolved]);

  const canSubmit = input.length > 0;

  return (
    <View style={styles.container}>
      <View style={[styles.divider, { backgroundColor: theme.border }]} />

      <ThemedText type="small" themeColor="textTertiary" style={styles.heading}>
        ALL APPS
      </ThemedText>

      <ThemedText type="small" themeColor="textTertiary" style={styles.caption}>
        Answer to open every app on this device.
      </ThemedText>

      <Pressable
        onPress={() => {
          setChallenge(generateChallenge());
          setInput('');
          setWrongAttempt(false);
        }}
        accessibilityRole="button"
        accessibilityLabel="Show a different question"
        style={styles.question}>
        <ThemedText type="subtitle">{promptFor(challenge)}</ThemedText>
      </Pressable>

      <View style={styles.answerRow}>
        <TextInput
          ref={inputRef}
          value={input}
          onChangeText={(value) => {
            setInput(value.replace(/[^0-9]/g, ''));
            setWrongAttempt(false);
          }}
          onSubmitEditing={submit}
          keyboardType="number-pad"
          returnKeyType="done"
          maxLength={4}
          placeholder="Answer"
          placeholderTextColor={theme.textTertiary}
          style={[styles.input, { backgroundColor: theme.backgroundElement, color: theme.text }]}
          accessibilityLabel="Answer the question"
        />

        <Pressable
          onPress={submit}
          disabled={!canSubmit}
          accessibilityRole="button"
          accessibilityLabel="Open all apps"
          accessibilityState={{ disabled: !canSubmit }}
          style={({ pressed }) => [
            styles.submit,
            { backgroundColor: canSubmit ? theme.accent : theme.backgroundElement },
            pressed && canSubmit && styles.pressed,
          ]}>
          <ThemedText
            type="smallBold"
            themeColor={canSubmit ? 'text' : 'textTertiary'}
            style={canSubmit ? styles.submitLabel : undefined}>
            Open
          </ThemedText>
        </Pressable>
      </View>

      <ThemedText type="small" themeColor="textTertiary" style={styles.hint}>
        {wrongAttempt ? 'Not quite. Here is another.' : ' '}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingTop: Spacing.five,
    paddingBottom: Spacing.four,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginBottom: Spacing.four,
  },
  heading: {
    letterSpacing: 1,
  },
  caption: {
    marginTop: Spacing.one,
  },
  question: {
    paddingVertical: Spacing.four,
  },
  answerRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  input: {
    flex: 1,
    borderRadius: Radii.medium,
    paddingHorizontal: Spacing.three,
    height: 52,
    fontSize: 18,
  },
  submit: {
    height: 52,
    paddingHorizontal: Spacing.four,
    borderRadius: Radii.medium,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitLabel: {
    color: '#FFFFFF',
  },
  hint: {
    marginTop: Spacing.two,
    minHeight: 18,
  },
  pressed: {
    opacity: 0.55,
  },
});
