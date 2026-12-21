import { describe, expect, it } from 'vitest';
import { getThemePalette, resolveTheme, RULE_META } from '../theme';

describe('theme', () => {
  it('resolves auto mode from system preference', () => {
    expect(resolveTheme('auto', true)).toBe('dark');
    expect(resolveTheme('auto', false)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('light', true)).toBe('light');
  });

  it('provides distinct Cyber Arcade palettes and all 4 rule metadata entries', () => {
    const dark = getThemePalette('dark');
    const light = getThemePalette('light');
    expect(dark.boardBg).not.toBe(light.boardBg);
    expect(dark.tileBg).toBe('#161b40');
    expect(light.tileBg).toBe('#ffffff');
    expect(Object.keys(RULE_META)).toEqual(['WRAP', 'PHASE', 'SLIDE', 'SPLIT']);
  });
});
