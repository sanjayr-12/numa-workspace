import { useLocalSearchParams, useRouter } from 'expo-router';

import { isDemoMode } from '@/features/preview/environment';
import { Welcome } from '@/features/workspaces/components/welcome';
import {
  useWorkspaceActions,
  useWorkspaceBootstrap,
} from '@/features/workspaces/workspace-provider';

export default function OnboardingScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ replay?: string; back?: string }>();
  const { completeOnboarding } = useWorkspaceActions();
  const { setupComplete } = useWorkspaceBootstrap();
  const replaying = isDemoMode && params.replay === '1';
  const configured = setupComplete && !replaying;

  function proceed() {
    completeOnboarding();
    if (configured) {
      if (router.canDismiss()) router.dismissTo('/');
      else router.replace('/');
      return;
    }
    router.replace({ pathname: '/starter', params: replaying ? { replay: '1' } : {} });
  }

  return <Welcome configured={configured} returning={params.back === '1'} onContinue={proceed} />;
}
