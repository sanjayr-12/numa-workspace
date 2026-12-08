import type { ImageSource } from 'expo-image';

export type WorkspaceIconId =
  | 'folder'
  | 'briefcase'
  | 'code'
  | 'book'
  | 'check'
  | 'compass'
  | 'clock'
  | 'terminal'
  | 'message'
  | 'music'
  | 'camera'
  | 'heart'
  | 'wallet'
  | 'globe'
  | 'bolt'
  | 'star';

export type WorkspaceIconOption = {
  id: WorkspaceIconId;
  label: string;
  source: ImageSource;
};

export const DEFAULT_WORKSPACE_ICON: WorkspaceIconId = 'folder';

export const WORKSPACE_ICONS: readonly WorkspaceIconOption[] = [
  { id: 'folder', label: 'Folder', source: require('@/assets/workspace-icons/folder.png') },
  {
    id: 'briefcase',
    label: 'Work',
    source: require('@/assets/workspace-icons/briefcase.png'),
  },
  { id: 'check', label: 'Tasks', source: require('@/assets/workspace-icons/check.png') },
  { id: 'code', label: 'Code', source: require('@/assets/workspace-icons/code.png') },
  { id: 'terminal', label: 'Terminal', source: require('@/assets/workspace-icons/terminal.png') },
  { id: 'book', label: 'Reading', source: require('@/assets/workspace-icons/book.png') },
  { id: 'clock', label: 'Focus', source: require('@/assets/workspace-icons/clock.png') },
  { id: 'compass', label: 'Explore', source: require('@/assets/workspace-icons/compass.png') },
  { id: 'message', label: 'Messages', source: require('@/assets/workspace-icons/message.png') },
  { id: 'music', label: 'Audio', source: require('@/assets/workspace-icons/music.png') },
  { id: 'camera', label: 'Media', source: require('@/assets/workspace-icons/camera.png') },
  { id: 'heart', label: 'Personal', source: require('@/assets/workspace-icons/heart.png') },
  { id: 'wallet', label: 'Finance', source: require('@/assets/workspace-icons/wallet.png') },
  { id: 'globe', label: 'Web', source: require('@/assets/workspace-icons/globe.png') },
  { id: 'bolt', label: 'Tools', source: require('@/assets/workspace-icons/bolt.png') },
  { id: 'star', label: 'Starred', source: require('@/assets/workspace-icons/star.png') },
];

const ICON_MAP = new Map<WorkspaceIconId, WorkspaceIconOption>(
  WORKSPACE_ICONS.map((option) => [option.id, option])
);

export function isWorkspaceIconId(value: unknown): value is WorkspaceIconId {
  return typeof value === 'string' && ICON_MAP.has(value as WorkspaceIconId);
}

export function getWorkspaceIconOption(id?: WorkspaceIconId | null): WorkspaceIconOption {
  if (id) {
    const match = ICON_MAP.get(id);
    if (match) {
      return match;
    }
  }
  return WORKSPACE_ICONS[0];
}
