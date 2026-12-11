import { requireNativeView } from 'expo';
import type { ComponentType } from 'react';

import type { WorkspaceClockViewProps } from './WorkspaceLauncher.types';
import WorkspaceLauncherModule from './WorkspaceLauncherModule';

// Guard against Expo Go where the local Kotlin view manager is absent.
const WorkspaceClockView: ComponentType<WorkspaceClockViewProps> | null =
  WorkspaceLauncherModule !== null
    ? requireNativeView<WorkspaceClockViewProps>('WorkspaceLauncher', 'WorkspaceClockView')
    : null;

export default WorkspaceClockView;
