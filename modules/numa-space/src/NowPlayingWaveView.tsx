import { requireNativeView } from 'expo';
import type { ComponentType } from 'react';

import type { NowPlayingWaveViewProps } from './WorkspaceLauncher.types';
import WorkspaceLauncherModule from './WorkspaceLauncherModule';

const NowPlayingWaveView: ComponentType<NowPlayingWaveViewProps> | null =
  WorkspaceLauncherModule !== null
    ? requireNativeView<NowPlayingWaveViewProps>('WorkspaceLauncher', 'NowPlayingWaveView')
    : null;

export default NowPlayingWaveView;
