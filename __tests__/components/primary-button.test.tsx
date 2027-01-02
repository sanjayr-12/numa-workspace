import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { Colors, type ThemeName } from '@/constants/theme';
import { PaletteContext } from '@/hooks/use-theme';

describe('PrimaryButton', () => {
  it.each<ThemeName>(['dark', 'light', 'midnight'])(
    'uses neutral contrasting colors for the %s palette',
    async (theme) => {
      const screen = await render(
        <PaletteContext.Provider value={theme}>
          <PrimaryButton label="Continue" />
        </PaletteContext.Provider>
      );

      expect(StyleSheet.flatten(screen.getByRole('button').props.style).backgroundColor).toBe(
        Colors[theme].text
      );
      expect(StyleSheet.flatten(screen.getByText('Continue').props.style).color).toBe(
        Colors[theme].background
      );
    }
  );
});
