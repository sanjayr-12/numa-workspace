import type { PropsWithChildren } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Colors, PreviewShell, PreviewSize, Spacing, type ThemeName } from '@/constants/theme';
import { PreviewStatusBar } from './preview-status-bar';

type Props = PropsWithChildren<{
  theme: ThemeName;
  scale: number;
  shellWidth: number;
  shellHeight: number;
  onSystemHome: () => void;
}>;

export function PreviewDeviceShell({
  theme,
  scale,
  shellWidth,
  shellHeight,
  onSystemHome,
  children,
}: Props) {
  const palette = Colors[theme];
  return (
    <View style={[styles.slot, { width: shellWidth * scale, height: shellHeight * scale }]}>
      <View
        style={[styles.device, { width: shellWidth, height: shellHeight, transform: [{ scale }] }]}>
        <View style={styles.volumeButton} />
        <View style={styles.powerButton} />
        <View style={styles.screen}>
          <PreviewStatusBar theme={theme} />
          <View testID="preview-app-viewport" style={styles.appViewport}>
            {children}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="System Home"
            hitSlop={10}
            onPress={onSystemHome}
            style={[styles.navBar, { backgroundColor: palette.background }]}>
            <View style={[styles.gesturePill, { backgroundColor: palette.textSecondary }]} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { alignItems: 'center', justifyContent: 'center' },
  device: {
    padding: PreviewShell.bezel,
    borderRadius: PreviewShell.outerRadius,
    backgroundColor: Colors.dark.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    boxShadow: [
      { offsetX: 0, offsetY: Spacing.four, blurRadius: Spacing.six, color: Colors.dark.scrim },
    ],
  },
  volumeButton: {
    position: 'absolute',
    right: -PreviewShell.sideButtonWidth,
    top: PreviewShell.volumeButtonTop,
    width: PreviewShell.sideButtonWidth,
    height: PreviewShell.volumeButtonHeight,
    borderTopRightRadius: Spacing.half,
    borderBottomRightRadius: Spacing.half,
    backgroundColor: Colors.dark.backgroundSelected,
  },
  powerButton: {
    position: 'absolute',
    right: -PreviewShell.sideButtonWidth,
    top: PreviewShell.powerButtonTop,
    width: PreviewShell.sideButtonWidth,
    height: PreviewShell.powerButtonHeight,
    borderTopRightRadius: Spacing.half,
    borderBottomRightRadius: Spacing.half,
    backgroundColor: Colors.dark.backgroundSelected,
  },
  screen: {
    flex: 1,
    overflow: 'hidden',
    borderRadius: PreviewShell.screenRadius,
    backgroundColor: Colors.dark.background,
  },
  appViewport: {
    width: PreviewSize.width,
    height: PreviewSize.height,
    overflow: 'hidden',
  },
  navBar: {
    height: PreviewShell.navBarHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gesturePill: {
    width: PreviewShell.gesturePillWidth,
    height: PreviewShell.gesturePillHeight,
    borderRadius: PreviewShell.gesturePillHeight / 2,
    opacity: 0.45,
  },
});
