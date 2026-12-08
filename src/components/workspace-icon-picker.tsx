import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { WorkspaceIcon } from '@/components/workspace-icon';
import { Grid, Radii, Spacing } from '@/constants/theme';
import { WORKSPACE_ICONS, type WorkspaceIconId } from '@/constants/workspace-icons';
import { useTheme } from '@/hooks/use-theme';

type WorkspaceIconPickerProps = {
  selected: WorkspaceIconId;
  onSelect: (icon: WorkspaceIconId) => void;
};

export const WorkspaceIconPicker = memo(function WorkspaceIconPicker({
  selected,
  onSelect,
}: WorkspaceIconPickerProps) {
  const theme = useTheme();

  return (
    <View style={styles.grid}>
      {WORKSPACE_ICONS.map((option) => {
        const isSelected = option.id === selected;
        return (
          <Pressable
            key={option.id}
            onPress={() => onSelect(option.id)}
            accessibilityRole="button"
            accessibilityLabel={`${option.label} icon`}
            accessibilityState={{ selected: isSelected }}
            style={({ pressed }) => [
              styles.option,
              {
                backgroundColor: isSelected ? theme.backgroundSelected : theme.backgroundElement,
                borderColor: isSelected ? theme.text : theme.border,
              },
              pressed && styles.pressed,
            ]}>
            <WorkspaceIcon icon={option.id} size={Grid.pickerIconSize} muted={!isSelected} />
          </Pressable>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  option: {
    width: Grid.pickerOptionSize,
    height: Grid.pickerOptionSize,
    borderRadius: Radii.medium,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.55,
  },
});
