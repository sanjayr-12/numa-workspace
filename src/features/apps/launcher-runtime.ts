import { isDemoMode } from '@/features/preview/environment';
import WorkspaceClockView from '@modules/numa-space/src/WorkspaceClockView';
import WorkspaceLauncherModule from '@modules/numa-space/src/WorkspaceLauncherModule';
import { createDemoLauncherModule } from '@/features/preview/simulator';

export const launcherModule = isDemoMode ? createDemoLauncherModule() : WorkspaceLauncherModule;
export const NativeClockView = isDemoMode ? null : WorkspaceClockView;
