import { useCallback, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';

import { Colors, PreviewShell, PreviewSize, Spacing } from '@/constants/theme';
import { openSearch } from '@/features/apps/launcher';
import { useWorkspaceSettings } from '@/features/workspaces/workspace-provider';
import { backOrHome } from '../navigation';
import { PreviewContext, type PreviewHomeHandlers } from '../preview-context';
import { PreviewControls, type PreviewControlKey } from './preview-controls';
import { PreviewDeviceShell } from './preview-device-shell';

export function usePageWidth() {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= PreviewShell.narrowBreakpoint
    ? PreviewSize.width
    : width;
}

export function PreviewFrame({ children }: PropsWithChildren) {
  if (Platform.OS !== 'web') return children;
  return <WebPreviewShell>{children}</WebPreviewShell>;
}

function WebPreviewShell({ children }: PropsWithChildren) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const { theme } = useWorkspaceSettings();
  const pathname = usePathname();
  const router = useRouter();
  const homeHandlersRef = useRef<PreviewHomeHandlers | null>(null);
  const pendingPageRef = useRef<'home' | 'apps' | null>(null);
  const [homePage, setHomePage] = useState(0);

  const registerHome = useCallback((handlers: PreviewHomeHandlers | null) => {
    homeHandlersRef.current = handlers;
    if (handlers) setHomePage(handlers.page);
  }, []);

  const consumePendingPage = useCallback(() => {
    const pending = pendingPageRef.current;
    pendingPageRef.current = null;
    return pending;
  }, []);

  const navigateHome = useCallback(
    (target: 'home' | 'apps') => {
      if (pathname === '/' && homeHandlersRef.current) {
        if (target === 'apps') homeHandlersRef.current.goApps();
        else homeHandlersRef.current.goHome();
        return;
      }
      pendingPageRef.current = target;
      if (router.canDismiss()) router.dismissTo('/');
      else router.replace('/');
    },
    [pathname, router]
  );

  const goHome = useCallback(() => navigateHome('home'), [navigateHome]);
  const goApps = useCallback(() => navigateHome('apps'), [navigateHome]);
  const handleSearch = useCallback(() => {
    if (homeHandlersRef.current) homeHandlersRef.current.openSearch();
    else void openSearch();
  }, []);
  const handleOptions = useCallback(() => {
    if (pathname !== '/options') router.push('/options');
  }, [pathname, router]);
  const handleBack = useCallback(() => backOrHome(router), [router]);

  const isDesktop = windowWidth >= PreviewShell.desktopBreakpoint;
  const isNarrow = windowWidth < PreviewShell.narrowBreakpoint;
  const shellWidth = PreviewSize.width + PreviewShell.bezel * 2;
  const shellHeight =
    PreviewSize.height +
    PreviewShell.statusBarHeight +
    PreviewShell.navBarHeight +
    PreviewShell.bezel * 2;
  const availableWidth = isDesktop
    ? Math.max(200, windowWidth - PreviewShell.railWidth - PreviewShell.stagePadding * 3)
    : Math.max(200, windowWidth - PreviewShell.stagePadding * 2);
  const availableHeight = isDesktop
    ? Math.max(200, windowHeight - PreviewShell.stagePadding * 2)
    : Math.max(200, windowHeight - PreviewShell.controlHeight - PreviewShell.stagePadding * 3);
  const scale = isNarrow
    ? 1
    : Math.min(1, availableWidth / shellWidth, availableHeight / shellHeight);

  const contextValue = useMemo(
    () => ({ scale, registerHome, consumePendingPage }),
    [consumePendingPage, registerHome, scale]
  );
  const active: PreviewControlKey | null =
    pathname === '/options'
      ? 'options'
      : pathname === '/'
        ? homePage === 1
          ? 'apps'
          : 'home'
        : null;
  const controls = (
    <PreviewControls
      variant={isDesktop ? 'rail' : 'bar'}
      active={active}
      onHome={goHome}
      onApps={goApps}
      onSearch={handleSearch}
      onOptions={handleOptions}
      onBack={handleBack}
    />
  );

  return (
    <PreviewContext.Provider value={contextValue}>
      {isNarrow ? (
        <View style={styles.narrowStage}>
          <View style={styles.narrowScreen}>{children}</View>
          <View style={styles.narrowControls}>{controls}</View>
        </View>
      ) : (
        <View style={[styles.stage, isDesktop ? styles.desktopStage : styles.tabletStage]}>
          <PreviewDeviceShell
            theme={theme}
            scale={scale}
            shellWidth={shellWidth}
            shellHeight={shellHeight}
            onSystemHome={goHome}>
            {children}
          </PreviewDeviceShell>
          {controls}
        </View>
      )}
    </PreviewContext.Provider>
  );
}

const styles = StyleSheet.create({
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.midnight.background,
    padding: PreviewShell.stagePadding,
    gap: PreviewShell.stagePadding,
  },
  desktopStage: { flexDirection: 'row' },
  tabletStage: { flexDirection: 'column' },
  narrowStage: { flex: 1, backgroundColor: Colors.midnight.background },
  narrowScreen: { flex: 1, overflow: 'hidden' },
  narrowControls: { padding: Spacing.two, alignItems: 'center' },
});
