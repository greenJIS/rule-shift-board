import type { RuleKind } from '../engine/types';
import { RULE_META, type ResolvedTheme } from '../render/theme';
import { formatDuration } from '../utils/time';

export const SHARE_CARD_WIDTH = 900;
export const SHARE_CARD_HEIGHT = 1100;

export interface ShareImagePayload {
  mode: 'daily' | 'campaign' | 'endless' | 'lesson';
  modeLabel: string;
  boardName: string;
  moves: number;
  par: number;
  timeMs: number;
  stars: number;
  timeline: RuleKind[][];
}

interface CardColors {
  bgTop: string;
  bgBottom: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  borderStrong: string;
  text: string;
  muted: string;
  accent: string;
  violet: string;
  amber: string;
  emerald: string;
  isDark: boolean;
}

function getCardColors(theme: ResolvedTheme): CardColors {
  if (theme === 'dark') {
    return {
      bgTop: '#101538',
      bgBottom: '#060713',
      surface: 'rgba(17, 23, 56, 0.88)',
      surfaceAlt: 'rgba(255, 255, 255, 0.05)',
      border: 'rgba(165, 180, 252, 0.24)',
      borderStrong: 'rgba(34, 211, 238, 0.65)',
      text: '#f0f9ff',
      muted: '#94a3b8',
      accent: '#22d3ee',
      violet: '#a78bfa',
      amber: '#f59e0b',
      emerald: '#10b981',
      isDark: true,
    };
  }
  return {
    bgTop: '#ffffff',
    bgBottom: '#dfe9ff',
    surface: 'rgba(255, 255, 255, 0.92)',
    surfaceAlt: 'rgba(30, 27, 75, 0.045)',
    border: 'rgba(99, 102, 241, 0.22)',
    borderStrong: 'rgba(2, 132, 199, 0.65)',
    text: '#1e1b4b',
    muted: '#475569',
    accent: '#0284c7',
    violet: '#7c3aed',
    amber: '#d97706',
    emerald: '#059669',
    isDark: false,
  };
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function ruleColor(rule: RuleKind, c: CardColors): string {
  const m = RULE_META[rule];
  return c.isDark ? m.colorDark : m.colorLight;
}

function drawGridBg(ctx: CanvasRenderingContext2D, w: number, h: number, c: CardColors): void {
  const grad = ctx.createLinearGradient(0, 0, w * 0.3, h);
  grad.addColorStop(0, c.bgTop);
  grad.addColorStop(1, c.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const g1 = ctx.createRadialGradient(w * 0.18, h * 0.12, 10, w * 0.18, h * 0.12, w * 0.55);
  g1.addColorStop(0, c.isDark ? 'rgba(34, 211, 238, 0.18)' : 'rgba(2, 132, 199, 0.12)');
  g1.addColorStop(1, 'transparent');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, w, h);

  const g2 = ctx.createRadialGradient(w * 0.85, h * 0.85, 10, w * 0.85, h * 0.85, w * 0.52);
  g2.addColorStop(0, c.isDark ? 'rgba(167, 139, 250, 0.16)' : 'rgba(124, 58, 237, 0.1)');
  g2.addColorStop(1, 'transparent');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = c.isDark ? 'rgba(165, 180, 252, 0.06)' : 'rgba(99, 102, 241, 0.08)';
  ctx.lineWidth = 1;
  const step = 48;
  for (let x = 0; x <= w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
}

function drawBrandLockup(ctx: CanvasRenderingContext2D, x: number, y: number, c: CardColors): void {
  const s = 44;
  roundRect(ctx, x, y, s, s, 11);
  ctx.fillStyle = c.surface;
  ctx.fill();
  ctx.strokeStyle = c.border;
  ctx.lineWidth = 2;
  ctx.stroke();

  const colors = ['#0ea5e9', '#8b5cf6', '#f59e0b', '#ec4899'];
  const pad = 7;
  const gap = 4;
  const cell = (s - pad * 2 - gap) / 2;
  for (let i = 0; i < 4; i++) {
    const cx = x + pad + (i % 2) * (cell + gap);
    const cy = y + pad + Math.floor(i / 2) * (cell + gap);
    roundRect(ctx, cx, cy, cell, cell, 3);
    ctx.fillStyle = colors[i];
    ctx.fill();
  }

  ctx.fillStyle = c.text;
  ctx.font = '800 24px "Chakra Petch", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('RULE-SHIFT', x + s + 14, y + s / 2 + 1);
}

function drawModePill(
  ctx: CanvasRenderingContext2D,
  rightX: number,
  y: number,
  text: string,
  c: CardColors,
): void {
  ctx.font = '700 18px "Azeret Mono", monospace';
  const w = ctx.measureText(text).width + 28;
  const h = 38;
  roundRect(ctx, rightX - w, y, w, h, 999);
  ctx.fillStyle = c.isDark ? 'rgba(34, 211, 238, 0.14)' : 'rgba(2, 132, 199, 0.11)';
  ctx.fill();
  ctx.strokeStyle = c.borderStrong;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = c.accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, rightX - w / 2, y + h / 2 + 1);
}

function drawStars(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  stars: number,
  c: CardColors,
): void {
  const size = 54;
  ctx.font = `700 ${size}px "Chakra Petch", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  const gap = size * 1.15;
  const startX = cx - gap;
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle =
      i < stars ? c.amber : c.isDark ? 'rgba(148, 163, 184, 0.28)' : 'rgba(71, 85, 105, 0.25)';
    ctx.fillText('★', startX + i * gap, cy);
  }
}

function drawParBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  moves: number,
  par: number,
  c: CardColors,
): void {
  const onPar = moves <= par;
  const label = onPar ? 'ON PAR · VERIFIED' : `+${moves - par} OVER PAR`;
  roundRect(ctx, cx - 102, y, 204, 34, 999);
  ctx.fillStyle = onPar ? 'rgba(16, 185, 129, 0.16)' : c.surfaceAlt;
  ctx.fill();
  ctx.strokeStyle = onPar ? c.emerald : c.border;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = onPar ? c.emerald : c.muted;
  ctx.font = '700 14px "Azeret Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, y + 18);
}

function drawStatTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  value: string,
  sub: string,
  accent: string,
  c: CardColors,
): void {
  roundRect(ctx, x, y, w, h, 20);
  ctx.fillStyle = c.surface;
  ctx.fill();
  ctx.strokeStyle = c.border;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = c.muted;
  ctx.font = '700 15px "Azeret Mono", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(label, x + 22, y + 18);

  ctx.fillStyle = accent;
  ctx.font = '800 46px "Chakra Petch", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x + 22, y + h * 0.56);

  ctx.fillStyle = c.muted;
  ctx.font = '400 14px "Azeret Mono", monospace';
  ctx.textBaseline = 'bottom';
  ctx.fillText(sub, x + 22, y + h - 16);
}

function drawTimelineStrip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  timeline: readonly RuleKind[][],
  c: CardColors,
  theme: ResolvedTheme,
): void {
  roundRect(ctx, x, y, w, h, 16);
  ctx.fillStyle = c.surfaceAlt;
  ctx.fill();
  ctx.strokeStyle = c.border;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const totalSlots = timeline.length + 1;
  const maxPerRow = Math.max(7, Math.floor((w - 32) / 52));
  const rowCount = Math.ceil(totalSlots / maxPerRow);
  const itemsInRow1 = Math.min(totalSlots, maxPerRow);
  const chipSize = Math.min(42, Math.floor((w - 40 - (itemsInRow1 - 1) * 10) / itemsInRow1));
  const gap = 10;
  const lineH = chipSize + 10;
  const startY = y + (h - rowCount * lineH + 6) / 2;

  for (let idx = 0; idx < totalSlots; idx++) {
    const row = Math.floor(idx / maxPerRow);
    const col = idx % maxPerRow;
    const countThisRow = Math.min(maxPerRow, totalSlots - row * maxPerRow);
    const rowW = countThisRow * chipSize + (countThisRow - 1) * gap;
    const sx = x + (w - rowW) / 2 + col * (chipSize + gap);
    const sy = startY + row * lineH;

    roundRect(ctx, sx, sy, chipSize, chipSize, 9);

    if (idx === timeline.length) {
      ctx.fillStyle = c.emerald;
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.round(chipSize * 0.45)}px "Azeret Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✓', sx + chipSize / 2, sy + chipSize / 2 + 1);
      continue;
    }

    const rules = timeline[idx];
    if (rules.length === 0) {
      ctx.fillStyle = theme === 'dark' ? 'rgba(148, 163, 184, 0.22)' : 'rgba(71, 85, 105, 0.16)';
      ctx.fill();
      ctx.strokeStyle = c.border;
      ctx.lineWidth = 1;
      ctx.stroke();
    } else if (rules.length === 1) {
      const colHex = ruleColor(rules[0], c);
      ctx.fillStyle = colHex;
      ctx.fill();
      ctx.fillStyle = c.isDark ? '#070816' : '#ffffff';
      ctx.font = `700 ${Math.round(chipSize * 0.46)}px "Chakra Petch", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(RULE_META[rules[0]].symbol, sx + chipSize / 2, sy + chipSize / 2 + 1);
    } else {
      const g = ctx.createLinearGradient(sx, sy, sx + chipSize, sy + chipSize);
      g.addColorStop(0, ruleColor(rules[0], c));
      g.addColorStop(1, ruleColor(rules[1], c));
      ctx.fillStyle = g;
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${Math.round(chipSize * 0.44)}px "Chakra Petch", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⚡', sx + chipSize / 2, sy + chipSize / 2 + 1);
    }
  }
}

export function renderShareCardCanvas(
  canvas: HTMLCanvasElement,
  payload: ShareImagePayload,
  theme: ResolvedTheme,
): void {
  const w = SHARE_CARD_WIDTH;
  const h = SHARE_CARD_HEIGHT;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const c = getCardColors(theme);
  const timeText = formatDuration(payload.timeMs, { tenths: true });
  const movesText = `${payload.moves} / ${payload.par}`;
  const pad = 54;

  drawGridBg(ctx, w, h, c);

  roundRect(ctx, pad - 18, pad - 18, w - (pad - 18) * 2, h - (pad - 18) * 2, 28);
  ctx.fillStyle = c.surface;
  ctx.fill();
  ctx.strokeStyle = c.borderStrong;
  ctx.lineWidth = 2;
  ctx.stroke();

  drawBrandLockup(ctx, pad + 12, pad + 14, c);
  drawModePill(ctx, w - pad - 12, pad + 17, payload.modeLabel, c);

  ctx.fillStyle = c.text;
  ctx.font = '800 44px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(payload.boardName.toUpperCase(), w / 2, 215);

  drawStars(ctx, w / 2, 288, payload.stars, c);
  drawParBadge(ctx, w / 2, 336, payload.moves, payload.par, c);

  const tileW = (w - (pad + 12) * 2 - 22) / 2;
  drawStatTile(ctx, pad + 12, 412, tileW, 178, 'MOVES', movesText, `PAR ${payload.par}`, c.accent, c);
  drawStatTile(
    ctx,
    pad + 12 + tileW + 22,
    412,
    tileW,
    178,
    'SOLVE TIME',
    timeText,
    'CLOCK VERIFIED',
    c.violet,
    c,
  );

  ctx.fillStyle = c.muted;
  ctx.font = '700 16px "Azeret Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('RULE SHIFT SEQUENCE', pad + 16, 646);

  drawTimelineStrip(ctx, pad + 12, 672, w - (pad + 12) * 2, 240, payload.timeline, c, theme);

  ctx.strokeStyle = c.border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad + 12, h - 108);
  ctx.lineTo(w - pad - 12, h - 108);
  ctx.stroke();

  ctx.fillStyle = c.muted;
  ctx.font = '400 15px "Azeret Mono", monospace';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText('5×5 LOGIC SHIFT ENGINE', pad + 12, h - 94);
  ctx.textAlign = 'right';
  ctx.fillText('RULE-SHIFT BOARD', w - pad - 12, h - 94);
}

export async function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
}

export async function copyShareCardImage(canvas: HTMLCanvasElement): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.clipboard?.write ||
    typeof ClipboardItem === 'undefined'
  ) {
    return false;
  }
  const blob = await canvasToPngBlob(canvas);
  if (!blob) return false;
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch {
    return false;
  }
}

export function downloadShareCardImage(canvas: HTMLCanvasElement, filename: string): void {
  const a = document.createElement('a');
  a.download = filename;
  a.href = canvas.toDataURL('image/png');
  a.click();
}
