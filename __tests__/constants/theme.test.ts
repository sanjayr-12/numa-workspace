import { Colors, ScrollbarMetrics } from '@/constants/theme';

function relativeLuminance(hex: string): number {
  const normalized = hex.replace('#', '');
  const channels = [0, 2, 4].map(
    (offset) => Number.parseInt(normalized.slice(offset, offset + 2), 16) / 255
  );
  const linear = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4)
  );
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(foreground: string, background: string): number {
  const foregroundLuminance = relativeLuminance(foreground);
  const backgroundLuminance = relativeLuminance(background);
  return (
    (Math.max(foregroundLuminance, backgroundLuminance) + 0.05) /
    (Math.min(foregroundLuminance, backgroundLuminance) + 0.05)
  );
}

describe('theme contrast and touch targets', () => {
  it.each(['light', 'dark', 'midnight'] as const)(
    'meets WCAG AA text contrast for tertiary and accent labels in %s mode',
    (scheme) => {
      const colors = Colors[scheme];

      expect(contrastRatio(colors.textTertiary, colors.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(colors.textTertiary, colors.backgroundElement)).toBeGreaterThanOrEqual(
        4.5
      );
      expect(contrastRatio(colors.onAccent, colors.accent)).toBeGreaterThanOrEqual(4.5);
    }
  );

  it.each(['light', 'dark', 'midnight'] as const)(
    'keeps accent icons and borders above 3:1 on non-text surfaces in %s mode',
    (scheme) => {
      const colors = Colors[scheme];

      expect(contrastRatio(colors.accent, colors.background)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(colors.accent, colors.backgroundElement)).toBeGreaterThanOrEqual(3);
    }
  );

  it('gives the scrollbar a 44dp touch width with a separate visual track width', () => {
    expect(ScrollbarMetrics.touchWidth).toBeGreaterThanOrEqual(44);
    expect(ScrollbarMetrics.trackWidth).toBe(4);
  });
});
