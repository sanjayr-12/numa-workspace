import { PropsWithChildren } from 'react';
import { StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type SettingsSectionProps = PropsWithChildren<{
  title?: string;
  style?: StyleProp<ViewStyle>;
}>;

export function SettingsSection({ title, children, style }: SettingsSectionProps) {
  const theme = useTheme();

  return (
    <View style={[styles.section, style]}>
      {title ? <ThemedText type="section">{title}</ThemedText> : null}
      <View
        style={[
          styles.card,
          { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        ]}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.two,
  },
  card: {
    borderRadius: Radii.medium,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
});
