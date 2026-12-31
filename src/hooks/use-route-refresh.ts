import { useCallback, useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';

export function useRouteRefresh(key: string | undefined, onRefresh: () => void): () => void {
  const afterReturn = useRef(false);

  useEffect(() => {
    if (key === undefined) {
      return;
    }

    const android = Platform.OS === 'android';
    let active = !android || AppState.currentState !== 'background';
    let frame: number | null = null;
    let remaining = 0;

    const cancel = () => {
      afterReturn.current = false;
      remaining = 0;
      if (frame !== null) {
        cancelAnimationFrame(frame);
        frame = null;
      }
    };

    const draw = () => {
      frame = null;
      remaining -= 1;
      onRefresh();
      if (remaining > 0) {
        frame = requestAnimationFrame(draw);
      }
    };

    const schedule = () => {
      if (!active) return;
      remaining = 2;
      if (frame === null) {
        frame = requestAnimationFrame(draw);
      }
    };

    schedule();
    if (!android) return cancel;

    // Unlock can restore focus without changing routes. The first touch can arrive
    // after both resume frames, once Android has finished the lock-screen transition.
    const recover = () => {
      if (!active) return;
      schedule();
      afterReturn.current = true;
    };
    const change = AppState.addEventListener('change', (state) => {
      active = state === 'active';
      if (active) recover();
      else cancel();
    });
    const focus = AppState.addEventListener('focus', recover);
    const blur = AppState.addEventListener('blur', cancel);

    return () => {
      change.remove();
      focus.remove();
      blur.remove();
      cancel();
    };
  }, [key, onRefresh]);

  return useCallback(() => {
    if (!afterReturn.current) return;
    afterReturn.current = false;
    onRefresh();
  }, [onRefresh]);
}
