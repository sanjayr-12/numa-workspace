import { StyleSheet } from 'react-native';
import { render } from '@testing-library/react-native';

import { ChallengeGate } from '@/features/challenge/components/challenge-gate';
import { ChallengeModal } from '@/features/challenge/components/challenge-modal';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({
    text: '#ffffff',
    textSecondary: '#b0b4ba',
    textTertiary: '#8c9199',
    background: '#000000',
    backgroundElement: '#212225',
    backgroundSelected: '#2e3135',
    border: '#26282c',
    accent: '#2d72d9',
    onAccent: '#ffffff',
  }),
}));

jest.mock('@/hooks/use-keyboard-height', () => ({
  useKeyboardHeight: () => 0,
}));

describe('challenge answer inputs', () => {
  it('can shrink beside the gate submit button', async () => {
    const screen = await render(<ChallengeGate onSolved={jest.fn()} />);
    const input = screen.getByLabelText('Answer the question');
    expect(StyleSheet.flatten(input.props.style)).toMatchObject({ flex: 1, minWidth: 0 });
  });

  it('can shrink beside the modal submit button', async () => {
    const screen = await render(<ChallengeModal onSolved={jest.fn()} onClose={jest.fn()} />);
    const input = screen.getByLabelText('Answer the question');
    expect(StyleSheet.flatten(input.props.style)).toMatchObject({ flex: 1, minWidth: 0 });
  });
});
