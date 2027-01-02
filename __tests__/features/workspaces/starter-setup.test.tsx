import { fireEvent, render } from '@testing-library/react-native';
import { BackHandler } from 'react-native';

import { StarterSetup } from '@/features/workspaces/components/starter-setup';
import type { LayoutSnapshot } from '@/features/workspaces/repository';
import type { InstalledApp } from '@modules/numa-space/src/WorkspaceLauncher.types';

const mockSetTheme = jest.fn();
const mockApplySetup = jest.fn();
const mockCompleteManualSetup = jest.fn();
const mockOnDone = jest.fn();

const baseApps: InstalledApp[] = [
  {
    packageName: 'com.example.chat',
    activityName: 'Chat.Main',
    label: 'Chat',
    isSystem: false,
    applicationCategory: 'social',
  },
  {
    packageName: 'com.example.mail',
    activityName: 'Mail.Main',
    label: 'Mail',
    isSystem: false,
    applicationCategory: 'social',
  },
  {
    packageName: 'com.example.slack',
    activityName: 'Slack.Main',
    label: 'Slack',
    isSystem: false,
    applicationCategory: 'social',
  },
  {
    packageName: 'com.example.notion',
    activityName: 'Notion.Main',
    label: 'Notion',
    isSystem: false,
    applicationCategory: 'productivity',
  },
  {
    packageName: 'com.example.game',
    activityName: 'Game.Main',
    label: 'Game',
    isSystem: false,
    applicationCategory: 'game',
  },
];

let mockAppsState: {
  apps: InstalledApp[];
  appsByPackage: Map<string, InstalledApp>;
  ready: boolean;
} = {
  apps: baseApps,
  appsByPackage: new Map(baseApps.map((app) => [app.packageName, app])),
  ready: true,
};

jest.mock('@/features/apps/apps-provider', () => ({
  useApps: () => mockAppsState,
}));

jest.mock('@/features/workspaces/workspace-provider', () => ({
  useWorkspaceSettings: () => ({ theme: 'dark' }),
  useWorkspaceActions: () => ({
    setTheme: mockSetTheme,
    applySetup: mockApplySetup,
    completeManualSetup: mockCompleteManualSetup,
  }),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock('expo-image', () => ({
  Image: jest.requireActual('react-native').View,
}));

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({
    text: '#000000',
    textSecondary: '#60646c',
    textTertiary: '#656b73',
    background: '#ffffff',
    backgroundElement: '#f0f0f3',
    backgroundSelected: '#e0e1e6',
    border: '#e8e8ec',
    accent: '#1b68d4',
    onAccent: '#ffffff',
    scrim: 'rgba(0,0,0,0.45)',
  }),
  useWorkspaceIconStyle: () => 'monochrome',
}));

jest.mock('@/hooks/use-keyboard-height', () => ({
  useKeyboardHeight: () => 0,
}));

function setupApplied(): LayoutSnapshot {
  return mockApplySetup.mock.calls[0][0] as LayoutSnapshot;
}

describe('StarterSetup', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAppsState = {
      apps: baseApps,
      appsByPackage: new Map(baseApps.map((app) => [app.packageName, app])),
      ready: true,
    };
    jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('lets manual setup finish without applying or saving a draft layout', async () => {
    const screen = await render(<StarterSetup onDone={mockOnDone} />);

    expect(screen.getByText('Choose a layout')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Midnight theme'));
    expect(mockSetTheme).toHaveBeenCalledWith('midnight');
    await fireEvent.press(screen.getByLabelText('Start from scratch'));
    expect(mockCompleteManualSetup).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText('Create empty Home'));

    expect(mockCompleteManualSetup).toHaveBeenCalledTimes(1);
    expect(mockApplySetup).not.toHaveBeenCalled();
    expect(mockOnDone).toHaveBeenCalledTimes(1);
  });

  it('waits for app readiness and explains when no starter groups match', async () => {
    mockAppsState = {
      apps: [],
      appsByPackage: new Map(),
      ready: false,
    };
    const screen = await render(<StarterSetup onDone={mockOnDone} />);

    expect(screen.getByText('Checking your apps…')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Starter workspaces'));
    expect(screen.queryByText('Review setup')).toBeNull();

    mockAppsState = {
      apps: [
        {
          packageName: 'com.example.photos',
          activityName: 'Photos.Main',
          label: 'Photos',
          isSystem: false,
          applicationCategory: 'image',
        },
      ],
      appsByPackage: new Map<string, InstalledApp>([
        [
          'com.example.photos',
          {
            packageName: 'com.example.photos',
            activityName: 'Photos.Main',
            label: 'Photos',
            isSystem: false,
            applicationCategory: 'image',
          },
        ],
      ]),
      ready: true,
    };
    await screen.rerender(<StarterSetup onDone={mockOnDone} />);

    expect(screen.getByText('No matches found. Start from scratch instead.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Starter workspaces'));
    expect(screen.queryByText('Review setup')).toBeNull();
    expect(mockApplySetup).not.toHaveBeenCalled();
  });

  it('shows one compact cards review and applies it exactly once', async () => {
    const screen = await render(<StarterSetup onDone={mockOnDone} />);

    await fireEvent.press(screen.getByLabelText('Review workspaces'));

    expect(screen.getByText('Review setup')).toBeTruthy();
    expect(screen.getByText(/Nothing is saved until you create your Home/)).toBeTruthy();
    expect(screen.getAllByText('Social').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Work').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Entertainment').length).toBeGreaterThan(0);
    expect(screen.getByText('3 apps · Chat, Mail, Slack')).toBeTruthy();
    expect(screen.getByText('1 app · Notion')).toBeTruthy();
    expect(screen.getByText('1 app · Game')).toBeTruthy();
    expect(screen.queryAllByText('Workspace app')).toHaveLength(0);
    expect(screen.queryAllByText('Workspace apps')).toHaveLength(0);
    expect(screen.queryByText('Remove workspace')).toBeNull();
    expect(mockApplySetup).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText('Create my Home'));
    await fireEvent.press(screen.getByLabelText('Create my Home'));

    expect(mockApplySetup).toHaveBeenCalledTimes(1);
    expect(mockOnDone).toHaveBeenCalledTimes(1);
    expect(setupApplied().homeApps).toEqual([]);
    expect(setupApplied().workspaces.map((workspace) => workspace.name)).toEqual([
      'Social',
      'Work',
      'Entertainment',
    ]);
  });

  it('keeps workspace and app edits local until the final apply', async () => {
    const screen = await render(<StarterSetup onDone={mockOnDone} />);
    await fireEvent.press(screen.getByLabelText('Review workspaces'));

    await fireEvent.press(screen.getByLabelText('Edit Social, 3 apps'));
    expect(screen.getByText('Edit workspace')).toBeTruthy();
    expect(screen.getByText('Remove workspace')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Workspace name'), 'Friends');
    await fireEvent.press(screen.getByLabelText('Choose apps, 3 selected'));
    expect(screen.getByText('Friends')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Slack'));
    await fireEvent.press(screen.getByLabelText('Notion'));
    await fireEvent.press(screen.getByLabelText('Save selection, 3 apps'));

    expect(screen.getByLabelText('Choose apps, 3 selected')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Save workspace'));

    expect(screen.getByText('Friends')).toBeTruthy();
    expect(screen.getByText('3 apps · Chat, Mail, Notion')).toBeTruthy();
    expect(screen.queryByText('Remove workspace')).toBeNull();
    expect(mockApplySetup).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText('Create my Home'));
    const social = setupApplied().workspaces.find((workspace) => workspace.id === 'starter-social');
    expect(social).toMatchObject({
      name: 'Friends',
      icon: 'message',
      appPackages: ['com.example.chat', 'com.example.mail', 'com.example.notion'],
    });
  });

  it('edits Home apps and adds a workspace in the preview', async () => {
    const screen = await render(<StarterSetup onDone={mockOnDone} />);
    await fireEvent.press(screen.getByLabelText('Review workspaces'));

    await fireEvent.press(screen.getByLabelText('Edit Home apps, 0 selected'));
    expect(screen.getByText('Home apps')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Chat'));
    await fireEvent.press(screen.getByLabelText('Save selection, 1 apps'));
    expect(screen.getByText('1 app · Chat')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Add workspace'));
    expect(screen.getByText('New workspace')).toBeTruthy();
    expect(screen.queryByText('Remove workspace')).toBeNull();
    expect(screen.getByLabelText('Save workspace').props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByLabelText('Workspace name'), 'Personal');
    await fireEvent.press(screen.getByLabelText('Save workspace'));
    expect(screen.getByText('Personal')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Create my Home'));
    expect(setupApplied().homeApps).toEqual(['com.example.chat']);
    expect(setupApplied().workspaces.some((workspace) => workspace.name === 'Personal')).toBe(true);
  });

  it('removes workspaces from their editor and disables applying an empty review', async () => {
    const screen = await render(<StarterSetup onDone={mockOnDone} />);
    await fireEvent.press(screen.getByLabelText('Review workspaces'));

    for (const [label, name] of [
      ['Edit Social, 3 apps', 'Social'],
      ['Edit Work, 1 app', 'Work'],
      ['Edit Entertainment, 1 app', 'Entertainment'],
    ] as const) {
      await fireEvent.press(screen.getByLabelText(label));
      await fireEvent.press(screen.getByLabelText(`Remove ${name}`));
      expect(screen.getByText('Review setup')).toBeTruthy();
    }

    expect(screen.getByText(/Add an app or workspace to continue/)).toBeTruthy();
    expect(screen.getByLabelText('Create my Home').props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByLabelText('Create my Home'));
    expect(mockApplySetup).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText('Back to choices'));
    expect(screen.getByLabelText('Review workspaces')).toBeTruthy();
    expect(mockApplySetup).not.toHaveBeenCalled();
  });
});
