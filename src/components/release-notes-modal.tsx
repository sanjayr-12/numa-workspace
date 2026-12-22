import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import type { ReleaseNote } from '@/constants/release-notes';
import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ReleaseNotesModalProps = {
  note: ReleaseNote;
  onClose: () => void;
};

export function ReleaseNotesModal({ note, onClose }: ReleaseNotesModalProps) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable
        style={[styles.backdrop, { backgroundColor: theme.scrim }]}
        onPress={onClose}
        accessibilityLabel="Dismiss changelog">
        <Pressable
          style={[
            styles.sheet,
            {
              backgroundColor: theme.backgroundElement,
              paddingBottom: insets.bottom + Spacing.three,
            },
          ]}
          // Swallow taps inside the sheet so scrolling and reading do not dismiss it.
          onPress={() => {}}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <ThemedText type="section">CHANGELOG</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Version {note.version} · {note.date}
              </ThemedText>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close changelog"
              hitSlop={Spacing.two}
              style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}>
              <ThemedText type="small" themeColor="textSecondary">
                Close
              </ThemedText>
            </Pressable>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}>
            {note.sections.map((section) => (
              <View key={section.title} style={styles.section}>
                <ThemedText type="section">{section.title}</ThemedText>
                <View style={styles.items}>
                  {section.items.map((item, index) => (
                    <View key={`${section.title}-${index}`} style={styles.item}>
                      <ThemedText type="default" themeColor="textSecondary" style={styles.bullet}>
                        •
                      </ThemedText>
                      <ThemedText type="default" style={styles.itemText}>
                        {item}
                      </ThemedText>
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: Radii.large,
    borderTopRightRadius: Radii.large,
    paddingTop: Spacing.three,
    maxHeight: '78%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.two,
  },
  headerText: {
    flex: 1,
    gap: Spacing.half,
  },
  closeButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  scroll: {
    flexGrow: 0,
  },
  content: {
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.two,
    gap: Spacing.three,
  },
  section: {
    gap: Spacing.two,
  },
  items: {
    gap: Spacing.two,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  bullet: {
    lineHeight: 24,
  },
  itemText: {
    flex: 1,
  },
  pressed: {
    opacity: 0.55,
  },
});
