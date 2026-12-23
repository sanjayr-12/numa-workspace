import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { addListener } from './launcher';

const DATE_FORMAT_OPTIONS: Intl.DateTimeFormatOptions = {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
};

let dateFormatter: Intl.DateTimeFormat | null = null;

function getDateFormatter(): Intl.DateTimeFormat {
  dateFormatter ??= new Intl.DateTimeFormat(undefined, DATE_FORMAT_OPTIONS);
  return dateFormatter;
}

export function invalidateDateFormatter(): void {
  dateFormatter = null;
}

export function formatDateLabel(date: Date = new Date()): string {
  return getDateFormatter().format(date);
}

export function useDateLabel(): { label: string; refresh: () => void } {
  const [label, setLabel] = useState(() => formatDateLabel());

  const refresh = useCallback(() => {
    setLabel(formatDateLabel());
  }, []);

  const refreshForEnvironmentChange = useCallback(() => {
    invalidateDateFormatter();
    setLabel(formatDateLabel());
  }, []);

  useEffect(() => {
    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        refreshForEnvironmentChange();
      }
    });
    const dateSubscription = addListener('onDateChanged', refreshForEnvironmentChange);
    return () => {
      appStateSubscription.remove();
      dateSubscription.remove();
    };
  }, [refreshForEnvironmentChange]);

  return { label, refresh };
}
