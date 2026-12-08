import { useRouter } from 'expo-router';
import { useCallback } from 'react';

import { OptionsPanel } from '@/components/options-panel';

export default function OptionsScreen() {
  const router = useRouter();

  const addApps = useCallback(() => {
    router.push('/picker');
  }, [router]);

  const createWorkspace = useCallback(() => {
    router.push('/workspace/new');
  }, [router]);

  const openSettings = useCallback(() => {
    router.push('/settings');
  }, [router]);

  const close = useCallback(() => {
    router.back();
  }, [router]);

  return (
    <OptionsPanel
      onAddApps={addApps}
      onCreateWorkspace={createWorkspace}
      onOpenSettings={openSettings}
      onClose={close}
    />
  );
}
