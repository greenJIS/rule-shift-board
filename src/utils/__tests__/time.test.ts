import { describe, expect, it } from 'vitest';
import { formatDuration } from '../time';

describe('formatDuration', () => {
  it('formats standard MM:SS and H:MM:SS durations', () => {
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(9400)).toBe('00:09');
    expect(formatDuration(65000)).toBe('01:05');
    expect(formatDuration(3661000)).toBe('1:01:01');
  });

  it('formats tenths precision cleanly and guards invalid input', () => {
    expect(formatDuration(0, { tenths: true })).toBe('00:00.0');
    expect(formatDuration(14380, { tenths: true })).toBe('00:14.3');
    expect(formatDuration(3661200, { tenths: true })).toBe('1:01:01.2');
    expect(formatDuration(-50, { tenths: true })).toBe('00:00.0');
    expect(formatDuration(Number.NaN)).toBe('00:00');
  });
});
