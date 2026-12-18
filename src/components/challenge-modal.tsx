import { useCallback, useRef, useState } from 'react';
import {
  Keyboard,
  Modal,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Fonts, Radii, Spacing } from '@/constants/theme';
import {
  Challenge,
  generateChallenge,
  isCorrectAnswer,
  promptFor,
} from '@/features/challenge/challenge';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { useTheme } from '@/hooks/use-theme';

type ChallengeModalProps = {
  onSolved: () => void;
  onClose: () => void;
};

export function ChallengeModal({ onSolved, onClose }: ChallengeModalProps) {
  const theme = useTheme();
  const keyboardHeight = useKeyboardHeight();

  const [challenge, setChallenge] = useState<Challenge>(() => generateChallenge());
  const [input, setInput] = useState('');
  const [wrongAttempt, setWrongAttempt] = useState(false);
  const inputRef = useRef<TextInputInstance>(null);

  const close = useCallback(() => {
    Keyboard.dismiss();
    onClose();
  }, [onClose]);

  const submit = useCallback(() => {
    if (isCorrectAnswer(challenge, input)) {
      Keyboard.dismiss();
      onSolved();
      return;
    }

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
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View style={[styles.scrim, { backgroundColor: theme.scrim, paddingBottom: keyboardHeight }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel="Cancel"
        />

        <ThemedView accessibilityViewIsModal style={[styles.card, { borderColor: theme.border }]}>
          <ThemedText type="smallBold">Turn off friction</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Answer to open All Apps without the math question.
          </ThemedText>

          <Pressable
            onPress={switchQuestion}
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
              style={[
                styles.input,
                { backgroundColor: theme.backgroundElement, color: theme.text },
              ]}
              accessibilityLabel="Answer the question"
            />

            <Pressable
              onPress={submit}
              disabled={!canSubmit}
              accessibilityRole="button"
              accessibilityLabel="Turn off friction"
              accessibilityState={{ disabled: !canSubmit }}
              style={({ pressed }) => [
                styles.submit,
                { backgroundColor: canSubmit ? theme.accent : theme.backgroundElement },
                pressed && canSubmit && styles.pressed,
              ]}>
              <ThemedText type="smallBold" themeColor={canSubmit ? 'onAccent' : 'textTertiary'}>
                Turn off
              </ThemedText>
            </Pressable>
          </View>

          <ThemedText type="small" themeColor="textTertiary" style={styles.hint}>
            {wrongAttempt ? 'Not quite. Here is another.' : 'Tap the question to switch it.'}
          </ThemedText>

          <Pressable
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel="Cancel"
            style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}>
            <ThemedText type="small" themeColor="textSecondary">
              Cancel
            </ThemedText>
          </Pressable>
        </ThemedView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
  },
  card: {
    width: '100%',
    gap: Spacing.two,
    padding: Spacing.four,
    borderRadius: Radii.large,
    borderWidth: StyleSheet.hairlineWidth,
  },
  question: {
    paddingVertical: Spacing.three,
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
    minHeight: 20,
  },
  cancel: {
    minHeight: 44,
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.55,
  },
});
