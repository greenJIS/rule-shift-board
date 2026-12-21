import { describe, expect, it } from 'vitest';
import { formatBoardShareCard, formatShareCard } from '../shareCard';

describe('shareCard', () => {
  it('formats spoiler-free Wordle-style daily summary with rule emojis', () => {
    const text = formatShareCard(1, 5, 5, [
      [],
      ['WRAP'],
      ['PHASE'],
      ['WRAP', 'SLIDE'],
      ['SPLIT'],
    ]);
    expect(text).toContain('Rule-Shift #001 • 5/5 ★');
    expect(text).toContain('⬜🟦🟪⚡🩷🟩');
  });

  it('handles off-par solves without par star', () => {
    const text = formatShareCard(12, 9, 7, [['SLIDE'], ['PHASE']]);
    expect(text).toContain('Rule-Shift #012 • 9/7');
    expect(text).not.toContain('★');
    expect(text).toContain('🟨🟪🟩');
  });

  it('includes formatted solve time when timeMs is supplied', () => {
    const text = formatShareCard(7, 5, 5, [['WRAP']], 14350);
    expect(text).toContain('Rule-Shift #007 • 5/5 ★ • 00:14.3');
  });

  it('formats campaign and endless share cards uniformly', () => {
    const camp = formatBoardShareCard({
      mode: 'campaign',
      title: 'First Fold',
      moves: 5,
      par: 5,
      timeline: [['WRAP']],
      timeMs: 2500,
    });
    expect(camp).toBe('Rule-Shift • First Fold • 5/5 ★ • 00:02.5\n🟦🟩');

    const endless = formatBoardShareCard({
      mode: 'endless',
      title: 'Endless 2R',
      tier: '2R',
      moves: 8,
      par: 7,
      timeline: [['SLIDE'], ['PHASE']],
      timeMs: 11200,
    });
    expect(endless).toBe('Rule-Shift • Endless 2R • 8/7 • 00:11.2\n🟨🟪🟩');
  });
});
