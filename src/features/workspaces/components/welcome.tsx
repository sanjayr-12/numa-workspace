import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, Animated, AppState, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/primary-button';
import { Screen, ScreenHeader } from '@/components/screen';
import { ThemedScrollView } from '@/components/themed-scroll-view';
import { ThemedText } from '@/components/themed-text';
import { Control, Spacing } from '@/constants/theme';
import { HomePreview } from './home-preview';

type WelcomeProps = {
  configured: boolean;
  returning: boolean;
  onContinue: () => void;
};

export function Welcome({ configured, returning, onContinue }: WelcomeProps) {
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const [ready, setReady] = useState(configured || returning || reducedMotion);
  const [opacity] = useState(() => new Animated.Value(ready ? 1 : 0));

  useFocusEffect(
    useCallback(() => {
      if (ready) return;
      const fade = Animated.timing(opacity, {
        toValue: 1,
        duration: 650,
        useNativeDriver: Platform.OS !== 'web',
      });
      let focused = true;

      if (AppState.currentState !== 'active') {
        setReady(true);
        return;
      }
      const subscription = AppState.addEventListener('change', (state) => {
        if (state !== 'active') setReady(true);
      });
      fade.start(() => {
        if (focused) setReady(true);
      });
      return () => {
        focused = false;
        subscription.remove();
        fade.stop();
      };
    }, [opacity, ready])
  );

  return (
    <Screen>
      <ScreenHeader
        title="Welcome"
        titleElement={
          <ThemedText type="title" accessibilityRole="header">
            Welcome
          </ThemedText>
        }
      />
      <ThemedScrollView contentContainerStyle={styles.content}>
        <Animated.View style={{ opacity: ready ? 1 : opacity }}>
          <ThemedText themeColor="textSecondary">
            Keep your favorite apps on Home. Group the rest into folders called workspaces.
          </ThemedText>
          <HomePreview />
        </Animated.View>
      </ThemedScrollView>
      <View style={[styles.footer, { marginBottom: insets.bottom + Spacing.three }]}>
        {ready ? (
          <PrimaryButton label={configured ? 'Back to Home' : 'Continue'} onPress={onContinue} />
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Spacing.four, paddingBottom: Spacing.four },
  footer: {
    marginHorizontal: Spacing.four,
    marginTop: Spacing.three,
    minHeight: Control.minHeight,
  },
});
