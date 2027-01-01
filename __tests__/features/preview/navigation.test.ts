import { Platform } from 'react-native';
import { backOrHome } from '@/features/preview/navigation';

afterEach(() => {
  jest.restoreAllMocks();
});

it.each([true, false])('handles a browser route with history=%s', (history) => {
  jest.replaceProperty(Platform, 'OS', 'web');
  const router = { back: jest.fn(), replace: jest.fn(), canGoBack: () => history };
  backOrHome(router);
  if (history) {
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.replace).not.toHaveBeenCalled();
  } else {
    expect(router.replace).toHaveBeenCalledWith('/');
    expect(router.back).not.toHaveBeenCalled();
  }
});
