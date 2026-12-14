import { useEffect, useRef, useState } from 'react';
import { PanResponder, type PanResponderInstance } from 'react-native';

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
  const onSwipeUpRef = useRef(onSwipeUp);
  const enabledRef = useRef(enabled);
  const captureRef = useRef(capture);
  const [responder, setResponder] = useState<PanResponderInstance | null>(null);
  const hasAction = Boolean(onSwipeUp);

  useEffect(() => {
    onSwipeUpRef.current = onSwipeUp;
    enabledRef.current = enabled;
    captureRef.current = capture;
  }, [onSwipeUp, enabled, capture]);

  useEffect(() => {
    if (!hasAction) {
      return;
    }
    let triggered = false;

    const instance = PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_event, gestureState) =>
        Boolean(
          enabledRef.current &&
          onSwipeUpRef.current &&
          isUpwardGesture(gestureState.dx, gestureState.dy, CAPTURE_DISTANCE_PX)
        ),
      onMoveShouldSetPanResponderCapture: (_event, gestureState) =>
        Boolean(
          captureRef.current &&
          onSwipeUpRef.current &&
          isUpwardGesture(gestureState.dx, gestureState.dy, CAPTURE_DISTANCE_PX)
        ),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        triggered = false;
      },
      onPanResponderMove: (_event, gestureState) => {
        if (!triggered && isUpwardGesture(gestureState.dx, gestureState.dy, TRIGGER_DISTANCE_PX)) {
          triggered = true;
          onSwipeUpRef.current?.();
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
          onSwipeUpRef.current?.();
        }
      },
    });

    setResponder(instance);
  }, [hasAction]);

  return onSwipeUp && responder ? responder.panHandlers : {};
}
