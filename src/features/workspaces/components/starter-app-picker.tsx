import { useCallback, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { InstalledAppList, type PickableApp } from '@/components/installed-app-list';
import { Screen, ScreenHeader } from '@/components/screen';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';

type StarterAppPickerProps = {
  title: string;
  apps: readonly PickableApp[];
  initialSelected: readonly string[];
  onCancel: () => void;
  onConfirm: (selected: string[]) => void;
};

export function StarterAppPicker({
  title,
  apps,
  initialSelected,
  onCancel,
  onConfirm,
}: StarterAppPickerProps) {
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardHeight();
  const [selected, setSelected] = useState<Set<string>>(() => new Set(initialSelected));

  const toggle = useCallback((packageName: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(packageName)) {
        next.delete(packageName);
      } else {
        next.add(packageName);
      }
      return next;
    });
  }, []);

  const confirm = useCallback(() => {
    onConfirm([...selected]);
  }, [onConfirm, selected]);

  return (
    <Screen>
      <ScreenHeader
        title={title}
        onBack={onCancel}
        backAccessibilityLabel="Go back without changing apps"
        actionLabel="Done"
        onAction={confirm}
        actionAccessibilityLabel={`Save selection, ${selected.size} apps`}
      />

      <InstalledAppList
        apps={apps}
        selected={selected}
        onToggle={toggle}
        safeBottomInset={insets.bottom + keyboardHeight}
      />
    </Screen>
  );
}
