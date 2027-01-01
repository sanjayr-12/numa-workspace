import type { useRouter } from 'expo-router';
import { Platform } from 'react-native';

// A browser reload can leave an editor as the only route on the stack.
export function backOrHome(
  router: Pick<ReturnType<typeof useRouter>, 'back' | 'replace' | 'canGoBack'>
) {
  if (Platform.OS === 'web' && !router.canGoBack()) router.replace('/');
  else router.back();
}
