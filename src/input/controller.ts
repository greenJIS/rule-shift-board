import { BOARD_SIZE } from '../engine/constants';
import type { Coord, Direction } from '../engine/types';

export type TouchInputMode = 'swipe-tap' | 'swipe-only';

export interface InputControllerOptions {
  surface: HTMLElement;
  win?: Window;
  doc?: Document;
  inputMode: TouchInputMode;
  getHero: () => Coord;
  isModalOpen?: () => boolean;
  isWon?: () => boolean;
  onMove: (dir: Direction) => void;
  onUndo: () => void;
  onReset: () => void;
  onToggleMute: () => void;
  onWinShare?: () => void;
  onFirstGesture?: () => void;
}

const SWIPE_THRESHOLD = 22;

export class InputController {
  private surface: HTMLElement;
  private win: Window;
  private doc: Document;
  private inputMode: TouchInputMode;
  private getHero: () => Coord;
  private isModalOpen: () => boolean;
  private isWon: () => boolean;
  private onMove: (dir: Direction) => void;
  private onUndo: () => void;
  private onReset: () => void;
  private onToggleMute: () => void;
  private onWinShare?: () => void;
  private onFirstGesture?: () => void;

  private dragStart: { pointerId: number; x: number; y: number } | null = null;

  constructor(opts: InputControllerOptions) {
    this.surface = opts.surface;
    this.win = opts.win ?? window;
    this.doc = opts.doc ?? document;
    this.inputMode = opts.inputMode;
    this.getHero = opts.getHero;
    this.isModalOpen = opts.isModalOpen ?? (() => false);
    this.isWon = opts.isWon ?? (() => false);
    this.onMove = opts.onMove;
    this.onUndo = opts.onUndo;
    this.onReset = opts.onReset;
    this.onToggleMute = opts.onToggleMute;
    this.onWinShare = opts.onWinShare;
    this.onFirstGesture = opts.onFirstGesture;

    this.surface.addEventListener('pointerdown', this.handlePointerDown);
    this.win.addEventListener('pointerup', this.handlePointerUp);
    this.win.addEventListener('pointercancel', this.handlePointerCancel);
    this.win.addEventListener('keydown', this.handleKeyDown);
    this.win.addEventListener('blur', this.clearDrag);
    this.doc.addEventListener('visibilitychange', this.handleVisibility);
  }

  setInputMode(mode: TouchInputMode): void {
    this.inputMode = mode;
  }

  private clearDrag = (): void => {
    this.dragStart = null;
  };

  private handleVisibility = (): void => {
    if (this.doc.visibilityState === 'hidden') {
      this.clearDrag();
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.onFirstGesture?.();
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.isModalOpen()) return;
    if (this.dragStart !== null) return;
    this.dragStart = { pointerId: e.pointerId, x: e.clientX, y: e.clientY };
  };

  private handlePointerCancel = (e: PointerEvent): void => {
    if (this.dragStart?.pointerId === e.pointerId) {
      this.dragStart = null;
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.dragStart || this.dragStart.pointerId !== e.pointerId) return;
    const dx = e.clientX - this.dragStart.x;
    const dy = e.clientY - this.dragStart.y;
    this.dragStart = null;

    if (this.isModalOpen() || this.isWon()) return;

    if (Math.hypot(dx, dy) >= SWIPE_THRESHOLD) {
      if (Math.abs(dx) >= Math.abs(dy)) {
        this.onMove(dx > 0 ? 'RIGHT' : 'LEFT');
      } else {
        this.onMove(dy > 0 ? 'DOWN' : 'UP');
      }
      return;
    }

    if (this.inputMode !== 'swipe-tap') return;

    const rect = this.surface.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const gx = Math.floor(((e.clientX - rect.left) / rect.width) * BOARD_SIZE);
    const gy = Math.floor(((e.clientY - rect.top) / rect.height) * BOARD_SIZE);
    if (gx < 0 || gy < 0 || gx >= BOARD_SIZE || gy >= BOARD_SIZE) return;

    const hero = this.getHero();
    const rx = gx - hero.x;
    const ry = gy - hero.y;
    if (rx === 0 && ry === 0) return;

    if (Math.abs(rx) >= Math.abs(ry)) {
      this.onMove(rx > 0 ? 'RIGHT' : 'LEFT');
    } else {
      this.onMove(ry > 0 ? 'DOWN' : 'UP');
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.onFirstGesture?.();
    if (this.isModalOpen()) return;

    const target = e.target as { tagName?: string } | null;
    if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA') return;

    const k = e.key;

    if (k === 'm' || k === 'M') {
      e.preventDefault();
      if (e.repeat) return;
      this.onToggleMute();
      return;
    }

    if (k === ' ') {
      e.preventDefault();
      return;
    }

    if (this.isWon()) {
      if ((k === 'Enter' || k === 'c' || k === 'C') && !e.repeat) {
        e.preventDefault();
        this.onWinShare?.();
        return;
      }
      if ((k === 'r' || k === 'R') && !e.repeat) {
        e.preventDefault();
        this.onReset();
      }
      return;
    }

    if (k === 'z' || k === 'Z' || k === 'Backspace') {
      e.preventDefault();
      if (e.repeat) return;
      this.onUndo();
      return;
    }

    if (k === 'r' || k === 'R') {
      e.preventDefault();
      if (e.repeat) return;
      this.onReset();
      return;
    }

    let dir: Direction | null = null;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') dir = 'LEFT';
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') dir = 'RIGHT';
    else if (k === 'ArrowUp' || k === 'w' || k === 'W') dir = 'UP';
    else if (k === 'ArrowDown' || k === 's' || k === 'S') dir = 'DOWN';

    if (dir) {
      e.preventDefault();
      if (e.repeat) return;
      this.onMove(dir);
    }
  };

  destroy(): void {
    this.surface.removeEventListener('pointerdown', this.handlePointerDown);
    this.win.removeEventListener('pointerup', this.handlePointerUp);
    this.win.removeEventListener('pointercancel', this.handlePointerCancel);
    this.win.removeEventListener('keydown', this.handleKeyDown);
    this.win.removeEventListener('blur', this.clearDrag);
    this.doc.removeEventListener('visibilitychange', this.handleVisibility);
  }
}
