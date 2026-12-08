import { useCallback, useMemo, useState } from 'react';

import { Grid } from '@/constants/theme';

export function usePagination<T>(
  items: readonly T[],
  resetKey?: string | number | boolean,
  pageSize: number = Grid.pageSize
) {
  const [state, setState] = useState<{ key: typeof resetKey; limit: number }>({
    key: resetKey,
    limit: pageSize,
  });

  const activeLimit = state.key === resetKey ? state.limit : pageSize;

  const visibleItems = useMemo(() => items.slice(0, activeLimit), [items, activeLimit]);
  const hasMore = visibleItems.length < items.length;
  const remainingCount = Math.max(0, items.length - visibleItems.length);

  const loadMore = useCallback(() => {
    setState((current) => {
      const base = current.key === resetKey ? current.limit : pageSize;
      const next = Math.min(items.length, base + pageSize);
      if (current.key === resetKey && next === current.limit) {
        return current;
      }
      return { key: resetKey, limit: next };
    });
  }, [items.length, pageSize, resetKey]);

  return {
    visibleItems,
    hasMore,
    remainingCount,
    loadMore,
  };
}
