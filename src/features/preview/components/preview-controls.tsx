import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts, PreviewShell, Radii, Spacing } from '@/constants/theme';

export type PreviewControlKey = 'home' | 'apps' | 'search' | 'options' | 'back';

type Props = {
  variant: 'rail' | 'bar';
  active: PreviewControlKey | null;
  onHome: () => void;
  onApps: () => void;
  onSearch: () => void;
  onOptions: () => void;
  onBack: () => void;
};

export function PreviewControls({
  variant,
  active,
  onHome,
  onApps,
  onSearch,
  onOptions,
  onBack,
}: Props) {
  const isRail = variant === 'rail';
  const items: { key: PreviewControlKey; label: string; a11y: string; onPress: () => void }[] = [
    { key: 'home', label: 'Home', a11y: 'Home', onPress: onHome },
    { key: 'apps', label: isRail ? 'All apps' : 'Apps', a11y: 'All apps', onPress: onApps },
    { key: 'search', label: 'Search', a11y: 'Search', onPress: onSearch },
    { key: 'options', label: 'Options', a11y: 'Options', onPress: onOptions },
    { key: 'back', label: 'Back', a11y: 'Back', onPress: onBack },
  ];

  return (
    <View style={[styles.container, isRail ? styles.rail : styles.bar]}>
      {isRail ? <Text style={styles.heading}>ANDROID PREVIEW</Text> : null}
      <View style={isRail ? styles.railList : styles.barRow}>
        {items.map((item) => {
          const selected = active === item.key;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              accessibilityLabel={`Preview ${item.a11y}`}
              accessibilityState={{ selected }}
              onPress={item.onPress}
              style={({ pressed }) => [
                styles.button,
                isRail ? styles.railButton : styles.barButton,
                selected && styles.selectedButton,
                pressed && styles.pressed,
              ]}>
              <Text
                numberOfLines={1}
                style={[
                  styles.label,
                  !isRail && styles.barLabel,
                  selected && styles.selectedLabel,
                ]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {isRail ? (
        <Text style={styles.hint}>
          Drag left or right on the screen to switch Home and All apps.
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.midnight.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.midnight.border,
  },
  rail: {
    width: PreviewShell.railWidth,
    borderRadius: Radii.large,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  bar: {
    width: '100%',
    maxWidth: PreviewShell.railWidth * 2,
    borderRadius: Radii.medium,
    padding: Spacing.one,
  },
  heading: {
    color: Colors.midnight.textTertiary,
    fontFamily: Fonts.semiBold,
    fontSize: 11,
    letterSpacing: 1,
    paddingHorizontal: Spacing.two,
    paddingBottom: Spacing.one,
  },
  railList: {
    gap: Spacing.one,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  button: {
    minHeight: PreviewShell.controlHeight,
    borderRadius: Radii.small,
    justifyContent: 'center',
  },
  railButton: {
    paddingHorizontal: Spacing.three,
  },
  barButton: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: Spacing.one,
  },
  selectedButton: {
    backgroundColor: Colors.midnight.backgroundSelected,
  },
  label: {
    color: Colors.midnight.textSecondary,
    fontFamily: Fonts.semiBold,
    fontSize: 13,
  },
  barLabel: {
    fontSize: 12,
  },
  selectedLabel: {
    color: Colors.midnight.accent,
  },
  hint: {
    color: Colors.midnight.textTertiary,
    fontFamily: Fonts.regular,
    fontSize: 12,
    lineHeight: 18,
    paddingHorizontal: Spacing.two,
    paddingTop: Spacing.two,
    borderTopWidth: 1,
    borderTopColor: Colors.midnight.border,
  },
  pressed: {
    opacity: 0.65,
  },
});
