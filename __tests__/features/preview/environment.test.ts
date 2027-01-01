let mockExpoGo = false;
let mockNative = false;
jest.mock('expo', () => ({ isRunningInExpoGo: () => mockExpoGo }));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { executionEnvironment: 'standalone' },
  ExecutionEnvironment: { StoreClient: 'storeClient' },
}));
jest.mock('@modules/numa-space/src/WorkspaceLauncherModule', () => ({
  __esModule: true,
  default: mockNative ? {} : null,
}));

it.each([
  [true, false, true],
  [true, true, false],
  [false, false, false],
  [false, true, false],
])('selects preview for Expo Go=%s and native module=%s', (expoGo, native, expected) => {
  mockExpoGo = expoGo;
  mockNative = native;
  jest.isolateModules(() => {
    const { isDemoMode } = jest.requireActual<typeof import('@/features/preview/environment')>(
      '@/features/preview/environment'
    );
    expect(isDemoMode).toBe(expected);
  });
});
