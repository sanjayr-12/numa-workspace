import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { PropsWithChildren, useEffect, useRef } from 'react';
import { useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppsProvider, useApps } from '@/features/apps/apps-provider';
import { isNativeAvailable } from '@/features/apps/launcher';
import { WorkspaceProvider } from '@/features/workspaces/workspace-provider';

SplashScreen.preventAutoHideAsync();

/** Hides the splash only once the first grid can be painted, so labels and icons never pop in. */
function SplashGate({ children }: PropsWithChildren) {
  const { ready } = useApps();
  const hidden = useRef(false);

  useEffect(() => {
    if (hidden.current) {
      return;
    }

    // `ready` flips after the installed-app query resolves. The timeout guarantees the splash
    // can never wedge if that call fails or the native module is absent.
    if (ready || !isNativeAvailable) {
      hidden.current = true;
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [ready]);

  useEffect(() => {
    const timeout = setTimeout(() => {
      if (!hidden.current) {
        hidden.current = true;
        SplashScreen.hideAsync().catch(() => {});
      }
    }, 1500);

    return () => clearTimeout(timeout);
  }, []);

  return children;
}

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <SafeAreaProvider>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <WorkspaceProvider>
          <AppsProvider>
            <SplashGate>
              <Stack
                screenOptions={{
                  headerShown: false,
                  // A launcher should switch surfaces instantly; transitions read as lag.
                  animation: 'none',
                }}
              />
            </SplashGate>
          </AppsProvider>
        </WorkspaceProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
