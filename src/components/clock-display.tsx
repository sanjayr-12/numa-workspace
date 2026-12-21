import { memo, useEffect, useState, type ComponentType } from 'react';
import {
  AppState,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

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
  dateLabel: string;
  onPressClock: () => void;
  onPressDate: () => void;
  dateAccessibilityLabel?: string;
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
  dateLabel,
  onPressClock,
  onPressDate,
  dateAccessibilityLabel,
}: ClockDisplayProps) {
  const theme = useTheme();

  return (
    <View style={styles.container}>
      <Pressable
        onPress={onPressClock}
        accessibilityRole="button"
        accessibilityLabel="Open clock and alarms"
        style={({ pressed }) => [styles.button, styles.clockButton, pressed && styles.pressed]}>
        {NativeView ? (
          <NativeView color={theme.text} fontSize={Grid.clockFontSize} style={styles.native} />
        ) : (
          <FallbackClock />
        )}
      </Pressable>
      <Pressable
        onPress={onPressDate}
        accessibilityRole="button"
        accessibilityLabel={dateAccessibilityLabel ?? `Open calendar, ${dateLabel}`}
        style={({ pressed }) => [styles.button, styles.dateButton, pressed && styles.pressed]}>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
          {dateLabel}
        </ThemedText>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    alignSelf: 'stretch',
    minWidth: 0,
  },
  button: {
    alignSelf: 'stretch',
    justifyContent: 'center',
  },
  clockButton: {
    minHeight: Grid.clockHeight,
  },
  dateButton: {
    minHeight: 44,
  },
  native: {
    width: '100%',
    height: Grid.clockHeight,
  },
  fallback: {
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.6,
  },
  pressed: {
    opacity: 0.55,
  },
});
