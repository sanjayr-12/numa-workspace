import { useMemo, useRef } from 'react';

/** Stable mutable slot for state shared by handlers created once, without triggering a render. */
export function useStableBox<T>(initial: T): { get: () => T; set: (value: T) => void } {
  const ref = useRef(initial);
  return useMemo(
    () => ({
      get: () => ref.current,
      set: (value: T) => {
        ref.current = value;
      },
    }),
    []
  );
}
