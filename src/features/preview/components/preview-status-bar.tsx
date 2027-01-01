import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts, PreviewShell, Spacing, type ThemeName } from '@/constants/theme';

function formatClock() {
  const now = new Date();
  const hours = now.getHours() % 12 || 12;
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function PreviewStatusBar({ theme }: { theme: ThemeName }) {
  const palette = Colors[theme];
  const timeLabel = useMemo(() => formatClock(), []);
  const iconColor = palette.text;

  return (
    <View
      accessible={false}
      style={[styles.bar, { backgroundColor: palette.background }]}
      pointerEvents="none">
      <Text style={[styles.clock, { color: iconColor }]}>{timeLabel}</Text>
      <View style={styles.camera} />
      <View style={styles.statusIcons}>
        <View style={styles.signal}>
          {[5, 8, 11].map((height) => (
            <View key={height} style={[styles.signalBar, { height, backgroundColor: iconColor }]} />
          ))}
        </View>
        <View style={[styles.battery, { borderColor: iconColor }]}>
          <View style={[styles.batteryFill, { backgroundColor: iconColor }]} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: PreviewShell.statusBarHeight,
    paddingHorizontal: Spacing.four,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  clock: {
    fontFamily: Fonts.semiBold,
    fontSize: 12,
    opacity: 0.78,
    minWidth: Spacing.five,
  },
  camera: {
    width: PreviewShell.cameraSize,
    height: PreviewShell.cameraSize,
    borderRadius: PreviewShell.cameraSize / 2,
    backgroundColor: Colors.dark.background,
    borderWidth: 2,
    borderColor: Colors.dark.backgroundElement,
  },
  statusIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: Spacing.two,
    opacity: 0.78,
    minWidth: Spacing.five,
  },
  signal: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.half,
  },
  signalBar: {
    width: PreviewShell.signalBarWidth,
    borderRadius: 1,
  },
  battery: {
    width: PreviewShell.batteryWidth,
    height: PreviewShell.batteryHeight,
    borderRadius: 3,
    borderWidth: 1,
    padding: 1,
    justifyContent: 'center',
  },
  batteryFill: {
    flex: 1,
    width: '78%',
    borderRadius: 1,
  },
});
