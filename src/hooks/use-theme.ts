import { createContext, useContext } from 'react';

import { Colors, type ThemeName } from '@/constants/theme';

export const PaletteContext = createContext<ThemeName>('dark');

export function useTheme() {
  return Colors[useContext(PaletteContext)];
}
