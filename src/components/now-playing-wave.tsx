import { memo, type ComponentType } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Grid, Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type NativeWaveViewProps = {
  color: string;
  intensity?: number;
  style?: StyleProp<ViewStyle>;
};

type NowPlayingWaveProps = {
  nativeView: ComponentType<NativeWaveViewProps> | null;
  color: string;
  intensity: number;
};

export const NowPlayingWave = memo(function NowPlayingWave({
  nativeView: NativeView,
  color,
  intensity,
}: NowPlayingWaveProps) {
  const theme = useTheme();

  if (!NativeView) {
    return null;
  }

  return (
    <View
      style={[styles.strip, { backgroundColor: theme.backgroundElement }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <NativeView color={color} intensity={intensity} style={styles.wave} />
    </View>
  );
});

const styles = StyleSheet.create({
  strip: {
    height: Grid.nowPlayingHeight,
    marginHorizontal: Spacing.four,
    marginBottom: Spacing.three,
    borderRadius: Radii.medium,
    overflow: 'hidden',
  },
  wave: {
    width: '100%',
    height: '100%',
  },
});
