import { useCallback, useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';

export function useRouteRefresh(key: string | undefined, onRefresh: () => void): () => void {
  const afterReturn = useRef(false);
  const enabled = key !== undefined;
  const requestPair = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!enabled) {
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

    const queueFrame = () => {
      const id = requestAnimationFrame(() => {
        if (frame !== id) return;
        frame = null;
        remaining -= 1;
        onRefresh();
        if (remaining > 0 && frame === null) queueFrame();
      });
      frame = id;
    };

    const schedule = () => {
      if (!active) return;
      remaining = 2;
      if (frame === null) {
        queueFrame();
      }
    };

    // A route replacement during resume must not discard the first-touch redraw.
    requestPair.current = () => {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      schedule();
    };
    if (!android) {
      return () => {
        requestPair.current = null;
        cancel();
      };
    }

    // Unlock can restore focus without changing routes. The first touch can arrive
    // after both resume frames, once Android has finished the lock-screen transition.
    const recover = () => {
      if (!active) return;
      schedule();
      afterReturn.current = true;
    };
    let background = !active;
    const change = AppState.addEventListener('change', (state) => {
      background = state !== 'active';
      active = !background;
      if (active) recover();
      else cancel();
    });
    const focus = AppState.addEventListener('focus', () => {
      active = !background;
      recover();
    });
    const blur = AppState.addEventListener('blur', () => {
      active = false;
      cancel();
    });

    return () => {
      requestPair.current = null;
      change.remove();
      focus.remove();
      blur.remove();
      cancel();
    };
  }, [enabled, onRefresh]);

  useEffect(() => {
    requestPair.current?.();
  }, [key, onRefresh]);

  return useCallback(() => {
    if (!afterReturn.current) return;
    afterReturn.current = false;
    onRefresh();
  }, [onRefresh]);
}
