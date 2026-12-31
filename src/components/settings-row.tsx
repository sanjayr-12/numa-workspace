import { Image } from 'expo-image';
import { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type AccessibilityState } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Grid, Spacing } from '@/constants/theme';
import { UI_ICONS } from '@/constants/ui-icons';
import { useTheme } from '@/hooks/use-theme';

type SettingsRowProps = {
  label: string;
  description?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityState?: AccessibilityState;
  divider?: boolean;
};

export function SettingsRow({
  label,
  description,
  leading,
  trailing,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  accessibilityState,
  divider = false,
}: SettingsRowProps) {
  const theme = useTheme();
  const rowStyle = [
    styles.row,
    divider ? styles.divider : null,
    divider ? { borderBottomColor: theme.border } : null,
  ];
  const content = (
    <>
      {leading ? <View style={styles.leading}>{leading}</View> : null}
      <View style={styles.text}>
        <ThemedText type="default" numberOfLines={1}>
          {label}
        </ThemedText>
        {description ? (
          <ThemedText type="small" themeColor="textSecondary">
            {description}
          </ThemedText>
        ) : null}
      </View>
      {trailing || onPress ? (
        <View style={styles.trailing}>
          {trailing}
          {onPress ? (
            <Image
              source={UI_ICONS.arrowLeft}
              style={styles.chevron}
              tintColor={theme.textSecondary}
              contentFit="contain"
              transition={0}
            />
          ) : null}
        </View>
      ) : null}
    </>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={accessibilityHint}
        accessibilityState={accessibilityState}
        style={({ pressed }) => [pressed && styles.pressed]}>
        <View style={rowStyle}>{content}</View>
      </Pressable>
    );
  }

  return (
    <View
      accessible={accessibilityLabel !== undefined}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState}
      style={rowStyle}>
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  divider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  leading: {
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    gap: Spacing.half,
  },
  trailing: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  chevron: {
    width: Grid.rowChevronSize,
    height: Grid.rowChevronSize,
    transform: [{ rotate: '180deg' }],
  },
  pressed: {
    opacity: 0.55,
  },
});
