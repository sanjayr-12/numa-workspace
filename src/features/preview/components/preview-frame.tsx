import type { PropsWithChildren } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Colors, PreviewSize, Radii, Spacing } from '@/constants/theme';

export function usePageWidth() {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' ? Math.min(width, PreviewSize.width) : width;
}

export function PreviewFrame({ children }: PropsWithChildren) {
  if (Platform.OS !== 'web') return children;
  return (
    <View style={styles.stage}>
      <View style={styles.case}>
        <View style={styles.screen}>{children}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.backgroundSelected,
  },
  case: {
    width: '100%',
    maxWidth: PreviewSize.width,
    flex: 1,
    maxHeight: PreviewSize.height,
    marginVertical: Spacing.three,
    borderRadius: Radii.panel,
    backgroundColor: Colors.dark.background,
    boxShadow: [
      {
        offsetX: 0,
        offsetY: 0,
        blurRadius: 0,
        spreadDistance: Spacing.one,
        color: Colors.dark.border,
      },
      { offsetX: 0, offsetY: Spacing.three, blurRadius: Spacing.five, color: Colors.light.scrim },
    ],
  },
  screen: { flex: 1, overflow: 'hidden', borderRadius: Radii.panel },
});
