import { nativeApplicationVersion } from 'expo-application';
import Constants, { ExecutionEnvironment } from 'expo-constants';

export const UNKNOWN_APP_VERSION = 'Unknown';

export function resolveAppVersion(
  configuredVersion: string | null | undefined,
  nativeVersion: string | null | undefined,
  allowNativeFallback: boolean
): string {
  const configured = configuredVersion?.trim();
  if (configured) {
    return configured;
  }

  if (allowNativeFallback) {
    const installed = nativeVersion?.trim();
    if (installed) {
      return installed;
    }
  }

  return UNKNOWN_APP_VERSION;
}

export function getAppVersion(): string {
  return resolveAppVersion(
    Constants.expoConfig?.version,
    nativeApplicationVersion,
    Constants.executionEnvironment !== ExecutionEnvironment.StoreClient
  );
}
