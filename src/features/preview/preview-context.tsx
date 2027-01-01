import { createContext, useContext, useEffect } from 'react';
import { Platform } from 'react-native';

export type PreviewHomeHandlers = {
  page: number;
  goHome: () => void;
  goApps: () => void;
  openSearch: () => void;
};

export type PreviewContextValue = {
  scale: number;
  registerHome: (handlers: PreviewHomeHandlers | null) => void;
  consumePendingPage: () => 'home' | 'apps' | null;
};

const defaultContext: PreviewContextValue = {
  scale: 1,
  registerHome: () => {},
  consumePendingPage: () => null,
};

export const PreviewContext = createContext<PreviewContextValue>(defaultContext);

export function usePreviewScale() {
  return useContext(PreviewContext).scale;
}

export function usePreviewHomeRegistration(handlers: PreviewHomeHandlers) {
  const { registerHome, consumePendingPage } = useContext(PreviewContext);
  const { page, goHome, goApps, openSearch } = handlers;

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    registerHome({ page, goHome, goApps, openSearch });
    const pending = consumePendingPage();
    if (pending === 'apps') goApps();
    else if (pending === 'home') goHome();
    return () => registerHome(null);
  }, [consumePendingPage, goApps, goHome, openSearch, page, registerHome]);
}
