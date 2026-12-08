import { memo, PropsWithChildren } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';

type ScreenProps = PropsWithChildren<{
  style?: StyleProp<ViewStyle>;
}>;

/**
 * The only place the status-bar inset is applied. Every screen wraps in this so a header can never
 * collide with the system UI, whatever the device cutout or navigation mode.
 *
 * Content is also capped at `MaxContentWidth` and centred, which keeps the layout readable on
 * tablets and in landscape without every screen repeating the rule.
 */
export function Screen({ children, style }: ScreenProps) {
  const insets = useSafeAreaInsets();

  return (
    <ThemedView style={[styles.screen, { paddingTop: insets.top }, style]}>
      <View style={styles.content}>{children}</View>
    </ThemedView>
  );
}

type ScreenHeaderProps = {
  title: string;
  onPressTitle?: () => void;
  titleAccessibilityLabel?: string;
  actionLabel?: string;
  onAction?: () => void;
  actionAccessibilityLabel?: string;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  secondaryActionAccessibilityLabel?: string;
};

/**
 * One header for every screen: same height, same spacing, same title weight. Screens that need no
 * action simply omit it; the title stays aligned so switching screens never shifts the layout.
 */
export const ScreenHeader = memo(function ScreenHeader({
  title,
  onPressTitle,
  titleAccessibilityLabel,
  actionLabel,
  onAction,
  actionAccessibilityLabel,
  secondaryActionLabel,
  onSecondaryAction,
  secondaryActionAccessibilityLabel,
}: ScreenHeaderProps) {
  const hasSecondary = Boolean(secondaryActionLabel && onSecondaryAction);
  const hasPrimary = Boolean(actionLabel && onAction);

  return (
    <View style={styles.header}>
      {onPressTitle ? (
        <Pressable
          onPress={onPressTitle}
          accessibilityRole="button"
          accessibilityLabel={titleAccessibilityLabel ?? title}
          hitSlop={Spacing.two}
          style={({ pressed }) => [styles.titleButton, pressed && styles.pressed]}>
          <ThemedText type="subtitle" numberOfLines={1} style={styles.title}>
            {title}
          </ThemedText>
        </Pressable>
      ) : (
        <View style={styles.titleButton}>
          <ThemedText type="subtitle" numberOfLines={1} style={styles.title}>
            {title}
          </ThemedText>
        </View>
      )}

      {hasSecondary || hasPrimary ? (
        <View style={styles.actions}>
          {hasSecondary ? (
            <Pressable
              onPress={onSecondaryAction}
              accessibilityRole="button"
              accessibilityLabel={secondaryActionAccessibilityLabel ?? secondaryActionLabel}
              hitSlop={Spacing.two}
              style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
              <ThemedText type="small" themeColor="textSecondary">
                {secondaryActionLabel}
              </ThemedText>
            </Pressable>
          ) : null}

          {hasPrimary ? (
            <Pressable
              onPress={onAction}
              accessibilityRole="button"
              accessibilityLabel={actionAccessibilityLabel ?? actionLabel}
              hitSlop={Spacing.two}
              style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
              <ThemedText type="small" themeColor="textSecondary">
                {actionLabel}
              </ThemedText>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.three,
  },
  titleButton: {
    flexShrink: 1,
  },
  title: {
    flexShrink: 1,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  action: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.55,
  },
});
