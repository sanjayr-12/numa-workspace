import {
  PanResponder,
  type PanResponderCallbacks,
  type PanResponderGestureState,
} from 'react-native';

export function gestureState(
  overrides: Partial<PanResponderGestureState> = {}
): PanResponderGestureState {
  return {
    stateID: 1,
    moveX: 0,
    moveY: 0,
    x0: 0,
    y0: 0,
    dx: 0,
    dy: 0,
    vx: 0,
    vy: 0,
    numberActiveTouches: 1,
    ...overrides,
  };
}

export function panResponderConfig(
  createSpy: jest.SpiedFunction<typeof PanResponder.create>
): PanResponderCallbacks {
  const config = createSpy.mock.calls[0]?.[0];
  if (!config) {
    throw new Error('PanResponder.create was not called');
  }
  return config;
}
