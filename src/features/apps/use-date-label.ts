import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { addListener } from './launcher';

export function formatDateLabel(date: Date = new Date()): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
}

export function useDateLabel(): { label: string; refresh: () => void } {
  const [label, setLabel] = useState(() => formatDateLabel());

  const refresh = useCallback(() => {
    setLabel(formatDateLabel());
  }, []);

  useEffect(() => {
    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        refresh();
      }
    });
    const dateSubscription = addListener('onDateChanged', refresh);
    return () => {
      appStateSubscription.remove();
      dateSubscription.remove();
    };
  }, [refresh]);

  return { label, refresh };
}
