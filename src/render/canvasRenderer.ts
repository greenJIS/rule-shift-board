import { BOARD_SIZE } from '../engine/constants';
import { computeActiveRules, coordKey } from '../engine/sim';
import type { Block, Coord, GameState, LevelDef, MoveResult, RuleKind, StepTrace } from '../engine/types';
import { getThemePalette, RULE_META, type ResolvedTheme, type ThemePalette } from './theme';

interface ActiveTween {
  startTime: number;
  stepMs: number;
  traces: StepTrace[];
  finalState: GameState;
  pulseSockets: Coord[];
  wrapFlashes: Coord[];
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function lerpWrapped(from: number, to: number, t: number, wrapped: boolean): number {
  if (!wrapped) return from + (to - from) * t;
  // Smooth wrap exit/entry across opposite boundary
  const delta = to - from;
  if (Math.abs(delta) > 1) {
    const dir = delta > 0 ? -1 : 1; // e.g. 0 -> 4 means moved left (-1)
    const pos = from + dir * t;
    return ((pos % BOARD_SIZE) + BOARD_SIZE) % BOARD_SIZE;
  }
  return from + delta * t;
}

export class CanvasRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private theme: ResolvedTheme = 'dark';
  private reducedMotion = false;
  private cueCell: Coord | null = null;
  private currentLevel: LevelDef | null = null;
  private currentState: GameState | null = null;
  private tween: ActiveTween | null = null;
  private rafId: number | null = null;
  private pulseStartTime = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D Canvas context unavailable');
    this.ctx = ctx;
  }

  setTheme(theme: ResolvedTheme): void {
    this.theme = theme;
    this.redraw();
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    if (reduced && this.tween) {
      this.currentState = this.tween.finalState;
      this.tween = null;
    }
    this.scheduleFrameIfNeeded();
    this.redraw();
  }

  setCueCell(cell: Coord | null): void {
    this.cueCell = cell;
    this.scheduleFrameIfNeeded();
    this.redraw();
  }

  renderStatic(level: LevelDef, state: GameState): void {
    this.currentLevel = level;
    this.currentState = state;
    this.tween = null;
    this.scheduleFrameIfNeeded();
    this.redraw();
  }

  animateMove(level: LevelDef, _prevState: GameState, result: MoveResult): void {
    this.currentLevel = level;
    this.currentState = result.state;
    if (this.reducedMotion || result.traces.length === 0) {
      this.tween = null;
      this.scheduleFrameIfNeeded();
      this.redraw();
      return;
    }

    const pulseSockets: Coord[] = [];
    if (result.activatedRules.length > 0) {
      for (const s of level.sockets) {
        const b = result.state.blocks.find((bl) => bl.x === s.x && bl.y === s.y);
        if (b && result.activatedRules.includes(b.rule)) pulseSockets.push(s);
      }
      this.pulseStartTime = performance.now();
    }

    const wrapFlashes: Coord[] = [];
    for (const tr of result.traces) {
      if (tr.heroWrapped) wrapFlashes.push(tr.heroTo);
      if (tr.twinWrapped && tr.twinTo) wrapFlashes.push(tr.twinTo);
      for (const b of tr.blocks) {
        if (b.wrapped) wrapFlashes.push(b.to);
      }
    }

    this.tween = {
      startTime: performance.now(),
      stepMs: result.traces.length > 1 ? 65 : 110,
      traces: result.traces,
      finalState: result.state,
      pulseSockets,
      wrapFlashes,
    };
    this.scheduleFrameIfNeeded();
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    this.redraw();
  }

  private scheduleFrameIfNeeded(): void {
    const hasAmbient =
      !this.reducedMotion &&
      this.currentLevel !== null &&
      this.currentState !== null &&
      (this.cueCell !== null ||
        computeActiveRules(this.currentState.blocks, this.currentLevel.sockets).size > 0);

    if ((this.tween !== null || hasAmbient) && this.rafId === null) {
      this.rafId = requestAnimationFrame(this.tick);
    } else if (this.tween === null && !hasAmbient && this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private tick = (now: number): void => {
    this.rafId = null;
    this.redraw(now);
    this.scheduleFrameIfNeeded();
  };

  private redraw(now: number = performance.now()): void {
    if (!this.currentLevel || !this.currentState) return;
    const width = this.canvas.width;
    const height = this.canvas.height;
    if (width === 0 || height === 0) return;

    const pal = getThemePalette(this.theme);
    const ctx = this.ctx;
    const lv = this.currentLevel;

    // Interpolate active step trace if tweening
    let heroPos: { x: number; y: number } = this.currentState.hero;
    let twinPos: { x: number; y: number } | null = this.currentState.twin;
    let blockPositions: { x: number; y: number; rule: RuleKind }[] = this.currentState.blocks;
    let activeRules = computeActiveRules(this.currentState.blocks, lv.sockets);
    let flashProgress = -1;

    if (this.tween) {
      const elapsed = Math.max(0, now - this.tween.startTime);
      const totalMs = this.tween.stepMs * this.tween.traces.length;
      if (elapsed >= totalMs) {
        this.tween = null;
      } else {
        const stepIdx = Math.min(
          this.tween.traces.length - 1,
          Math.floor(elapsed / this.tween.stepMs),
        );
        const rawT = (elapsed - stepIdx * this.tween.stepMs) / this.tween.stepMs;
        const t = easeOutCubic(Math.min(1, Math.max(0, rawT)));
        const tr = this.tween.traces[stepIdx];

        heroPos = {
          x: lerpWrapped(tr.heroFrom.x, tr.heroTo.x, t, tr.heroWrapped),
          y: lerpWrapped(tr.heroFrom.y, tr.heroTo.y, t, tr.heroWrapped),
        };

        if (tr.twinFrom && tr.twinTo) {
          twinPos = {
            x: lerpWrapped(tr.twinFrom.x, tr.twinTo.x, t, tr.twinWrapped),
            y: lerpWrapped(tr.twinFrom.y, tr.twinTo.y, t, tr.twinWrapped),
          };
        } else if (tr.twinFrom) {
          twinPos = tr.twinFrom;
        } else {
          twinPos = null;
        }

        // Start from final positions, override blocks moved during remaining traces
        const simBlocks: Block[] = this.tween.finalState.blocks.map((b) => ({ ...b }));
        for (let r = this.tween.traces.length - 1; r > stepIdx; r--) {
          for (const mb of this.tween.traces[r].blocks) {
            simBlocks[mb.index].x = mb.from.x;
            simBlocks[mb.index].y = mb.from.y;
          }
        }
        blockPositions = simBlocks.map((b, idx) => {
          const moved = tr.blocks.find((mb) => mb.index === idx);
          if (!moved) return b;
          return {
            x: lerpWrapped(moved.from.x, moved.to.x, t, moved.wrapped),
            y: lerpWrapped(moved.from.y, moved.to.y, t, moved.wrapped),
            rule: b.rule,
          };
        });
        activeRules = computeActiveRules(this.tween.finalState.blocks, lv.sockets);
        flashProgress = elapsed / totalMs;
      }
    }

    const boardSize = Math.min(width, height);
    const originX = Math.round((width - boardSize) / 2);
    const originY = Math.round((height - boardSize) / 2);
    const pad = Math.round(boardSize * 0.032);
    const cell = (boardSize - pad * 2) / BOARD_SIZE;

    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.translate(originX, originY);
    ctx.fillStyle = pal.boardBg;
    this.roundRect(ctx, 0, 0, boardSize, boardSize, Math.round(boardSize * 0.04));
    ctx.fill();

    // Animated WRAP outer border
    if (activeRules.has('WRAP')) {
      ctx.save();
      ctx.strokeStyle = pal.wrapFrame;
      ctx.lineWidth = Math.max(3, pad * 0.28);
      ctx.setLineDash([cell * 0.22, cell * 0.14]);
      if (!this.reducedMotion) {
        ctx.lineDashOffset = -(now * 0.03) % (cell * 0.36);
      }
      this.roundRect(ctx, pad * 0.4, pad * 0.4, boardSize - pad * 0.8, boardSize - pad * 0.8, Math.round(boardSize * 0.035));
      ctx.stroke();
      ctx.restore();
    }

    const phaseOn = activeRules.has('PHASE');
    const slideOn = activeRules.has('SLIDE');

    for (let y = 0; y < BOARD_SIZE; y++) {
      for (let x = 0; x < BOARD_SIZE; x++) {
        const px = pad + x * cell;
        const py = pad + y * cell;
        const gap = Math.max(2, cell * 0.045);
        const key = coordKey(x, y);

        // Floor tile
        ctx.fillStyle = pal.tileBg;
        ctx.strokeStyle = pal.tileBorder;
        ctx.lineWidth = 1;
        this.roundRect(ctx, px + gap, py + gap, cell - gap * 2, cell - gap * 2, cell * 0.12);
        ctx.fill();
        ctx.stroke();

        // Ice sheen if SLIDE active
        if (slideOn) {
          ctx.save();
          ctx.beginPath();
          this.roundRect(ctx, px + gap, py + gap, cell - gap * 2, cell - gap * 2, cell * 0.12);
          ctx.clip();
          ctx.strokeStyle = pal.iceSheen;
          ctx.lineWidth = Math.max(2, cell * 0.08);
          const shift = this.reducedMotion ? 0 : ((now * 0.025) % (cell * 0.5));
          for (let d = -cell; d < cell * 2; d += cell * 0.45) {
            ctx.beginPath();
            ctx.moveTo(px + d + shift, py);
            ctx.lineTo(px + d - cell * 0.5 + shift, py + cell);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Wall
        if (lv.walls.includes(key)) {
          const inset = gap * 1.6;
          ctx.fillStyle = pal.wallBg;
          ctx.strokeStyle = pal.wallStroke;
          ctx.lineWidth = 1.5;
          this.roundRect(ctx, px + inset, py + inset, cell - inset * 2, cell - inset * 2, cell * 0.1);
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = pal.wallHatch;
          ctx.beginPath();
          ctx.moveTo(px + inset * 2, py + cell - inset * 2);
          ctx.lineTo(px + cell - inset * 2, py + inset * 2);
          ctx.stroke();
        }

        // Violet Gate
        if (lv.gates.includes(key)) {
          const inset = gap * 1.8;
          ctx.save();
          ctx.fillStyle = phaseOn ? pal.gateFillOpen : pal.gateFillLocked;
          ctx.strokeStyle = phaseOn ? pal.gateStrokeOpen : pal.gateStrokeLocked;
          ctx.lineWidth = phaseOn ? 1.5 : 2.5;
          ctx.setLineDash([cell * 0.1, cell * 0.07]);
          this.roundRect(ctx, px + inset, py + inset, cell - inset * 2, cell - inset * 2, cell * 0.1);
          ctx.fill();
          ctx.stroke();
          if (!phaseOn) {
            ctx.fillStyle = pal.gateStrokeLocked;
            ctx.font = `700 ${Math.round(cell * 0.22)}px "Azeret Mono", monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('◇', px + cell / 2, py + cell / 2);
          }
          ctx.restore();
        }

        // Rule Socket
        if (lv.sockets.some((s) => s.x === x && s.y === y)) {
          const inset = cell * 0.13;
          ctx.save();
          ctx.fillStyle = pal.socketBg;
          ctx.strokeStyle = pal.socketStroke;
          ctx.lineWidth = 2;
          ctx.setLineDash([cell * 0.14, cell * 0.08]);
          this.roundRect(ctx, px + inset, py + inset, cell - inset * 2, cell - inset * 2, cell * 0.14);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = pal.socketText;
          ctx.font = `700 ${Math.round(cell * 0.14)}px "Azeret Mono", monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText('RULE', px + cell / 2, py + cell - inset * 1.15);
          ctx.restore();
        }

        // EXIT Goal
        if (lv.goal.x === x && lv.goal.y === y) {
          const cx = px + cell / 2;
          const cy = py + cell / 2;
          const pulse = this.reducedMotion ? 1 : 1 + Math.sin(now * 0.005) * 0.05;
          ctx.save();
          ctx.fillStyle = pal.goalFill;
          ctx.strokeStyle = pal.goalStroke;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(cx, cy, cell * 0.3 * pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = pal.goalText;
          ctx.font = `700 ${Math.round(cell * 0.18)}px "Azeret Mono", monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('EXIT', cx, cy);
          ctx.restore();
        }

        // Interactive Lesson Cue Ring
        if (this.cueCell && this.cueCell.x === x && this.cueCell.y === y) {
          const alpha = this.reducedMotion ? 0.9 : 0.45 + 0.5 * (0.5 + 0.5 * Math.sin(now * 0.007));
          ctx.save();
          ctx.strokeStyle = pal.cueRing;
          ctx.globalAlpha = alpha;
          ctx.lineWidth = 3;
          this.roundRect(ctx, px + gap * 1.5, py + gap * 1.5, cell - gap * 3, cell - gap * 3, cell * 0.14);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // Socket activation pulse ripple
    if (!this.reducedMotion && this.tween && this.tween.pulseSockets.length > 0) {
      const rippleT = Math.min(1, (now - this.pulseStartTime) / 360);
      if (rippleT < 1) {
        for (const s of this.tween.pulseSockets) {
          const cx = pad + (s.x + 0.5) * cell;
          const cy = pad + (s.y + 0.5) * cell;
          ctx.save();
          ctx.strokeStyle = pal.cueRing;
          ctx.globalAlpha = 1 - rippleT;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(cx, cy, cell * (0.3 + rippleT * 0.5), 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // Rule Blocks
    for (const b of blockPositions) {
      this.drawChip(ctx, b, pad, cell, pal, lv);
    }

    // Edge wrap flash ring
    if (!this.reducedMotion && this.tween && flashProgress >= 0 && flashProgress < 1) {
      for (const wf of this.tween.wrapFlashes) {
        const cx = pad + (wf.x + 0.5) * cell;
        const cy = pad + (wf.y + 0.5) * cell;
        ctx.save();
        ctx.strokeStyle = pal.wrapFrame;
        ctx.globalAlpha = 1 - flashProgress;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, cell * (0.25 + flashProgress * 0.35), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Ghost Twin
    if (twinPos) {
      const tx = pad + (twinPos.x + 0.5) * cell;
      const ty = pad + (twinPos.y + 0.5) * cell;
      const r = cell * 0.25;
      ctx.save();
      ctx.fillStyle = pal.twinFill;
      ctx.strokeStyle = pal.twinStroke;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(tx, ty - r);
      ctx.lineTo(tx + r, ty);
      ctx.lineTo(tx, ty + r);
      ctx.lineTo(tx - r, ty);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Hero Diamond
    const hx = pad + (heroPos.x + 0.5) * cell;
    const hy = pad + (heroPos.y + 0.5) * cell;
    const hr = cell * 0.28;
    ctx.save();
    ctx.fillStyle = pal.heroFill;
    ctx.strokeStyle = pal.heroStroke;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(hx, hy - hr);
    ctx.lineTo(hx + hr, hy);
    ctx.lineTo(hx, hy + hr);
    ctx.lineTo(hx - hr, hy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  private drawChip(
    ctx: CanvasRenderingContext2D,
    b: { x: number; y: number; rule: RuleKind },
    pad: number,
    cell: number,
    pal: ThemePalette,
    lv: LevelDef,
  ): void {
    const px = pad + b.x * cell + cell * 0.14;
    const py = pad + b.y * cell + cell * 0.14;
    const size = cell * 0.72;
    const lit = lv.sockets.some((s) => Math.round(b.x) === s.x && Math.round(b.y) === s.y);
    const meta = RULE_META[b.rule];
    const ruleColor = this.theme === 'dark' ? meta.colorDark : meta.colorLight;

    ctx.save();
    ctx.fillStyle = lit ? ruleColor : pal.chipIdleBg;
    ctx.strokeStyle = lit ? '#ffffff' : ruleColor;
    ctx.lineWidth = lit ? 2.5 : 2;
    if (lit && !this.reducedMotion) {
      ctx.shadowColor = ruleColor;
      ctx.shadowBlur = 12;
    }
    this.roundRect(ctx, px, py, size, size, cell * 0.15);
    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.fillStyle = lit ? (b.rule === 'SLIDE' || (this.theme === 'dark' && b.rule === 'WRAP') ? '#070816' : '#ffffff') : pal.chipIdleText;
    const cx = px + size / 2;
    const cy = py + size / 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(cell * 0.19)}px "Azeret Mono", monospace`;
    ctx.fillText(meta.symbol, cx, cy - cell * 0.1);
    ctx.font = `700 ${Math.round(cell * 0.16)}px "Azeret Mono", monospace`;
    ctx.fillText(meta.shortLabel, cx, cy + cell * 0.12);
    ctx.restore();
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
