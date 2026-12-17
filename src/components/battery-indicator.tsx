import { Image } from 'expo-image';
import { memo, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { Grid, Spacing } from '@/constants/theme';
import { UI_ICONS } from '@/constants/ui-icons';
import { useTheme } from '@/hooks/use-theme';

type BatteryIndicatorProps = {
  percentage: number;
  charging: boolean;
  active: boolean;
};

const ChargingBolt = memo(function ChargingBolt({ active }: { active: boolean }) {
  const theme = useTheme();
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (!active) {
      cancelAnimation(opacity);
      opacity.value = 1;
      return;
    }

    opacity.value = 0.4;
    opacity.value = withRepeat(
      withTiming(1, { duration: 1000, easing: Easing.inOut(Easing.ease) }),
      -1,
      true
    );

    return () => {
      cancelAnimation(opacity);
      opacity.value = 1;
    };
  }, [active, opacity]);

  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      style={[styles.bolt, animatedStyle]}
      accessible={false}
      importantForAccessibility="no-hide-descendants">
      <Image
        source={UI_ICONS.bolt}
        style={styles.boltImage}
        tintColor={theme.accent}
        contentFit="contain"
        transition={0}
      />
    </Animated.View>
  );
});

export const BatteryIndicator = memo(function BatteryIndicator({
  percentage,
  charging,
  active,
}: BatteryIndicatorProps) {
  const label = charging
    ? `Battery ${percentage} percent, charging`
    : `Battery ${percentage} percent`;

  return (
    <View style={styles.container}>
      {charging ? <ChargingBolt active={active} /> : null}
      <ThemedText
        type="small"
        themeColor="textSecondary"
        accessibilityLabel={label}
        numberOfLines={1}
        style={styles.percent}>
        {percentage}%
      </ThemedText>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  percent: {
    fontVariant: ['tabular-nums'],
  },
  bolt: {
    width: Grid.batteryIconSize,
    height: Grid.batteryIconSize,
  },
  boltImage: {
    width: Grid.batteryIconSize,
    height: Grid.batteryIconSize,
  },
});
