import { useEffect } from 'react';

export function useRouteRefresh(key: string | undefined, onRefresh: () => void): void {
  useEffect(() => {
    if (key === undefined) {
      return;
    }

    let secondFrame: number | null = null;
    const firstFrame = requestAnimationFrame(() => {
      onRefresh();
      secondFrame = requestAnimationFrame(onRefresh);
    });

    return () => {
      cancelAnimationFrame(firstFrame);
      if (secondFrame !== null) {
        cancelAnimationFrame(secondFrame);
      }
    };
  }, [key, onRefresh]);
}
