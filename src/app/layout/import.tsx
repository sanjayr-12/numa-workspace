import { useRouter } from 'expo-router';
import { useCallback } from 'react';

import { backOrHome } from '@/features/preview/navigation';
import { LayoutImportScreen } from '@/features/workspaces/components/layout-import-screen';

export default function LayoutImportRoute() {
  const router = useRouter();

  const goBack = useCallback(() => {
    backOrHome(router);
  }, [router]);

  const goHome = useCallback(() => {
    if (router.canDismiss()) {
      router.dismissTo('/');
    } else {
      router.replace('/');
    }
  }, [router]);

  return <LayoutImportScreen onBack={goBack} onApplied={goHome} />;
}
