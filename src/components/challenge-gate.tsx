import { useCallback, useRef, useState } from 'react';
import {
  Keyboard,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedScrollView } from '@/components/themed-scroll-view';
import { ThemedText } from '@/components/themed-text';
import { Fonts, Radii, Spacing } from '@/constants/theme';
import {
  Challenge,
  generateChallenge,
  isCorrectAnswer,
  promptFor,
} from '@/features/challenge/challenge';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { useTheme } from '@/hooks/use-theme';

type ChallengeGateProps = {
  onSolved: () => void;
};

/**
 * Anchored near the top of the gated swipe screen so Android's adjustNothing soft input never
 * obscures the answer field. Answering correctly unlocks all apps inline on the same screen.
 */
export function ChallengeGate({ onSolved }: ChallengeGateProps) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const keyboardHeight = useKeyboardHeight();

  const [challenge, setChallenge] = useState<Challenge>(() => generateChallenge());
  const [input, setInput] = useState('');
  const [wrongAttempt, setWrongAttempt] = useState(false);
  const inputRef = useRef<TextInputInstance>(null);

  const submit = useCallback(() => {
    if (isCorrectAnswer(challenge, input)) {
      Keyboard.dismiss();
      onSolved();
      return;
    }

    // A wrong answer raises a fresh question instead of punishing the user: the goal is a pause,
    // not a lockout. Keep the keyboard up so the next attempt takes a single tap.
    setChallenge((current) => generateChallenge(current));
    setInput('');
    setWrongAttempt(true);
    inputRef.current?.focus();
  }, [challenge, input, onSolved]);

  const switchQuestion = useCallback(() => {
    setChallenge((current) => generateChallenge(current));
    setInput('');
    setWrongAttempt(false);
  }, []);

  const canSubmit = input.trim().length > 0;

  return (
    <ThemedScrollView
      keyboardShouldPersistTaps="always"
      keyboardDismissMode="on-drag"
      scrollbarInsetBottom={insets.bottom + keyboardHeight}
      contentContainerStyle={[
        styles.container,
        { paddingBottom: insets.bottom + Spacing.five + keyboardHeight },
      ]}>
      <ThemedText type="small" themeColor="textTertiary" style={styles.caption}>
        Answer to load every app on this device.
      </ThemedText>

      <Pressable
        onPress={switchQuestion}
        accessibilityRole="button"
        accessibilityLabel="Show a different question"
        style={styles.question}>
        <ThemedText type="title">{promptFor(challenge)}</ThemedText>
      </Pressable>

      <View style={styles.answerRow}>
        <TextInput
          ref={inputRef}
          value={input}
          onChangeText={(value) => {
            setInput(value.replace(/[^0-9]/g, ''));
            if (wrongAttempt) {
              setWrongAttempt(false);
            }
          }}
          onSubmitEditing={submit}
          submitBehavior="submit"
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
          <ThemedText type="smallBold" themeColor={canSubmit ? 'onAccent' : 'textTertiary'}>
            Open
          </ThemedText>
        </Pressable>
      </View>

      <ThemedText type="small" themeColor="textTertiary" style={styles.hint}>
        {wrongAttempt ? 'Not quite. Here is another.' : 'Tap the question to switch it.'}
      </ThemedText>
    </ThemedScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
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
    fontFamily: Fonts.regular,
    fontSize: 18,
  },
  submit: {
    height: 52,
    paddingHorizontal: Spacing.four,
    borderRadius: Radii.medium,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: {
    marginTop: Spacing.three,
    minHeight: 20,
  },
  pressed: {
    opacity: 0.55,
  },
});
