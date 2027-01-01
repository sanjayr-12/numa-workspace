import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect } from 'react';

import { isDemoMode } from '@/features/preview/environment';
import { StarterSetup } from '@/features/workspaces/components/starter-setup';
import { useWorkspaceBootstrap } from '@/features/workspaces/workspace-provider';

export default function StarterScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ replay?: string }>();
  const { setupComplete } = useWorkspaceBootstrap();
  const replaying = isDemoMode && params.replay === '1';

  useEffect(() => {
    if (setupComplete && !replaying) {
      router.replace('/');
    }
  }, [replaying, router, setupComplete]);

  const leaveStarter = useCallback(() => {
    if (router.canDismiss()) {
      router.dismissTo('/');
    } else {
      router.replace('/');
    }
  }, [router]);

  if (setupComplete && !replaying) {
    return null;
  }

  return (
    <StarterSetup
      onDone={leaveStarter}
      replaying={replaying}
      onBack={() =>
        router.replace({
          pathname: '/onboarding',
          params: { back: '1', ...(replaying ? { replay: '1' } : {}) },
        })
      }
    />
  );
}
