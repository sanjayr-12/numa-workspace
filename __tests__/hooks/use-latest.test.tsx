import { renderHook } from '@testing-library/react-native';

import { useLatest } from '@/hooks/use-latest';

describe('useLatest', () => {
  it('returns a stable getter for the latest value', async () => {
    const { result, rerender } = await renderHook(
      ({ value }: { value: number }) => useLatest(value),
      { initialProps: { value: 1 } }
    );
    const getLatest = result.current;

    expect(getLatest()).toBe(1);

    await rerender({ value: 2 });

    expect(result.current).toBe(getLatest);
    expect(result.current()).toBe(2);
  });
});
