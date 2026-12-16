import { act, renderHook } from '@testing-library/react-native';

import { usePagination } from '@/hooks/use-pagination';

const items = [0, 1, 2, 3, 4];

describe('usePagination', () => {
  it('starts with the configured page size', async () => {
    const { result } = await renderHook(() => usePagination(items, 'first', 2));

    expect(result.current.visibleItems).toEqual([0, 1]);
    expect(result.current.hasMore).toBe(true);
    expect(result.current.remainingCount).toBe(3);
  });

  it('loads more until the list is exhausted and clamps at the length', async () => {
    const { result } = await renderHook(() => usePagination(items, 'first', 2));

    await act(() => {
      result.current.loadMore();
    });
    expect(result.current.visibleItems).toEqual([0, 1, 2, 3]);
    expect(result.current.remainingCount).toBe(1);

    await act(() => {
      result.current.loadMore();
    });
    expect(result.current.visibleItems).toEqual(items);
    expect(result.current.hasMore).toBe(false);
    expect(result.current.remainingCount).toBe(0);

    await act(() => {
      result.current.loadMore();
    });
    expect(result.current.visibleItems).toEqual(items);
  });

  it('resets the visible page when resetKey changes', async () => {
    const { result, rerender } = await renderHook(
      ({ resetKey }: { resetKey: string }) => usePagination(items, resetKey, 2),
      { initialProps: { resetKey: 'first' } }
    );

    await act(() => {
      result.current.loadMore();
    });
    expect(result.current.visibleItems).toEqual([0, 1, 2, 3]);

    await rerender({ resetKey: 'second' });
    expect(result.current.visibleItems).toEqual([0, 1]);
    expect(result.current.hasMore).toBe(true);

    await act(() => {
      result.current.loadMore();
    });
    expect(result.current.visibleItems).toEqual([0, 1, 2, 3]);
  });
});
