import { Platform, TurboModuleRegistry } from 'react-native';

import { ensureGestureHandlerModule } from '@/hooks/ensure-gesture-handler';

describe('ensureGestureHandlerModule', () => {
  let getEnforcing: jest.SpiedFunction<typeof TurboModuleRegistry.getEnforcing>;

  beforeEach(() => {
    getEnforcing = jest
      .spyOn(TurboModuleRegistry, 'getEnforcing')
      .mockReturnValue({} as ReturnType<typeof TurboModuleRegistry.getEnforcing>);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('forces the gesture handler TurboModule to load on Android', () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    getEnforcing.mockClear();

    ensureGestureHandlerModule();

    expect(getEnforcing).toHaveBeenCalledTimes(1);
    expect(getEnforcing).toHaveBeenCalledWith('RNGestureHandlerModule');
  });

  it.each(['ios', 'web'] as const)('does nothing on %s', (platform) => {
    jest.replaceProperty(Platform, 'OS', platform);
    getEnforcing.mockClear();

    ensureGestureHandlerModule();

    expect(getEnforcing).not.toHaveBeenCalled();
  });
});
