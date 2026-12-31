import { renderHook } from '@testing-library/react-native';

import { useStableBox } from '@/hooks/use-stable-box';

describe('useStableBox', () => {
  it('keeps one stable slot across renders', async () => {
    const { result, rerender } = await renderHook(() => useStableBox(1));
    const box = result.current;

    box.set(2);
    await rerender({});

    expect(result.current).toBe(box);
    expect(result.current.get()).toBe(2);
  });
});
