import { createContext, useContext } from 'react';

import { Colors, type ThemeName, type WorkspaceIconStyle } from '@/constants/theme';

export const PaletteContext = createContext<ThemeName>('dark');
export const WorkspaceIconStyleContext = createContext<WorkspaceIconStyle>('monochrome');

export function useTheme() {
  return Colors[useContext(PaletteContext)];
}

export function useWorkspaceIconStyle() {
  return useContext(WorkspaceIconStyleContext);
}
