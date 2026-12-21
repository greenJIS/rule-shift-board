import { computeActiveRules, createInitialState, stepMove, undoMove } from '../engine/sim';
import type { LessonDef } from '../engine/levels';
import type { GameState, LevelDef, RuleKind } from '../engine/types';
import { InputController, type TouchInputMode } from '../input/controller';
import { CanvasRenderer } from '../render/canvasRenderer';
import { RULE_META, type ResolvedTheme } from '../render/theme';
import type { SoundSynth } from '../audio/synth';
import { formatDuration } from '../utils/time';
import { ICONS } from './icons';

export type PlayMode = 'lesson' | 'campaign' | 'daily' | 'endless';

export interface GameViewSession {
  mode: PlayMode;
  level: LevelDef;
  lessonMeta?: LessonDef;
  lessonIndex?: number;
  campaignIndex?: number;
  dailyDateStr?: string;
}

export interface GameViewCallbacks {
  getTheme: () => ResolvedTheme;
  getInputMode: () => TouchInputMode;
  getReducedMotion: () => boolean;
  isMuted: () => boolean;
  synth: SoundSynth;
  onHome: () => void;
  onToggleTheme: () => void;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  onOpenModesOrLevels: () => void;
  onOpenGuide: () => void;
  onWin: (session: GameViewSession, finalState: GameState, elapsedMs: number) => void;
  onWinShare?: (session: GameViewSession, finalState: GameState, elapsedMs: number) => void;
  onActiveRulesChange?: (rules: ReadonlySet<RuleKind>) => void;
  onSelectLessonStep?: (idx: number) => void;
}

export class GameView {
  private parent: HTMLElement;
  private cb: GameViewCallbacks;
  private session: GameViewSession;
  private state: GameState;
  private renderer: CanvasRenderer | null = null;
  private input: InputController | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private rootEl: HTMLElement | null = null;
  private movesEl: HTMLElement | null = null;
  private timerEl: HTMLElement | null = null;
  private lessonPromptEl: HTMLElement | null = null;
  private undoBtn: HTMLButtonElement | null = null;
  private muteBtn: HTMLButtonElement | null = null;
  private themeBtn: HTMLButtonElement | null = null;
  private liveRegion: HTMLElement | null = null;
  private ruleBadges: HTMLElement[] = [];
  private winTimer: number | null = null;
  private timerInterval: number | null = null;
  private elapsedMs = 0;
  private lastTickAt: number | null = null;
  private finalTimeMs: number | null = null;

  constructor(parent: HTMLElement, session: GameViewSession, cb: GameViewCallbacks) {
    this.parent = parent;
    this.session = session;
    this.cb = cb;
    this.state = createInitialState(session.level);
    this.mount();
  }

  private mount(): void {
    this.parent.innerHTML = '';
    const view = document.createElement('main');
    view.className = 'game-view';
    this.rootEl = view;

    // Top Floating Pill
    const topPill = document.createElement('header');
    topPill.className = 'game-top-pill';
    topPill.innerHTML = `
      <div class="top-left-group">
        <button type="button" class="icon-btn" id="gv-home" aria-label="Back to Home">${ICONS.back}</button>
        <div class="game-title-meta">
          <span class="game-mode-name">${this.session.level.name}</span>
        </div>
      </div>
      <div class="top-right-group">
        <button type="button" class="icon-btn" id="gv-mute" aria-label="Toggle sound">
          ${this.cb.isMuted() ? ICONS.volumeOff : ICONS.volumeOn}
        </button>
        <button type="button" class="icon-btn" id="gv-theme" aria-label="Toggle dark or light theme">
          ${this.cb.getTheme() === 'dark' ? ICONS.sun : ICONS.moon}
        </button>
        <button type="button" class="icon-btn" id="gv-settings" aria-label="Open settings">
          ${ICONS.settings}
        </button>
      </div>
    `;
    view.appendChild(topPill);

    // Zen Stage (Banner/Stats | Mobile Rules | Flanks + Board | Action Dock)
    const stage = document.createElement('div');
    stage.className = 'zen-stage';

    // Mobile Rule Strip
    const mobileStrip = document.createElement('div');
    mobileStrip.className = 'mobile-rule-strip';
    mobileStrip.setAttribute('aria-label', 'Active rules');
    (['WRAP', 'PHASE', 'SLIDE', 'SPLIT'] as RuleKind[]).forEach((r) => {
      mobileStrip.appendChild(this.createRuleBadge(r, true));
    });

    // Interactive Lesson Banner spanning top of zen-stage above flanks + board
    if (this.session.mode === 'lesson' && this.session.lessonMeta) {
      const lm = this.session.lessonMeta;
      const banner = document.createElement('div');
      banner.className = 'lesson-banner';

      const promptWrap = document.createElement('div');
      promptWrap.className = 'lesson-prompt-text';
      promptWrap.innerHTML = `<strong>Tutorial ${lm.stepNum}/4:</strong> ${lm.prompt}`;
      this.lessonPromptEl = promptWrap;

      const stepsRow = document.createElement('div');
      stepsRow.className = 'lesson-steps';
      stepsRow.setAttribute('role', 'group');
      stepsRow.setAttribute('aria-label', 'Tutorial lessons');
      [0, 1, 2, 3].forEach((idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `lesson-step-btn${idx === (this.session.lessonIndex ?? 0) ? ' active' : ''}`;
        b.textContent = String(idx + 1);
        b.setAttribute('aria-label', `Lesson ${idx + 1}`);
        b.addEventListener('click', () => this.cb.onSelectLessonStep?.(idx));
        stepsRow.appendChild(b);
      });

      const skipBtn = document.createElement('button');
      skipBtn.type = 'button';
      skipBtn.id = 'gv-skip-tutorial';
      skipBtn.className = 'lesson-skip-btn';
      skipBtn.textContent = 'Skip';
      skipBtn.setAttribute('aria-label', 'Skip tutorial to Home');
      skipBtn.addEventListener('click', this.cb.onHome);
      stepsRow.appendChild(skipBtn);

      banner.appendChild(promptWrap);
      banner.appendChild(stepsRow);
      stage.appendChild(banner);
    } else {
      const statsBar = document.createElement('div');
      statsBar.className = 'stage-stats-bar';
      statsBar.setAttribute('aria-label', 'Run statistics');
      statsBar.innerHTML = `
        <div class="stage-stat-pill">
          <span class="stage-stat-label">MOVES</span>
          <strong class="stage-stat-value" id="gv-moves">0 / ${this.session.level.par}</strong>
        </div>
        <div class="stage-stat-pill">
          <span class="stage-stat-label">TIME</span>
          <strong class="stage-stat-value" id="gv-timer">00:00</strong>
        </div>
      `;
      stage.appendChild(statsBar);
    }

    stage.appendChild(mobileStrip);

    const leftFlank = document.createElement('div');
    leftFlank.className = 'rule-flank';
    leftFlank.appendChild(this.createRuleBadge('WRAP', false));
    leftFlank.appendChild(this.createRuleBadge('PHASE', false));

    const boardCol = document.createElement('div');
    boardCol.className = 'board-column';

    const boardWrap = document.createElement('div');
    boardWrap.className = 'board-wrap';
    const canvas = document.createElement('canvas');
    canvas.className = 'board-canvas';
    canvas.setAttribute('aria-label', `${this.session.level.name} 5 by 5 puzzle board`);
    boardWrap.appendChild(canvas);
    boardCol.appendChild(boardWrap);

    const rightFlank = document.createElement('div');
    rightFlank.className = 'rule-flank';
    rightFlank.appendChild(this.createRuleBadge('SLIDE', false));
    rightFlank.appendChild(this.createRuleBadge('SPLIT', false));

    stage.appendChild(leftFlank);
    stage.appendChild(boardCol);
    stage.appendChild(rightFlank);

    // Action Dock directly beneath the game board
    const modesLabel =
      this.session.mode === 'endless'
        ? 'New'
        : this.session.mode === 'campaign'
          ? 'Levels'
          : this.session.mode === 'daily'
            ? 'Archive'
            : 'Next';
    const dock = document.createElement('nav');
    dock.className = 'game-action-dock';
    dock.setAttribute('aria-label', 'Board controls');
    dock.innerHTML = `
      <button type="button" class="dock-btn" id="gv-undo">${ICONS.undo}<span>Undo</span></button>
      <button type="button" class="dock-btn" id="gv-reset">${ICONS.reset}<span>Reset</span></button>
      <button type="button" class="dock-btn" id="gv-guide">${ICONS.help}<span>Rules</span></button>
      <button type="button" class="dock-btn" id="gv-modes">${ICONS.grid}<span>${modesLabel}</span></button>
    `;
    stage.appendChild(dock);
    view.appendChild(stage);

    // Compact Footer Info Bar
    const footer = document.createElement('footer');
    footer.className = 'game-footer-info';
    footer.setAttribute('aria-label', 'Mode and controls information');
    const modeTag =
      this.session.mode === 'lesson'
        ? `TUTORIAL ${this.session.lessonMeta?.stepNum ?? 1}/4`
        : this.session.mode === 'campaign'
          ? `CAMPAIGN · CH ${Math.floor((this.session.campaignIndex ?? 0) / 6) + 1}`
          : this.session.mode === 'daily'
            ? `DAILY ${this.session.dailyDateStr ?? ''}`.trim()
            : 'ENDLESS LAB';
    footer.innerHTML = `
      <span class="footer-mode-pill">${modeTag} · PAR ${this.session.level.par}</span>
      <span class="footer-hint-text">Power sockets to shift rules · Reach EXIT</span>
      <span class="footer-keys-hint">Arrows/WASD or Swipe · Z Undo · R Reset</span>
    `;
    view.appendChild(footer);

    // ARIA live region
    const live = document.createElement('div');
    live.className = 'sr-only';
    live.setAttribute('aria-live', 'polite');
    view.appendChild(live);

    this.parent.appendChild(view);

    this.movesEl = view.querySelector('#gv-moves');
    this.timerEl = view.querySelector('#gv-timer');
    this.undoBtn = view.querySelector('#gv-undo');
    this.muteBtn = view.querySelector('#gv-mute');
    this.themeBtn = view.querySelector('#gv-theme');
    this.liveRegion = live;

    // Renderer setup
    this.renderer = new CanvasRenderer(canvas);
    this.renderer.setTheme(this.cb.getTheme());
    this.renderer.setReducedMotion(this.cb.getReducedMotion());
    if (this.session.lessonMeta) {
      this.renderer.setCueCell(this.session.lessonMeta.cueCell);
    }
    this.renderer.renderStatic(this.session.level, this.state);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.renderer?.resize());
      this.resizeObserver.observe(boardWrap);
    }
    requestAnimationFrame(() => this.renderer?.resize());

    // Input controller
    this.input = new InputController({
      surface: canvas,
      inputMode: this.cb.getInputMode(),
      getHero: () => this.state.hero,
      isModalOpen: () => Boolean(document.querySelector('dialog[open]')),
      isWon: () => this.state.won,
      onFirstGesture: () => this.cb.synth.unlock(),
      onMove: (dir) => this.handleMove(dir),
      onUndo: () => this.handleUndo(),
      onReset: () => this.resetBoard(),
      onToggleMute: () => {
        this.cb.onToggleMute();
        this.syncHeaderIcons();
      },
      onWinShare: () => {
        if (this.state.won) this.cb.onWinShare?.(this.session, this.state, this.getElapsedMs());
      },
    });

    // Buttons
    view.querySelector('#gv-home')?.addEventListener('click', this.cb.onHome);
    view.querySelector('#gv-settings')?.addEventListener('click', this.cb.onOpenSettings);
    this.themeBtn?.addEventListener('click', () => {
      this.cb.onToggleTheme();
      this.syncHeaderIcons();
    });
    this.muteBtn?.addEventListener('click', () => {
      this.cb.onToggleMute();
      this.syncHeaderIcons();
    });
    this.undoBtn?.addEventListener('click', () => this.handleUndo());
    view.querySelector('#gv-reset')?.addEventListener('click', () => this.resetBoard());
    view.querySelector('#gv-guide')?.addEventListener('click', this.cb.onOpenGuide);
    view.querySelector('#gv-modes')?.addEventListener('click', this.cb.onOpenModesOrLevels);

    this.syncHud();
    if (this.session.mode !== 'lesson') {
      this.startTimer();
    }
  }

  private handleVisibilityChange = (): void => {
    this.syncTimerState();
  };

  private startTimer(): void {
    this.elapsedMs = 0;
    this.finalTimeMs = null;
    this.lastTickAt = performance.now();
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    if (this.timerInterval === null) {
      this.timerInterval = window.setInterval(() => {
        this.syncTimerState();
        this.syncTimerDisplay();
      }, 250);
    }
    this.syncTimerState();
    this.syncTimerDisplay();
  }

  private stopTimerInterval(): void {
    if (this.timerInterval !== null) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private syncTimerState(): void {
    if (this.state.won) {
      if (this.lastTickAt !== null) {
        this.elapsedMs += Math.max(0, performance.now() - this.lastTickAt);
        this.lastTickAt = null;
      }
      return;
    }
    const shouldPause = document.hidden || Boolean(document.querySelector('dialog[open]'));
    if (shouldPause) {
      if (this.lastTickAt !== null) {
        this.elapsedMs += Math.max(0, performance.now() - this.lastTickAt);
        this.lastTickAt = null;
      }
    } else if (this.lastTickAt === null) {
      this.lastTickAt = performance.now();
    }
  }

  getElapsedMs(): number {
    if (this.finalTimeMs !== null) return this.finalTimeMs;
    if (this.lastTickAt !== null) {
      return Math.round(this.elapsedMs + Math.max(0, performance.now() - this.lastTickAt));
    }
    return Math.round(this.elapsedMs);
  }

  private syncTimerDisplay(): void {
    if (this.timerEl) {
      this.timerEl.textContent = formatDuration(this.getElapsedMs());
    }
  }

  private createRuleBadge(rule: RuleKind, compact: boolean): HTMLElement {
    const meta = RULE_META[rule];
    const el = document.createElement('div');
    el.className = 'rule-badge';
    el.dataset.rule = rule;
    el.innerHTML = compact
      ? `<span>${meta.symbol}</span><strong>${meta.label}</strong>`
      : `<span style="font-size:16px">${meta.symbol}</span><strong>${meta.label}</strong><span class="rule-state">OFF</span>`;
    this.ruleBadges.push(el);
    return el;
  }

  private handleMove(dir: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT'): void {
    if (this.state.won) return;
    const prev = this.state;
    const res = stepMove(this.session.level, prev, dir);
    if (!res.moved) {
      this.cb.synth.play('wall');
      return;
    }

    this.state = res.state;
    this.renderer?.animateMove(this.session.level, prev, res);

    if (res.won) {
      this.cb.synth.play('win');
    } else if (res.activatedRules.length > 0) {
      this.cb.synth.play('ruleOn');
    } else if (res.deactivatedRules.length > 0) {
      this.cb.synth.play('ruleOff');
    } else if (res.wrapped) {
      this.cb.synth.play('wrap');
    } else {
      this.cb.synth.play('step');
    }

    this.syncHud();

    if (this.liveRegion) {
      const rules = [...computeActiveRules(this.state.blocks, this.session.level.sockets)];
      const ruleTxt = rules.length > 0 ? `Active rules: ${rules.join(', ')}.` : 'No rules active.';
      this.liveRegion.textContent = res.won
        ? `Board cleared in ${this.state.moves} moves.`
        : `Move ${this.state.moves}. ${ruleTxt}`;
    }

    if (res.won) {
      this.finalTimeMs = this.getElapsedMs();
      this.lastTickAt = null;
      this.syncTimerDisplay();
      const solvedMs = this.finalTimeMs;
      this.winTimer = window.setTimeout(
        () => {
          this.winTimer = null;
          this.cb.onWin(this.session, this.state, solvedMs);
        },
        this.cb.getReducedMotion() ? 40 : 160,
      );
    }
  }

  private handleUndo(): void {
    if (this.state.won || this.state.history.length === 0) return;
    this.state = undoMove(this.state);
    this.cb.synth.play('step');
    this.renderer?.renderStatic(this.session.level, this.state);
    this.syncHud();
  }

  resetBoard(): void {
    if (this.winTimer !== null) {
      clearTimeout(this.winTimer);
      this.winTimer = null;
    }
    this.elapsedMs = 0;
    this.finalTimeMs = null;
    this.lastTickAt = document.hidden || Boolean(document.querySelector('dialog[open]')) ? null : performance.now();
    this.state = createInitialState(this.session.level);
    this.cb.synth.play('step');
    this.renderer?.renderStatic(this.session.level, this.state);
    this.syncHud();
    this.syncTimerDisplay();
  }

  private syncHud(): void {
    if (this.movesEl) {
      this.movesEl.textContent = `${this.state.moves} / ${this.session.level.par}`;
    }
    if (this.undoBtn) {
      this.undoBtn.disabled = this.state.won || this.state.history.length === 0;
    }
    const active = computeActiveRules(this.state.blocks, this.session.level.sockets);
    this.cb.onActiveRulesChange?.(active);
    const availableRules = new Set(this.session.level.blocks.map((b) => b.rule));
    for (const badge of this.ruleBadges) {
      const r = badge.dataset.rule as RuleKind;
      const isAvail = availableRules.has(r);
      const isOn = active.has(r);
      badge.classList.toggle('active', isOn);
      badge.classList.toggle('unavailable', !isAvail);
      const st = badge.querySelector('.rule-state');
      if (st) st.textContent = isOn ? 'ON' : isAvail ? 'OFF' : '—';
    }
    if (this.session.lessonMeta) {
      const lm = this.session.lessonMeta;
      if (!active.has(lm.ruleFocus)) {
        this.renderer?.setCueCell(lm.cueCell);
        if (this.lessonPromptEl) {
          this.lessonPromptEl.innerHTML = `<strong>Tutorial ${lm.stepNum}/4:</strong> ${lm.prompt}`;
        }
      } else {
        const emptySock = this.session.level.sockets.find(
          (s) => !this.state.blocks.some((b) => b.x === s.x && b.y === s.y),
        );
        this.renderer?.setCueCell(emptySock ?? this.session.level.goal);
        if (this.lessonPromptEl) {
          this.lessonPromptEl.innerHTML = emptySock
            ? `<strong>Tutorial ${lm.stepNum}/4:</strong> ${lm.ruleFocus} active! Power the next socket.`
            : `<strong>Tutorial ${lm.stepNum}/4:</strong> ${lm.ruleFocus} active! Now reach <strong>EXIT</strong>.`;
        }
      }
    }
  }

  syncSettings(theme: ResolvedTheme, inputMode: TouchInputMode, reducedMotion: boolean): void {
    this.renderer?.setTheme(theme);
    this.renderer?.setReducedMotion(reducedMotion);
    this.input?.setInputMode(inputMode);
    this.syncHeaderIcons();
  }

  syncHeaderIcons(): void {
    if (this.themeBtn) {
      this.themeBtn.innerHTML = this.cb.getTheme() === 'dark' ? ICONS.sun : ICONS.moon;
    }
    if (this.muteBtn) {
      this.muteBtn.innerHTML = this.cb.isMuted() ? ICONS.volumeOff : ICONS.volumeOn;
    }
  }

  destroy(): void {
    if (this.winTimer !== null) {
      clearTimeout(this.winTimer);
      this.winTimer = null;
    }
    this.stopTimerInterval();
    this.input?.destroy();
    this.renderer?.destroy();
    this.resizeObserver?.disconnect();
    this.rootEl?.remove();
  }
}
