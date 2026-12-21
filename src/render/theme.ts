export type ThemeMode = 'dark' | 'light' | 'auto';
export type ResolvedTheme = 'dark' | 'light';
export type RuleId = 'WRAP' | 'PHASE' | 'SLIDE' | 'SPLIT';

export interface ThemePalette {
  boardBg: string;
  tileBg: string;
  tileBorder: string;
  wallBg: string;
  wallStroke: string;
  wallHatch: string;
  gateFillLocked: string;
  gateStrokeLocked: string;
  gateFillOpen: string;
  gateStrokeOpen: string;
  socketBg: string;
  socketStroke: string;
  socketText: string;
  goalFill: string;
  goalStroke: string;
  goalText: string;
  heroFill: string;
  heroStroke: string;
  twinStroke: string;
  twinFill: string;
  wrapFrame: string;
  iceSheen: string;
  chipIdleBg: string;
  chipIdleBorder: string;
  chipIdleText: string;
  cueRing: string;
}

export interface RuleMeta {
  id: RuleId;
  label: string;
  shortLabel: string;
  symbol: string;
  emoji: string;
  colorDark: string;
  colorLight: string;
  description: string;
}

export const RULE_META: Record<RuleId, RuleMeta> = {
  WRAP: {
    id: 'WRAP',
    label: 'WRAP',
    shortLabel: 'WRAP',
    symbol: '⇄',
    emoji: '🟦',
    colorDark: '#22d3ee',
    colorLight: '#0284c7',
    description: 'Board edges loop to the opposite side.',
  },
  PHASE: {
    id: 'PHASE',
    label: 'PHASE',
    shortLabel: 'PHSE',
    symbol: '◇',
    emoji: '🟪',
    colorDark: '#a78bfa',
    colorLight: '#7c3aed',
    description: 'Violet gate barriers become passable.',
  },
  SLIDE: {
    id: 'SLIDE',
    label: 'SLIDE',
    shortLabel: 'SLID',
    symbol: '»',
    emoji: '🟨',
    colorDark: '#f59e0b',
    colorLight: '#d97706',
    description: 'Movement glides on ice until blocked.',
  },
  SPLIT: {
    id: 'SPLIT',
    label: 'SPLIT',
    shortLabel: 'SPLT',
    symbol: '❖',
    emoji: '🩷',
    colorDark: '#ec4899',
    colorLight: '#db2777',
    description: 'Spawns a mirrored Ghost Twin moving in sync.',
  },
};

const DARK_PALETTE: ThemePalette = {
  boardBg: '#090c20',
  tileBg: '#161b40',
  tileBorder: 'rgba(165, 180, 252, 0.12)',
  wallBg: '#2d3561',
  wallStroke: 'rgba(199, 210, 254, 0.25)',
  wallHatch: 'rgba(255, 255, 255, 0.08)',
  gateFillLocked: 'rgba(139, 92, 246, 0.34)',
  gateStrokeLocked: '#a78bfa',
  gateFillOpen: 'rgba(139, 92, 246, 0.08)',
  gateStrokeOpen: 'rgba(167, 139, 250, 0.38)',
  socketBg: 'rgba(167, 139, 250, 0.14)',
  socketStroke: '#a78bfa',
  socketText: 'rgba(221, 214, 254, 0.85)',
  goalFill: 'rgba(16, 185, 129, 0.2)',
  goalStroke: '#10b981',
  goalText: '#6ee7b7',
  heroFill: '#f97316',
  heroStroke: '#ffedd5',
  twinStroke: '#f472b6',
  twinFill: 'rgba(236, 72, 153, 0.24)',
  wrapFrame: '#22d3ee',
  iceSheen: 'rgba(245, 158, 11, 0.14)',
  chipIdleBg: '#1f2654',
  chipIdleBorder: 'rgba(226, 232, 240, 0.42)',
  chipIdleText: '#f8fafc',
  cueRing: '#22d3ee',
};

const LIGHT_PALETTE: ThemePalette = {
  boardBg: '#dde6fc',
  tileBg: '#ffffff',
  tileBorder: 'rgba(99, 102, 241, 0.18)',
  wallBg: '#cbd5e1',
  wallStroke: 'rgba(51, 65, 85, 0.35)',
  wallHatch: 'rgba(30, 41, 59, 0.09)',
  gateFillLocked: 'rgba(124, 58, 237, 0.24)',
  gateStrokeLocked: '#7c3aed',
  gateFillOpen: 'rgba(124, 58, 237, 0.06)',
  gateStrokeOpen: 'rgba(124, 58, 237, 0.35)',
  socketBg: 'rgba(124, 58, 237, 0.1)',
  socketStroke: '#7c3aed',
  socketText: '#5b21b6',
  goalFill: 'rgba(5, 150, 105, 0.16)',
  goalStroke: '#059669',
  goalText: '#047857',
  heroFill: '#ea580c',
  heroStroke: '#7c2d12',
  twinStroke: '#db2777',
  twinFill: 'rgba(219, 39, 119, 0.18)',
  wrapFrame: '#0284c7',
  iceSheen: 'rgba(217, 119, 6, 0.12)',
  chipIdleBg: '#e2e8f0',
  chipIdleBorder: 'rgba(30, 27, 75, 0.32)',
  chipIdleText: '#1e1b4b',
  cueRing: '#0284c7',
};

export function resolveTheme(mode: ThemeMode, systemPrefersDark: boolean): ResolvedTheme {
  if (mode === 'auto') return systemPrefersDark ? 'dark' : 'light';
  return mode;
}

export function getThemePalette(theme: ResolvedTheme): ThemePalette {
  return theme === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
}

export function applyThemeToDocument(theme: ResolvedTheme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme === 'light' ? '#eef3ff' : '#070816');
  }
}
