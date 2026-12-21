import { describe, expect, it } from 'vitest';
import { InputController } from '../controller';
import type { Direction } from '../../engine/types';

function createFakeTarget() {
  const listeners = new Map<string, Set<(e: unknown) => void>>();
  return {
    addEventListener(type: string, fn: (e: unknown) => void) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: (e: unknown) => void) {
      listeners.get(type)?.delete(fn);
    },
    dispatch(type: string, event: unknown) {
      for (const fn of listeners.get(type) ?? []) fn(event);
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 250, height: 250, right: 250, bottom: 250 };
    },
  };
}

describe('InputController', () => {
  it('ignores KeyboardEvent.repeat on movement keys and calls preventDefault on Arrows', () => {
    const canvas = createFakeTarget();
    const win = createFakeTarget();
    const doc = createFakeTarget();
    const moves: Direction[] = [];
    let prevented = 0;

    const ctrl = new InputController({
      surface: canvas as unknown as HTMLElement,
      win: win as unknown as Window,
      doc: doc as unknown as Document,
      inputMode: 'swipe-tap',
      getHero: () => ({ x: 1, y: 2 }),
      onMove: (d) => moves.push(d),
      onUndo: () => {},
      onReset: () => {},
      onToggleMute: () => {},
    });

    win.dispatch('keydown', {
      key: 'ArrowRight',
      repeat: false,
      preventDefault: () => { prevented += 1; },
    });
    win.dispatch('keydown', {
      key: 'ArrowRight',
      repeat: true,
      preventDefault: () => { prevented += 1; },
    });
    win.dispatch('keydown', {
      key: 'w',
      repeat: false,
      preventDefault: () => { prevented += 1; },
    });

    expect(moves).toEqual(['RIGHT', 'UP']);
    expect(prevented).toBe(3);
    ctrl.destroy();
  });

  it('dispatches undo, reset, mute, swipe, and respects swipe-only vs swipe-tap', () => {
    const canvas = createFakeTarget();
    const win = createFakeTarget();
    const doc = createFakeTarget();
    const moves: Direction[] = [];
    let undos = 0;
    let resets = 0;
    let mutes = 0;

    const ctrl = new InputController({
      surface: canvas as unknown as HTMLElement,
      win: win as unknown as Window,
      doc: doc as unknown as Document,
      inputMode: 'swipe-tap',
      getHero: () => ({ x: 1, y: 2 }), // cell size 50 => hero center (50..100, 100..150)
      onMove: (d) => moves.push(d),
      onUndo: () => { undos += 1; },
      onReset: () => { resets += 1; },
      onToggleMute: () => { mutes += 1; },
    });

    win.dispatch('keydown', { key: 'z', repeat: false, preventDefault: () => {} });
    win.dispatch('keydown', { key: 'Backspace', repeat: false, preventDefault: () => {} });
    win.dispatch('keydown', { key: 'r', repeat: false, preventDefault: () => {} });
    win.dispatch('keydown', { key: 'm', repeat: false, preventDefault: () => {} });
    expect({ undos, resets, mutes }).toEqual({ undos: 2, resets: 1, mutes: 1 });

    // Swipe right >= 22px
    canvas.dispatch('pointerdown', { pointerId: 1, button: 0, pointerType: 'mouse', clientX: 20, clientY: 120 });
    win.dispatch('pointerup', { pointerId: 1, clientX: 60, clientY: 125 });
    expect(moves).toEqual(['RIGHT']);

    // Tap to right of hero (cell 4,2 => x=220, y=120) when swipe-tap active
    canvas.dispatch('pointerdown', { pointerId: 2, button: 0, pointerType: 'mouse', clientX: 220, clientY: 120 });
    win.dispatch('pointerup', { pointerId: 2, clientX: 222, clientY: 120 });
    expect(moves).toEqual(['RIGHT', 'RIGHT']);

    // Switch to swipe-only: small tap should be ignored
    ctrl.setInputMode('swipe-only');
    canvas.dispatch('pointerdown', { pointerId: 3, button: 0, pointerType: 'mouse', clientX: 220, clientY: 120 });
    win.dispatch('pointerup', { pointerId: 3, clientX: 222, clientY: 120 });
    expect(moves).toEqual(['RIGHT', 'RIGHT']);

    // Blur resets in-progress drag
    canvas.dispatch('pointerdown', { pointerId: 4, button: 0, pointerType: 'mouse', clientX: 20, clientY: 120 });
    win.dispatch('blur', {});
    win.dispatch('pointerup', { pointerId: 4, clientX: 90, clientY: 120 });
    expect(moves).toEqual(['RIGHT', 'RIGHT']);

    // Right-click (button 2) mouse press is ignored
    canvas.dispatch('pointerdown', { pointerId: 5, button: 2, pointerType: 'mouse', clientX: 20, clientY: 120 });
    win.dispatch('pointerup', { pointerId: 5, clientX: 90, clientY: 120 });
    expect(moves).toEqual(['RIGHT', 'RIGHT']);

    // Space & repeated Backspace still call preventDefault
    let extraPrevent = 0;
    win.dispatch('keydown', { key: ' ', repeat: false, preventDefault: () => { extraPrevent += 1; } });
    win.dispatch('keydown', { key: 'Backspace', repeat: true, preventDefault: () => { extraPrevent += 1; } });
    expect(extraPrevent).toBe(2);

    // pointercancel clears in-progress drag
    canvas.dispatch('pointerdown', { pointerId: 6, button: 0, pointerType: 'touch', clientX: 20, clientY: 120 });
    win.dispatch('pointercancel', { pointerId: 6 });
    win.dispatch('pointerup', { pointerId: 6, clientX: 90, clientY: 120 });
    expect(moves).toEqual(['RIGHT', 'RIGHT']);

    ctrl.destroy();
  });

  it('respects isModalOpen and routes Enter/C/R when isWon is true', () => {
    const canvas = createFakeTarget();
    const win = createFakeTarget();
    const doc = createFakeTarget();
    let modalOpen = true;
    let won = false;
    let shares = 0;
    let resets = 0;
    const moves: Direction[] = [];

    const ctrl = new InputController({
      surface: canvas as unknown as HTMLElement,
      win: win as unknown as Window,
      doc: doc as unknown as Document,
      inputMode: 'swipe-tap',
      getHero: () => ({ x: 1, y: 2 }),
      isModalOpen: () => modalOpen,
      isWon: () => won,
      onMove: (d) => moves.push(d),
      onUndo: () => {},
      onReset: () => { resets += 1; },
      onToggleMute: () => {},
      onWinShare: () => { shares += 1; },
    });

    win.dispatch('keydown', { key: 'ArrowRight', repeat: false, preventDefault: () => {} });
    expect(moves).toEqual([]);

    modalOpen = false;
    won = true;
    win.dispatch('keydown', { key: 'ArrowRight', repeat: false, preventDefault: () => {} });
    win.dispatch('keydown', { key: 'c', repeat: false, preventDefault: () => {} });
    win.dispatch('keydown', { key: 'Enter', repeat: false, preventDefault: () => {} });
    win.dispatch('keydown', { key: 'r', repeat: false, preventDefault: () => {} });
    expect(moves).toEqual([]);
    expect(shares).toBe(2);
    expect(resets).toBe(1);

    ctrl.destroy();
  });
});
