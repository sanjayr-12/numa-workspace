import { renderHook } from '@testing-library/react-native';
import { cancelAnimation, withRepeat } from 'react-native-reanimated';

import { useArrangeShake } from '@/hooks/use-arrange-shake';

let mockReducedMotion = false;

jest.mock('react-native-reanimated', () => {
  const React = jest.requireActual('react');
  return {
    cancelAnimation: jest.fn(),
    useReducedMotion: () => mockReducedMotion,
    useSharedValue: (initial: number) => {
      const ref = React.useRef({ value: initial });
      return ref.current;
    },
    withRepeat: jest.fn(() => 1),
    withSequence: jest.fn(() => 2),
    withTiming: jest.fn((value: number) => value),
  };
});

const cancel = jest.mocked(cancelAnimation);
const repeat = jest.mocked(withRepeat);

describe('useArrangeShake', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockReducedMotion = false;
  });

  it('runs the shared shake loop only while editing and not dragging', async () => {
    const { result, rerender, unmount } = await renderHook(
      ({ editing, dragging }: { editing: boolean; dragging: boolean }) =>
        useArrangeShake(editing, dragging),
      { initialProps: { editing: true, dragging: false } }
    );

    expect(repeat).toHaveBeenCalledTimes(1);
    expect(result.current.value).toBe(1);

    await rerender({ editing: true, dragging: true });
    expect(cancel).toHaveBeenCalled();
    expect(result.current.value).toBe(0);
    expect(repeat).toHaveBeenCalledTimes(1);

    await rerender({ editing: true, dragging: false });
    expect(repeat).toHaveBeenCalledTimes(2);
    expect(result.current.value).toBe(1);

    await unmount();
  });

  it('stays still when reduced motion is enabled', async () => {
    mockReducedMotion = true;

    const { result, unmount } = await renderHook(() => useArrangeShake(true, false));

    expect(repeat).not.toHaveBeenCalled();
    expect(result.current.value).toBe(0);
    await unmount();
  });
});
