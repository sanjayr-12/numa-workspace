import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#000000',
    background: '#ffffff',
    backgroundElement: '#F0F0F3',
    backgroundSelected: '#E0E1E6',
    textSecondary: '#60646C',
    textTertiary: '#656B73',
    border: '#E8E8EC',
    accent: '#1B68D4',
    onAccent: '#FFFFFF',
    scrim: 'rgba(0,0,0,0.45)',
  },
  midnight: {
    text: '#E1E2EB',
    background: '#101319',
    backgroundElement: '#1D2026',
    backgroundSelected: '#32353B',
    textSecondary: '#C6C5D5',
    textTertiary: '#A6A5B5',
    border: '#454653',
    accent: '#BDC2FF',
    onAccent: '#131E8C',
    scrim: 'rgba(0,0,0,0.6)',
  },
  dark: {
    text: '#ffffff',
    background: '#000000',
    backgroundElement: '#212225',
    backgroundSelected: '#2E3135',
    textSecondary: '#B0B4BA',
    textTertiary: '#8C9199',
    border: '#26282C',
    accent: '#2D72D9',
    onAccent: '#FFFFFF',
    scrim: 'rgba(0,0,0,0.6)',
  },
} as const;

export type ThemeName = keyof typeof Colors;
export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;
export type WorkspaceIconStyle = 'monochrome' | 'accent';

export const Fonts = {
  regular: 'OpenSans-Regular',
  medium: 'OpenSans-Medium',
  semiBold: 'OpenSans-SemiBold',
  bold: 'OpenSans-Bold',
  mono: Platform.select({ ios: 'ui-monospace', default: 'monospace' }) ?? 'monospace',
} as const;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;

export const Control = {
  minHeight: 52,
} as const;
export const PreviewSize = { width: 400, height: 844 } as const;
export const PreviewShell = {
  statusBarHeight: 34,
  navBarHeight: 24,
  bezel: 10,
  outerRadius: 42,
  screenRadius: 32,
  cameraSize: 12,
  signalBarWidth: 3,
  batteryWidth: 20,
  batteryHeight: 10,
  sideButtonWidth: 3,
  volumeButtonTop: 172,
  volumeButtonHeight: 84,
  powerButtonTop: 280,
  powerButtonHeight: 48,
  railWidth: 212,
  desktopBreakpoint: 700,
  narrowBreakpoint: 440,
  gesturePillWidth: 112,
  gesturePillHeight: 4,
  stagePadding: 24,
  controlHeight: 44,
} as const;
export const MaxContentWidth = 800;

export const Grid = {
  listIconSize: 28,
  skeletonLabelWidth: 120,
  skeletonLabelHeight: 14,
  headerIconSize: 22,
  clockHeight: 44,
  clockFontSize: 32,
  folderIconSize: 22,
  pickerIconSize: 20,
  pickerOptionSize: 48,
  batteryIconSize: 16,
  folderTileMinWidth: 132,
  folderTileMinHeight: 88,
  rowChevronSize: 16,
} as const;

export const ScrollbarMetrics = {
  trackWidth: 4,
  touchWidth: 44,
  minThumbHeight: 36,
  insetRight: 4,
  insetVertical: 8,
  overflowEpsilon: 8,
} as const;

export const Radii = {
  small: 8,
  medium: 12,
  large: 16,
  panel: 24,
  pill: 999,
} as const;
