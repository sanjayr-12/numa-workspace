import { useEffect, useState } from 'react';

import { addListener, getBatteryStatus, type BatteryStatus } from './launcher';

export function useBatteryStatus(): BatteryStatus | null {
  const [status, setStatus] = useState<BatteryStatus | null>(null);

  useEffect(() => {
    let active = true;

    const update = (next: BatteryStatus) => {
      if (!active) {
        return;
      }
      setStatus((current) =>
        current?.percentage === next.percentage && current.charging === next.charging
          ? current
          : next
      );
    };

    const subscription = addListener('onBatteryChanged', update);
    const frame = requestAnimationFrame(() => {
      void getBatteryStatus().then((next) => {
        if (next) {
          update(next);
        }
      });
    });

    return () => {
      active = false;
      cancelAnimationFrame(frame);
      subscription.remove();
    };
  }, []);

  return status;
}
