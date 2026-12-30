import { useEffect, useMemo, useRef } from 'react';

/**
 * Stable getter for the latest value, for handlers that are created once and must not be
 * recreated when their inputs change.
 */
export function useLatest<T>(value: T): () => T {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  }, [value]);
  return useMemo(() => () => ref.current, []);
}
