import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, ThemeProvider, usePathname, useRouter } from 'expo-router';
import { Stack } from 'expo-router/js-stack';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { PropsWithChildren, useEffect, useMemo, useRef } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';

import { Colors, Fonts } from '@/constants/theme';
import { PreviewFrame } from '@/features/preview/components/preview-frame';
import { AppsProvider, useApps } from '@/features/apps/apps-provider';
import { addListener, isNativeAvailable, refreshWindow } from '@/features/apps/launcher';
import {
  WorkspaceProvider,
  useWorkspaceBootstrap,
  useWorkspaceSettings,
} from '@/features/workspaces/workspace-provider';
import { ensureGestureHandlerModule } from '@/hooks/ensure-gesture-handler';
import { PaletteContext } from '@/hooks/use-theme';
import { useRouteRefresh } from '@/hooks/use-route-refresh';

SplashScreen.preventAutoHideAsync();
ensureGestureHandlerModule();

const SPLASH_WATCHDOG_MS = 1500;

const FONT_ASSETS = {
  [Fonts.regular]: require('@/assets/fonts/OpenSans-Regular.ttf'),
  [Fonts.medium]: require('@/assets/fonts/OpenSans-Medium.ttf'),
  [Fonts.semiBold]: require('@/assets/fonts/OpenSans-SemiBold.ttf'),
  [Fonts.bold]: require('@/assets/fonts/OpenSans-Bold.ttf'),
};

type SplashGateProps = PropsWithChildren<{
  fontsReady: boolean;
}>;

/** Hides the splash only once the first grid can be painted, so labels never pop in. */
function SplashGate({ fontsReady, children }: SplashGateProps) {
  const { ready } = useApps();
  const { onboarded, hasContent } = useWorkspaceBootstrap();
  const hidden = useRef(false);
  const waitingForLabels = isNativeAvailable && onboarded && hasContent && !ready;

  useEffect(() => {
    if (hidden.current || !fontsReady) {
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
  }, [fontsReady, waitingForLabels]);

  if (!fontsReady) {
    return null;
  }

  return children;
}

export default function RootLayout() {
  return (
    <WorkspaceProvider>
      <PreviewFrame>
        <Navigation />
      </PreviewFrame>
    </WorkspaceProvider>
  );
}

function Navigation() {
  const [fontsLoaded, fontError] = useFonts(FONT_ASSETS);
  const router = useRouter();
  const pathname = usePathname();
  const { theme } = useWorkspaceSettings();
  const palette = Colors[theme];
  const isDark = theme !== 'light';
  const fontsReady = fontsLoaded || fontError != null;

  const refreshAfterReturn = useRouteRefresh(pathname, refreshWindow);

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
    const background = palette.background;
    return {
      ...base,
      colors: {
        ...base.colors,
        background,
        card: background,
        border: palette.border,
      },
    };
  }, [isDark, palette]);

  const contentStyle = useMemo(() => ({ backgroundColor: palette.background }), [palette]);

  return (
    <GestureHandlerRootView
      style={[styles.root, contentStyle]}
      onTouchStartCapture={refreshAfterReturn}>
      {/* Keep the bar requested visible: SystemUI suppresses conversation bubbles while the status
          bar is hidden. Opposite-tinted icons blend into the theme background, keeping it
          visually absent. */}
      <StatusBar hidden={false} style={isDark ? 'dark' : 'light'} />
      {/* initialMetrics skips the native insets round trip. Without it the whole navigator subtree
          renders nothing until that event arrives, on every cold start and every Home press. */}
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <ThemeProvider value={navigationTheme}>
          <PaletteContext.Provider value={theme}>
            <AppsProvider>
              <SplashGate fontsReady={fontsReady}>
                <Stack
                  detachInactiveScreens={false}
                  screenOptions={{
                    headerShown: false,
                    // Native-screen fragment swaps blank the outgoing route for a frame on Android
                    // replace/pop; the JS stack with screen detachment off swaps plain views atomically.
                    animation: 'none',
                    cardStyle: contentStyle,
                  }}
                />
              </SplashGate>
            </AppsProvider>
          </PaletteContext.Provider>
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
