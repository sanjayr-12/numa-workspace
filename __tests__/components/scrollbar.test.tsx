import { render } from '@testing-library/react-native';
import { Animated, StyleSheet } from 'react-native';

import { Scrollbar } from '@/components/scrollbar';
import { ScrollbarMetrics } from '@/constants/theme';

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({
    border: '#e8e8ec',
    textSecondary: '#60646c',
    textTertiary: '#656b73',
  }),
}));

async function renderScrollbar(viewportHeight = 400, contentHeight = 1200) {
  return render(
    <Scrollbar
      viewportHeight={viewportHeight}
      contentHeight={contentHeight}
      scrollY={new Animated.Value(0)}
      onScrollToOffset={jest.fn()}
    />
  );
}

describe('Scrollbar', () => {
  it('renders a 44dp right-aligned touch area with a 4dp track and no incomplete adjustable role', async () => {
    const screen = await renderScrollbar();
    const touchArea = screen.getByLabelText('Scroll bar');
    const touchStyle = StyleSheet.flatten(touchArea.props.style);

    expect(touchArea.props.accessibilityRole).toBeUndefined();
    expect(screen.queryByRole('adjustable')).toBeNull();
    expect(touchStyle).toMatchObject({
      width: ScrollbarMetrics.touchWidth,
      right: ScrollbarMetrics.insetRight,
      alignItems: 'flex-end',
    });
    expect(ScrollbarMetrics.touchWidth).toBe(44);
  });

  it('does not render when content does not overflow', async () => {
    const screen = await renderScrollbar(400, 400);

    expect(screen.queryByLabelText('Scroll bar')).toBeNull();
  });
});
