import { StyleSheet, View } from 'react-native';
import { ScreenHeader } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function SetupHeader({ step, onBack }: { step: 1 | 2; onBack?: () => void }) {
  const theme = useTheme();
  const title = step === 1 ? 'Set up Home' : 'Review setup';
  return (
    <ScreenHeader
      title={title}
      titleElement={<ThemedText type="smallBold">{title}</ThemedText>}
      onBack={onBack}
      backAccessibilityLabel={step === 1 ? 'Back to welcome' : 'Back to choices'}
      trailing={
        <View accessible accessibilityLabel={'Step ' + step + ' of 2'} style={styles.progress}>
          {[1, 2].map((n) => (
            <View
              key={n}
              style={[
                styles.track,
                { backgroundColor: n <= step ? theme.accent : theme.backgroundSelected },
              ]}
            />
          ))}
          <ThemedText type="small" themeColor="textSecondary">
            {step} / 2
          </ThemedText>
        </View>
      }
    />
  );
}
const styles = StyleSheet.create({
  progress: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  track: { width: Spacing.five, height: Spacing.one, borderRadius: Radii.pill },
});
