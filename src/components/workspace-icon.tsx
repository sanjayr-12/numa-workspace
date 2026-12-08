import { Image } from 'expo-image';
import { memo } from 'react';

import { getWorkspaceIconOption, type WorkspaceIconId } from '@/constants/workspace-icons';
import { useTheme } from '@/hooks/use-theme';

type WorkspaceIconProps = {
  icon?: WorkspaceIconId | null;
  size: number;
  muted?: boolean;
};

export const WorkspaceIcon = memo(function WorkspaceIcon({
  icon,
  size,
  muted,
}: WorkspaceIconProps) {
  const theme = useTheme();
  const option = getWorkspaceIconOption(icon);

  return (
    <Image
      source={option.source}
      style={{ width: size, height: size }}
      tintColor={muted ? theme.textSecondary : theme.text}
      contentFit="contain"
      transition={0}
    />
  );
});
