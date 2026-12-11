import { memo, useEffect, useState, type ComponentType } from 'react';
import { AppState, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Grid } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type NativeClockViewProps = {
  color: string;
  fontSize?: number;
  style?: StyleProp<ViewStyle>;
};

type ClockDisplayProps = {
  nativeView: ComponentType<NativeClockViewProps> | null;
};

const timeFormatter = new Intl.DateTimeFormat(undefined, {
  hour: 'numeric',
  minute: '2-digit',
});

function formatFallbackTime(): string {
  return timeFormatter.format(new Date());
}

/**
 * Preview-only fallback for Expo Go and Web where Android's native TextClock view is absent.
 * Refreshes on foreground focus only so no interval or timer wakes the JS thread.
 */
function FallbackClock() {
  const [label, setLabel] = useState(formatFallbackTime);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        setLabel(formatFallbackTime());
      }
    });
    return () => subscription.remove();
  }, []);

  return (
    <ThemedText type="subtitle" numberOfLines={1} style={styles.fallback}>
      {label}
    </ThemedText>
  );
}

export const ClockDisplay = memo(function ClockDisplay({
  nativeView: NativeView,
}: ClockDisplayProps) {
  const theme = useTheme();

  if (NativeView) {
    return <NativeView color={theme.text} fontSize={Grid.clockFontSize} style={styles.native} />;
  }

  return <FallbackClock />;
});

const styles = StyleSheet.create({
  native: {
    width: '100%',
    height: Grid.clockHeight,
  },
  fallback: {
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.6,
  },
});
