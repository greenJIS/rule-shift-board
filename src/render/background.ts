import type { RuleKind } from '../engine/types';
import { RULE_META, type ResolvedTheme } from './theme';

export type BackdropScreen = 'home' | 'game';

export class StageBackdrop {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private theme: ResolvedTheme = 'dark';
  private screen: BackdropScreen = 'home';
  private reducedMotion = false;
  private activeRules: Set<RuleKind> = new Set();
  private rafId: number | null = null;
  private startMs = performance.now();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D Canvas context unavailable for StageBackdrop');
    this.ctx = ctx;
  }

  attachListeners(): void {
    if (typeof window === 'undefined') return;
    window.addEventListener('resize', this.handleResize);
    this.handleResize();
    this.scheduleIfNeeded();
  }

  private handleResize = (): void => {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || window.innerWidth));
    const h = Math.max(1, Math.round(rect.height || window.innerHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    this.drawFrame(performance.now());
  };

  setTheme(theme: ResolvedTheme): void {
    this.theme = theme;
    this.drawFrame(performance.now());
  }

  setScreen(screen: BackdropScreen): void {
    this.screen = screen;
    this.drawFrame(performance.now());
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    this.scheduleIfNeeded();
    this.drawFrame(performance.now());
  }

  setActiveRules(rules: ReadonlySet<RuleKind>): void {
    this.activeRules = new Set(rules);
    this.drawFrame(performance.now());
  }

  private scheduleIfNeeded(): void {
    if (!this.reducedMotion && typeof requestAnimationFrame !== 'undefined') {
      if (this.rafId === null) {
        this.rafId = requestAnimationFrame(this.tick);
      }
    } else if (this.rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private tick = (now: number): void => {
    this.rafId = null;
    this.drawFrame(now);
    this.scheduleIfNeeded();
  };

  drawFrame(now: number): void {
    const w = this.canvas.width;
    const h = this.canvas.height;
    if (w <= 0 || h <= 0) return;

    const ctx = this.ctx;
    const isDark = this.theme === 'dark';
    const t = this.reducedMotion ? 0 : Math.max(0, (now - this.startMs) / 1000);

    // Base Cyber Arcade atmosphere
    const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
    if (isDark) {
      baseGrad.addColorStop(0, '#0b102c');
      baseGrad.addColorStop(0.55, '#070816');
      baseGrad.addColorStop(1, '#050612');
    } else {
      baseGrad.addColorStop(0, '#f4f7ff');
      baseGrad.addColorStop(0.55, '#e8efff');
      baseGrad.addColorStop(1, '#dce7ff');
    }
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    if (this.screen === 'home') {
      this.drawHomeHexLattice(ctx, w, h, t, isDark);
    } else {
      this.drawGameBlueprintDots(ctx, w, h, t, isDark);
    }
  }

  /**
   * H3 · Quantum Hex Lattice: soft pulsing honeycomb cells shimmering in cyan & violet waves.
   */
  private drawHomeHexLattice(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    t: number,
    isDark: boolean,
  ): void {
    this.drawBloom(
      ctx,
      w * 0.2,
      h * 0.2,
      Math.max(w, h) * 0.55,
      isDark ? 'rgba(34, 211, 238, 0.14)' : 'rgba(2, 132, 199, 0.09)',
    );
    this.drawBloom(
      ctx,
      w * 0.82,
      h * 0.78,
      Math.max(w, h) * 0.55,
      isDark ? 'rgba(139, 92, 246, 0.14)' : 'rgba(124, 58, 237, 0.09)',
    );

    const cCyan = isDark ? RULE_META.WRAP.colorDark : RULE_META.WRAP.colorLight;
    const cViolet = isDark ? RULE_META.PHASE.colorDark : RULE_META.PHASE.colorLight;
    const R = Math.max(26, Math.round(Math.min(w, h) / 22));
    const dx = R * 1.5;
    const dy = R * Math.sqrt(3);

    ctx.save();
    ctx.lineWidth = 1.25;
    for (let col = 0; col * dx < w + R; col++) {
      for (let row = 0; row * dy < h + R; row++) {
        const cx = col * dx;
        const cy = row * dy + (col % 2 ? dy / 2 : 0);
        const wave = 0.5 + 0.5 * Math.sin(t * 1.6 - col * 0.45 - row * 0.35);
        ctx.strokeStyle = col % 2 === 0 ? cCyan : cViolet;
        ctx.globalAlpha = (isDark ? 0.07 : 0.06) + wave * (isDark ? 0.18 : 0.14);
        ctx.beginPath();
        for (let a = 0; a < 6; a++) {
          const ang = (Math.PI / 3) * a;
          const vx = cx + Math.cos(ang) * (R - 2);
          const vy = cy + Math.sin(ang) * (R - 2);
          if (a === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /**
   * G4 · Blueprint Dots: crisp engineering dot-matrix + faint 45-deg drafting hairlines,
   * paired with subtle edge glow when rules activate.
   */
  private drawGameBlueprintDots(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    t: number,
    isDark: boolean,
  ): void {
    const wrapGlow = this.activeRules.has('WRAP') ? 0.2 : 0.08;
    const phaseGlow = this.activeRules.has('PHASE') ? 0.2 : 0.07;
    this.drawBloom(
      ctx,
      w * 0.15,
      h * 0.2,
      Math.max(w, h) * 0.48,
      isDark ? `rgba(34, 211, 238, ${wrapGlow})` : `rgba(2, 132, 199, ${wrapGlow * 0.65})`,
    );
    this.drawBloom(
      ctx,
      w * 0.85,
      h * 0.8,
      Math.max(w, h) * 0.48,
      isDark ? `rgba(139, 92, 246, ${phaseGlow})` : `rgba(124, 58, 237, ${phaseGlow * 0.65})`,
    );
    if (this.activeRules.has('SLIDE')) {
      this.drawBloom(
        ctx,
        w * 0.84,
        h * 0.18,
        Math.max(w, h) * 0.42,
        isDark ? 'rgba(245, 158, 11, 0.16)' : 'rgba(217, 119, 6, 0.11)',
      );
    }
    if (this.activeRules.has('SPLIT')) {
      this.drawBloom(
        ctx,
        w * 0.18,
        h * 0.84,
        Math.max(w, h) * 0.42,
        isDark ? 'rgba(236, 72, 153, 0.18)' : 'rgba(219, 39, 119, 0.11)',
      );
    }

    const step = Math.max(36, Math.round(Math.min(w, h) / 18));
    ctx.save();

    // Faint 45-deg drafting hairlines
    ctx.strokeStyle = isDark ? 'rgba(165, 180, 252, 0.08)' : 'rgba(79, 70, 229, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const diagStep = step * 1.4;
    for (let d = -h; d < w + h; d += diagStep) {
      ctx.moveTo(d, 0);
      ctx.lineTo(d + h, h);
    }
    ctx.stroke();

    // Crisp engineering dot-matrix with gentle ambient shimmer
    const dotBase = isDark ? 'rgba(34, 211, 238, ' : 'rgba(2, 132, 199, ';
    for (let x = step / 2; x < w; x += step) {
      for (let y = step / 2; y < h; y += step) {
        const pulse = this.reducedMotion
          ? 0.28
          : 0.22 + 0.12 * Math.sin(t * 1.4 + x * 0.015 + y * 0.015);
        ctx.fillStyle = `${dotBase}${pulse.toFixed(3)})`;
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }
    ctx.restore();
  }

  private drawBloom(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    color: string,
  ): void {
    const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }

  destroy(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this.handleResize);
    }
  }
}
