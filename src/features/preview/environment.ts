import { isRunningInExpoGo } from 'expo';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import WorkspaceLauncherModule from '@modules/numa-space/src/WorkspaceLauncherModule';

const isExpoGoClient =
  isRunningInExpoGo() || Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

export const isDemoMode = __DEV__ && isExpoGoClient && WorkspaceLauncherModule == null;
