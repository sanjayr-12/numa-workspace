import { fireEvent, render } from '@testing-library/react-native';

import { ClockDisplay } from '@/components/clock-display';

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({ text: '#ffffff', textSecondary: '#b0b4ba' }),
}));

describe('ClockDisplay', () => {
  it('keeps the clock and date as separate accessible targets', async () => {
    const onPressClock = jest.fn();
    const onPressDate = jest.fn();

    const screen = await render(
      <ClockDisplay
        nativeView={null}
        dateLabel="Monday, 21 December"
        onPressClock={onPressClock}
        onPressDate={onPressDate}
      />
    );

    expect(screen.getByText('Monday, 21 December')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Open clock and alarms'));
    expect(onPressClock).toHaveBeenCalledTimes(1);
    expect(onPressDate).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText('Open calendar, Monday, 21 December'));
    expect(onPressDate).toHaveBeenCalledTimes(1);
    expect(onPressClock).toHaveBeenCalledTimes(1);
  });
});
