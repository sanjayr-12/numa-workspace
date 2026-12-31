import { useMemo } from 'react';
import { PanResponder } from 'react-native';

import { useLatest } from '@/hooks/use-latest';

const CAPTURE_DISTANCE_PX = 14;
const TRIGGER_DISTANCE_PX = 48;
const FLICK_DISTANCE_PX = 28;
const FLICK_VELOCITY = -0.35;

function isUpwardGesture(dx: number, dy: number, minDistance: number): boolean {
  return dy <= -minDistance && Math.abs(dy) > Math.abs(dx) * 1.5;
}

type UseSwipeUpOptions = {
  onSwipeUp?: () => void;
  enabled?: boolean;
  capture?: boolean;
};

export function useSwipeUp({ onSwipeUp, enabled = true, capture = false }: UseSwipeUpOptions) {
  const getConfig = useLatest({ onSwipeUp, enabled, capture });
  const hasAction = Boolean(onSwipeUp);

  const panHandlers = useMemo(() => {
    if (!hasAction) {
      return {};
    }
    let triggered = false;

    const instance = PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_event, gestureState) => {
        const config = getConfig();
        return Boolean(
          config.enabled &&
          config.onSwipeUp &&
          isUpwardGesture(gestureState.dx, gestureState.dy, CAPTURE_DISTANCE_PX)
        );
      },
      onMoveShouldSetPanResponderCapture: (_event, gestureState) => {
        const config = getConfig();
        return Boolean(
          config.capture &&
          config.onSwipeUp &&
          isUpwardGesture(gestureState.dx, gestureState.dy, CAPTURE_DISTANCE_PX)
        );
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        triggered = false;
      },
      onPanResponderMove: (_event, gestureState) => {
        if (!triggered && isUpwardGesture(gestureState.dx, gestureState.dy, TRIGGER_DISTANCE_PX)) {
          triggered = true;
          getConfig().onSwipeUp?.();
        }
      },
      onPanResponderRelease: (_event, gestureState) => {
        if (triggered) {
          return;
        }
        const reachedDistance = isUpwardGesture(
          gestureState.dx,
          gestureState.dy,
          TRIGGER_DISTANCE_PX
        );
        const reachedFlick =
          gestureState.vy <= FLICK_VELOCITY &&
          isUpwardGesture(gestureState.dx, gestureState.dy, FLICK_DISTANCE_PX);
        if (reachedDistance || reachedFlick) {
          triggered = true;
          getConfig().onSwipeUp?.();
        }
      },
    });

    return instance.panHandlers;
  }, [getConfig, hasAction]);

  return panHandlers;
}
