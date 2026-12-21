import type { EndlessTier } from '../engine/generator';
import type { RuleKind } from '../engine/types';
import { RULE_META } from '../render/theme';
import { formatDuration } from '../utils/time';

function rulesToEmoji(rules: readonly RuleKind[]): string {
  if (rules.length === 0) return '⬜';
  if (rules.length >= 2) return '⚡';
  return RULE_META[rules[0]].emoji;
}

export function formatTimelineStrip(timeline: readonly RuleKind[][]): string {
  return `${timeline.map(rulesToEmoji).join('')}🟩`;
}

export function formatShareCard(
  dailyNum: number,
  moves: number,
  par: number,
  timeline: readonly RuleKind[][],
  timeMs?: number | null,
): string {
  const numStr = String(dailyNum).padStart(3, '0');
  const star = moves <= par ? ' ★' : '';
  const timePart =
    typeof timeMs === 'number' && Number.isFinite(timeMs) && timeMs >= 0
      ? ` • ${formatDuration(timeMs, { tenths: true })}`
      : '';
  const strip = formatTimelineStrip(timeline);
  return `Rule-Shift #${numStr} • ${moves}/${par}${star}${timePart}\n${strip}`;
}

export interface BoardShareOptions {
  mode: 'daily' | 'campaign' | 'endless' | 'lesson';
  title: string;
  dailyNum?: number;
  tier?: EndlessTier;
  moves: number;
  par: number;
  timeline: readonly RuleKind[][];
  timeMs?: number | null;
}

export function formatBoardShareCard(opts: BoardShareOptions): string {
  if (opts.mode === 'daily' && typeof opts.dailyNum === 'number') {
    return formatShareCard(opts.dailyNum, opts.moves, opts.par, opts.timeline, opts.timeMs);
  }
  const star = opts.moves <= opts.par ? ' ★' : '';
  const timePart =
    typeof opts.timeMs === 'number' && Number.isFinite(opts.timeMs) && opts.timeMs >= 0
      ? ` • ${formatDuration(opts.timeMs, { tenths: true })}`
      : '';
  const label = opts.mode === 'endless' ? `Endless ${opts.tier ?? '2R'}` : opts.title;
  const strip = formatTimelineStrip(opts.timeline);
  return `Rule-Shift • ${label} • ${opts.moves}/${opts.par}${star}${timePart}\n${strip}`;
}
