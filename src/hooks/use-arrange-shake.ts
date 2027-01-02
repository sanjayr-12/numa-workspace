import { useEffect } from 'react';
import {
  cancelAnimation,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

export function useArrangeShake(editing: boolean, dragging: boolean) {
  const reducedMotion = useReducedMotion();
  const shake = useSharedValue(0);
  const active = editing && !dragging && !reducedMotion;

  useEffect(() => {
    if (!active) {
      cancelAnimation(shake);
      shake.value = 0;
      return;
    }

    shake.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 90 }),
        withTiming(-1, { duration: 180 }),
        withTiming(0, { duration: 90 })
      ),
      -1
    );

    return () => {
      cancelAnimation(shake);
      shake.value = 0;
    };
  }, [active, shake]);

  return shake;
}
