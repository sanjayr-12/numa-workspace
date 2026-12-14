import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { addListener, startNowPlaying, stopNowPlaying } from '@/features/apps/launcher';

const DEFAULT_INTENSITY = 0.6;

export function useNowPlaying(enabled: boolean): { playing: boolean; intensity: number } {
  const [playing, setPlaying] = useState(false);
  const [intensity, setIntensity] = useState(DEFAULT_INTENSITY);

  useEffect(() => {
    if (!enabled) return;

    let active = true;
    let started = false;
    let subscription: { remove(): void } | null = null;

    const start = () => {
      if (!active || started) return;
      started = true;
      subscription = addListener('onPlaybackChanged', (event) => {
        if (!active) return;
        setPlaying(event.playing);
        setIntensity(event.intensity);
      });
      void startNowPlaying();
    };

    const stop = () => {
      if (!started) return;
      started = false;
      subscription?.remove();
      subscription = null;
      setPlaying(false);
      void stopNowPlaying();
    };

    if (AppState.currentState === 'active') {
      start();
    }

    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        start();
      } else {
        stop();
      }
    });

    return () => {
      active = false;
      appStateSubscription.remove();
      stop();
    };
  }, [enabled]);

  return { playing, intensity };
}
