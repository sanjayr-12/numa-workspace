import type { ImageSource } from 'expo-image';

export const UI_ICONS = {
  arrowLeft: require('@/assets/icons/arrow-left.png') as ImageSource,
  bolt: require('@/assets/icons/bolt.png') as ImageSource,
  check: require('@/assets/workspace-icons/check.png') as ImageSource,
  plus: require('@/assets/icons/plus.png') as ImageSource,
  moreVertical: require('@/assets/icons/more-vertical.png') as ImageSource,
  sort: require('@/assets/icons/sort.png') as ImageSource,
} as const;
