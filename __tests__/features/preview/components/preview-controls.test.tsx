import { fireEvent, render } from '@testing-library/react-native';

import { PreviewControls } from '@/features/preview/components/preview-controls';

describe('PreviewControls', () => {
  it('renders external rail controls and triggers each action', async () => {
    const onHome = jest.fn();
    const onApps = jest.fn();
    const onSearch = jest.fn();
    const onOptions = jest.fn();
    const onBack = jest.fn();

    const { getByLabelText, getByText } = await render(
      <PreviewControls
        variant="rail"
        active="apps"
        onHome={onHome}
        onApps={onApps}
        onSearch={onSearch}
        onOptions={onOptions}
        onBack={onBack}
      />
    );

    expect(getByText('ANDROID PREVIEW')).toBeTruthy();
    expect(getByLabelText('Preview All apps').props.accessibilityState).toEqual({
      selected: true,
    });

    await fireEvent.press(getByLabelText('Preview Home'));
    await fireEvent.press(getByLabelText('Preview All apps'));
    await fireEvent.press(getByLabelText('Preview Search'));
    await fireEvent.press(getByLabelText('Preview Options'));
    await fireEvent.press(getByLabelText('Preview Back'));

    expect(onHome).toHaveBeenCalledTimes(1);
    expect(onApps).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onOptions).toHaveBeenCalledTimes(1);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('uses compact labels in the narrow external bar', async () => {
    const { getByText, queryByText } = await render(
      <PreviewControls
        variant="bar"
        active="home"
        onHome={jest.fn()}
        onApps={jest.fn()}
        onSearch={jest.fn()}
        onOptions={jest.fn()}
        onBack={jest.fn()}
      />
    );

    expect(queryByText('ANDROID PREVIEW')).toBeNull();
    expect(getByText('Apps')).toBeTruthy();
  });
});
