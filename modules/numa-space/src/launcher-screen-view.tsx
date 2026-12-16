import { requireNativeView } from 'expo';
import { View, type ViewProps } from 'react-native';

import WorkspaceLauncherModule from './WorkspaceLauncherModule';

export const LauncherScreenView =
  WorkspaceLauncherModule !== null
    ? requireNativeView<ViewProps>('WorkspaceLauncher', 'LauncherScreenView')
    : View;
