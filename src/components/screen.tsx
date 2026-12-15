import { Image, type ImageSource } from 'expo-image';
import { memo, PropsWithChildren, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Grid, MaxContentWidth, Spacing } from '@/constants/theme';
import { UI_ICONS } from '@/constants/ui-icons';
import { useTheme } from '@/hooks/use-theme';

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
  titleElement?: ReactNode;
  trailing?: ReactNode;
  onPressTitle?: () => void;
  titleAccessibilityLabel?: string;
  onBack?: () => void;
  backAccessibilityLabel?: string;
  secondaryActionIcon?: ImageSource;
  onSecondaryAction?: () => void;
  secondaryActionAccessibilityLabel?: string;
  actionLabel?: string;
  actionIcon?: ImageSource;
  onAction?: () => void;
  actionAccessibilityLabel?: string;
};

/**
 * One header for every screen: same height, same spacing, same title weight. Screens that need no
 * action simply omit it; the title stays aligned so switching screens never shifts the layout.
 */
export const ScreenHeader = memo(function ScreenHeader({
  title,
  titleElement,
  trailing,
  onPressTitle,
  titleAccessibilityLabel,
  onBack,
  backAccessibilityLabel,
  secondaryActionIcon,
  onSecondaryAction,
  secondaryActionAccessibilityLabel,
  actionLabel,
  actionIcon,
  onAction,
  actionAccessibilityLabel,
}: ScreenHeaderProps) {
  const theme = useTheme();
  const hasTrailing = trailing != null;
  const hasSecondaryIcon = Boolean(secondaryActionIcon && onSecondaryAction);
  const hasAction = Boolean(onAction && (actionIcon || actionLabel));
  const labelNode = titleElement ?? (
    <ThemedText type="subtitle" numberOfLines={1} style={styles.title}>
      {title}
    </ThemedText>
  );

  return (
    <View style={styles.header}>
      <View style={styles.leading}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel={backAccessibilityLabel ?? 'Back'}
            hitSlop={Spacing.two}
            style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
            <Image
              source={UI_ICONS.arrowLeft}
              style={styles.headerIcon}
              tintColor={theme.text}
              contentFit="contain"
              transition={0}
            />
          </Pressable>
        ) : null}

        {onPressTitle ? (
          <Pressable
            onPress={onPressTitle}
            accessibilityRole="button"
            accessibilityLabel={titleAccessibilityLabel ?? title}
            hitSlop={Spacing.two}
            style={({ pressed }) => [
              styles.titleButton,
              titleElement ? styles.titleExpand : undefined,
              pressed && styles.pressed,
            ]}>
            {labelNode}
          </Pressable>
        ) : (
          <View style={[styles.titleButton, titleElement ? styles.titleExpand : undefined]}>
            {labelNode}
          </View>
        )}
      </View>

      {hasTrailing || hasSecondaryIcon || hasAction ? (
        <View style={styles.rightActions}>
          {trailing}

          {hasSecondaryIcon && secondaryActionIcon ? (
            <Pressable
              onPress={onSecondaryAction}
              accessibilityRole="button"
              accessibilityLabel={secondaryActionAccessibilityLabel ?? 'Sort'}
              hitSlop={Spacing.two}
              style={({ pressed }) => [
                styles.iconAction,
                !actionIcon && !actionLabel && styles.trailingIconOffset,
                pressed && styles.pressed,
              ]}>
              <Image
                source={secondaryActionIcon}
                style={styles.headerIcon}
                tintColor={theme.text}
                contentFit="contain"
                transition={0}
              />
            </Pressable>
          ) : null}

          {hasAction ? (
            actionIcon ? (
              <Pressable
                onPress={onAction}
                accessibilityRole="button"
                accessibilityLabel={actionAccessibilityLabel ?? actionLabel ?? 'Action'}
                hitSlop={Spacing.two}
                style={({ pressed }) => [
                  styles.iconAction,
                  styles.trailingIconOffset,
                  pressed && styles.pressed,
                ]}>
                <Image
                  source={actionIcon}
                  style={styles.headerIcon}
                  tintColor={theme.text}
                  contentFit="contain"
                  transition={0}
                />
              </Pressable>
            ) : (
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
            )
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
  leading: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  backButton: {
    width: 44,
    height: 44,
    marginLeft: -Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleButton: {
    flexShrink: 1,
    minHeight: Grid.clockHeight,
    justifyContent: 'center',
  },
  titleExpand: {
    flex: 1,
  },
  title: {
    flexShrink: 1,
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  action: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  iconAction: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trailingIconOffset: {
    marginRight: -Spacing.two,
  },
  headerIcon: {
    width: Grid.headerIconSize,
    height: Grid.headerIconSize,
  },
  pressed: {
    opacity: 0.55,
  },
});
