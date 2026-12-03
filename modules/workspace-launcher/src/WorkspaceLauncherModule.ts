import { requireOptionalNativeModule } from 'expo';

import { WorkspaceLauncherNativeModule } from './WorkspaceLauncher.types';

// Optional on purpose: Expo Go and web builds contain no Kotlin module. Resolving this at
// module scope with requireNativeModule would throw while the import graph is still loading,
// which takes down every route that imports it.
const WorkspaceLauncherModule = requireOptionalNativeModule<WorkspaceLauncherNativeModule>(
  'WorkspaceLauncher'
);

export default WorkspaceLauncherModule;
