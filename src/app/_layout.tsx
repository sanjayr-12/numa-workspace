import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { PropsWithChildren, useEffect, useMemo, useRef } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';

import { Colors } from '@/constants/theme';
import { AppsProvider, useApps } from '@/features/apps/apps-provider';
import { addListener, isNativeAvailable, LauncherScreenView } from '@/features/apps/launcher';
import { WorkspaceProvider, useWorkspaces } from '@/features/workspaces/workspace-provider';

SplashScreen.preventAutoHideAsync();

const SPLASH_WATCHDOG_MS = 1500;

function renderScreen({ children }: PropsWithChildren) {
  return <LauncherScreenView style={styles.root}>{children}</LauncherScreenView>;
}

/** Hides the splash only once the first grid can be painted, so labels never pop in. */
function SplashGate({ children }: PropsWithChildren) {
  const { ready } = useApps();
  const { onboarded, homeApps, workspaces } = useWorkspaces();
  const hidden = useRef(false);
  const waitingForLabels =
    isNativeAvailable && onboarded && (homeApps.length > 0 || workspaces.length > 0) && !ready;

  useEffect(() => {
    if (hidden.current) {
      return;
    }
    const hide = () => {
      hidden.current = true;
      SplashScreen.hideAsync().catch(() => {});
    };
    if (!waitingForLabels) {
      hide();
      return;
    }

    const timeout = setTimeout(hide, SPLASH_WATCHDOG_MS);
    return () => clearTimeout(timeout);
  }, [waitingForLabels]);

  return children;
}

export default function RootLayout() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  useEffect(() => {
    const subscription = addListener('onHomePressed', () => {
      if (router.canDismiss()) {
        router.dismissTo('/');
      }
    });
    return () => subscription.remove();
  }, [router]);

  // React Navigation paints its own container. Left at the library default it is white, which is
  // what showed as a flash. Pin it to the app background so a screen swap is invisible.
  const navigationTheme = useMemo(() => {
    const base = isDark ? DarkTheme : DefaultTheme;
    const background = isDark ? Colors.dark.background : Colors.light.background;
    return {
      ...base,
      colors: {
        ...base.colors,
        background,
        card: background,
        border: isDark ? Colors.dark.border : Colors.light.border,
      },
    };
  }, [isDark]);

  const contentStyle = useMemo(
    () => ({ backgroundColor: isDark ? Colors.dark.background : Colors.light.background }),
    [isDark]
  );

  return (
    <GestureHandlerRootView style={styles.root}>
      <StatusBar hidden />
      {/* initialMetrics skips the native insets round trip. Without it the whole navigator subtree
          renders nothing until that event arrives, on every cold start and every Home press. */}
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <ThemeProvider value={navigationTheme}>
          <WorkspaceProvider>
            <AppsProvider>
              <SplashGate>
                <Stack
                  screenLayout={renderScreen}
                  screenOptions={{
                    headerShown: false,
                    // No animation. These screens are reached by tapping and should simply appear;
                    // any transition here reads as lag on a launcher.
                    animation: 'none',
                    contentStyle,
                  }}
                />
              </SplashGate>
            </AppsProvider>
          </WorkspaceProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
