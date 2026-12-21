import { getDailyNumber, getDateFromDailyNumber } from '../engine/generator';
import { CAMPAIGN_CHAPTERS } from '../engine/levels';
import type { RuleKind } from '../engine/types';
import { RULE_META, type ResolvedTheme, type ThemeMode } from '../render/theme';
import {
  sortLeaderboardEntries,
  type LeaderboardMode,
  type LeaderboardSort,
  type SaveData,
  type SettingsState,
} from '../storage/persistence';
import { formatDuration } from '../utils/time';
import { ICONS } from './icons';
import { createAnimatedPillGroup } from './pills';
import { formatTimelineStrip } from './shareCard';
import {
  canvasToPngBlob,
  copyShareCardImage,
  downloadShareCardImage,
  renderShareCardCanvas,
  type ShareImagePayload,
} from './shareImageCards';

function attachLightDismissFallback(dialog: HTMLDialogElement): void {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  let pressedOutside = false;
  const isOutside = (e: PointerEvent) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  dialog.addEventListener('pointerdown', (e) => {
    pressedOutside = isOutside(e);
  });
  dialog.addEventListener('pointerup', (e) => {
    if (pressedOutside && isOutside(e)) dialog.close();
  });
}

function createModalDialog(id: string, titleId: string, titleText: string): {
  dialog: HTMLDialogElement;
  body: HTMLElement;
} {
  const dialog = document.createElement('dialog');
  dialog.id = id;
  dialog.className = 'app-dialog';
  dialog.setAttribute('closedby', 'any');
  dialog.setAttribute('aria-labelledby', titleId);

  const head = document.createElement('div');
  head.className = 'dialog-head';
  head.innerHTML = `<h1 id="${titleId}">${titleText}</h1>`;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'icon-btn';
  closeBtn.setAttribute('aria-label', 'Close dialog');
  closeBtn.innerHTML = ICONS.close;
  closeBtn.addEventListener('click', () => dialog.close());
  head.appendChild(closeBtn);

  const body = document.createElement('div');
  body.className = 'dialog-body';

  dialog.appendChild(head);
  dialog.appendChild(body);
  attachLightDismissFallback(dialog);
  return { dialog, body };
}

export interface WelcomeTutorialOptions {
  onPlayTutorial: () => void;
  onSkipToHome: () => void;
}

export function openWelcomeTutorialDialog(parent: HTMLElement, opts: WelcomeTutorialOptions): void {
  const existing = parent.querySelector('#welcome-dialog') as HTMLDialogElement | null;
  if (existing) existing.remove();

  const { dialog, body } = createModalDialog('welcome-dialog', 'welcome-title', 'WELCOME TO RULE-SHIFT');
  dialog.classList.add('welcome-dialog');

  const chips = document.createElement('div');
  chips.className = 'welcome-chips';
  (['WRAP', 'PHASE', 'SLIDE', 'SPLIT'] as RuleKind[]).forEach((r) => {
    const meta = RULE_META[r];
    const badge = document.createElement('span');
    badge.className = 'welcome-chip mono';
    badge.dataset.rule = r;
    badge.textContent = `${meta.symbol} ${meta.label}`;
    chips.appendChild(badge);
  });

  const desc = document.createElement('p');
  desc.className = 'welcome-desc';
  desc.textContent =
    'Push rule chips onto sockets to rewrite board physics live. Try the 4 quick interactive lessons or jump straight to Home.';

  const actions = document.createElement('div');
  actions.className = 'welcome-actions';

  let choseTutorial = false;

  const tutBtn = document.createElement('button');
  tutBtn.type = 'button';
  tutBtn.id = 'welcome-tutorial-btn';
  tutBtn.className = 'primary-cta';
  tutBtn.autofocus = true;
  tutBtn.textContent = 'Play Interactive Tutorial →';
  tutBtn.addEventListener('click', () => {
    choseTutorial = true;
    dialog.close();
    opts.onPlayTutorial();
  });

  const skipBtn = document.createElement('button');
  skipBtn.type = 'button';
  skipBtn.id = 'welcome-skip-btn';
  skipBtn.className = 'secondary-btn';
  skipBtn.textContent = 'Go to Game Home';
  skipBtn.addEventListener('click', () => {
    dialog.close();
  });

  actions.appendChild(tutBtn);
  actions.appendChild(skipBtn);

  body.appendChild(chips);
  body.appendChild(desc);
  body.appendChild(actions);

  dialog.addEventListener('close', () => {
    dialog.remove();
    if (!choseTutorial) {
      opts.onSkipToHome();
    }
  });
  parent.appendChild(dialog);
  dialog.showModal();
}

export interface SettingsDialogHooks {
  getSettings: () => SettingsState;
  onUpdate: (patch: Partial<SettingsState>) => void;
  onResetProgress: () => void;
}

export function openSettingsDialog(parent: HTMLElement, hooks: SettingsDialogHooks): void {
  const existing = parent.querySelector('#settings-dialog') as HTMLDialogElement | null;
  if (existing) existing.remove();

  const { dialog, body } = createModalDialog('settings-dialog', 'settings-title', 'SETTINGS');
  let confirmReset = false;
  const syncFns: (() => void)[] = [];
  const s = hooks.getSettings();

  const addSegmented = <T extends string>(
    label: string,
    options: { value: T; text: string }[],
    current: T,
    autofocusVal: T | undefined,
    onPick: (val: T) => void,
  ) => {
    const row = document.createElement('div');
    row.className = 'setting-row';
    const span = document.createElement('span');
    span.textContent = label;
    const { el: seg, sync } = createAnimatedPillGroup({
      className: 'segmented',
      options,
      current,
      autofocusValue: autofocusVal,
      onChange: onPick,
    });
    syncFns.push(sync);
    row.appendChild(span);
    row.appendChild(seg);
    body.appendChild(row);
  };

  addSegmented<ThemeMode>(
    'Theme',
    [
      { value: 'dark', text: 'Dark' },
      { value: 'light', text: 'Light' },
      { value: 'auto', text: 'Auto' },
    ],
    s.theme,
    s.theme,
    (theme) => hooks.onUpdate({ theme }),
  );

  addSegmented<'on' | 'off'>(
    'Sound FX',
    [
      { value: 'on', text: 'On' },
      { value: 'off', text: 'Mute' },
    ],
    s.sound ? 'on' : 'off',
    undefined,
    (v) => hooks.onUpdate({ sound: v === 'on' }),
  );

  addSegmented<SettingsState['inputMode']>(
    'Touch Input',
    [
      { value: 'swipe-tap', text: 'Swipe + Tap' },
      { value: 'swipe-only', text: 'Swipe Only' },
    ],
    s.inputMode,
    undefined,
    (inputMode) => hooks.onUpdate({ inputMode }),
  );

  addSegmented<SettingsState['motion']>(
    'Motion',
    [
      { value: 'smooth', text: 'Smooth' },
      { value: 'reduced', text: 'Reduced' },
    ],
    s.motion,
    undefined,
    (motion) => hooks.onUpdate({ motion }),
  );

  // Save data reset row (non-shifting two-step confirm)
  const resetRow = document.createElement('div');
  resetRow.className = 'setting-row';
  const resetLabel = document.createElement('span');
  resetLabel.textContent = 'Save Data';
  const resetControls = document.createElement('div');
  resetControls.style.display = 'flex';
  resetControls.style.gap = '8px';

  const renderResetControls = () => {
    resetControls.innerHTML = '';
    if (!confirmReset) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'danger-btn';
      btn.textContent = 'Reset Progress';
      btn.addEventListener('click', () => {
        confirmReset = true;
        renderResetControls();
      });
      resetControls.appendChild(btn);
    } else {
      const confirmBtn = document.createElement('button');
      confirmBtn.type = 'button';
      confirmBtn.className = 'danger-btn';
      confirmBtn.textContent = 'Confirm Erase';
      confirmBtn.addEventListener('click', () => {
        hooks.onResetProgress();
        confirmReset = false;
        dialog.close();
      });
      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'secondary-btn';
      cancelBtn.textContent = 'Keep';
      cancelBtn.addEventListener('click', () => {
        confirmReset = false;
        renderResetControls();
      });
      resetControls.appendChild(confirmBtn);
      resetControls.appendChild(cancelBtn);
    }
  };

  renderResetControls();
  resetRow.appendChild(resetLabel);
  resetRow.appendChild(resetControls);
  body.appendChild(resetRow);

  dialog.addEventListener('close', () => dialog.remove());
  parent.appendChild(dialog);
  dialog.showModal();
  requestAnimationFrame(() => syncFns.forEach((fn) => fn()));
}

export function openCampaignDialog(
  parent: HTMLElement,
  save: SaveData,
  currentLevelId: string | null,
  onSelectLevel: (index: number) => void,
): void {
  const existing = parent.querySelector('#campaign-dialog') as HTMLDialogElement | null;
  if (existing) existing.remove();

  const { dialog, body } = createModalDialog('campaign-dialog', 'campaign-title', 'CAMPAIGN CHAPTERS');
  let activeChap = 0;
  if (currentLevelId) {
    const idx = CAMPAIGN_CHAPTERS.findIndex((c) => c.levels.some((l) => l.id === currentLevelId));
    if (idx >= 0) activeChap = idx;
  }

  const contentWrap = document.createElement('div');
  contentWrap.className = 'modal-tab-panel';

  const renderChapterContent = () => {
    contentWrap.innerHTML = '';
    const chap = CAMPAIGN_CHAPTERS[activeChap];
    const chapInfo = document.createElement('div');
    chapInfo.className = 'mono';
    chapInfo.style.fontSize = '13px';
    chapInfo.style.color = 'var(--text-muted)';
    chapInfo.textContent = `${chap.title} — ${chap.subtitle}`;

    const grid = document.createElement('div');
    grid.className = 'level-grid';

    const baseOffset = activeChap * 6;
    chap.levels.forEach((lv, localIdx) => {
      const globalIdx = baseOffset + localIdx;
      const unlocked = globalIdx <= save.campaign.unlockedIndex;
      const stars = save.campaign.stars[lv.id] ?? 0;
      const best = save.campaign.bestMoves[lv.id];
      const bestTime = save.campaign.bestTimes[lv.id];
      const scoreText =
        best !== undefined
          ? `${best}/${lv.par}${bestTime !== undefined ? ` · ${formatDuration(bestTime, { tenths: true })}` : ''}`
          : `Par ${lv.par}`;

      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = `level-tile${lv.id === currentLevelId ? ' current' : ''}`;
      tile.disabled = !unlocked;
      const starStr = stars > 0 ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : '☆☆☆';
      tile.innerHTML = `
        <strong>${globalIdx + 1}. ${lv.name}</strong>
        <span style="color:var(--amber)">${unlocked ? starStr : 'LOCKED'}</span>
        <span>${scoreText}</span>
      `;
      tile.addEventListener('click', () => {
        dialog.close();
        onSelectLevel(globalIdx);
      });
      grid.appendChild(tile);
    });

    contentWrap.appendChild(chapInfo);
    contentWrap.appendChild(grid);
  };

  const { el: tabs, sync: syncTabs } = createAnimatedPillGroup({
    className: 'chapter-tabs',
    options: CAMPAIGN_CHAPTERS.map((ch, idx) => ({ value: String(idx), text: `Ch ${ch.number}` })),
    current: String(activeChap),
    autofocusValue: String(activeChap),
    onChange: (val) => {
      activeChap = Number(val);
      renderChapterContent();
    },
  });

  body.appendChild(tabs);
  body.appendChild(contentWrap);
  renderChapterContent();
  dialog.addEventListener('close', () => dialog.remove());
  parent.appendChild(dialog);
  dialog.showModal();
  requestAnimationFrame(syncTabs);
}

export function openArchiveDialog(
  parent: HTMLElement,
  save: SaveData,
  todayUtc: string,
  onSelectDate: (dateStr: string) => void,
): void {
  const existing = parent.querySelector('#archive-dialog') as HTMLDialogElement | null;
  if (existing) existing.remove();

  const { dialog, body } = createModalDialog('archive-dialog', 'archive-title', 'DAILY ARCHIVE');
  const maxNum = getDailyNumber(todayUtc);
  const list = document.createElement('div');
  list.className = 'archive-list';

  for (let n = maxNum; n >= 1; n--) {
    const dateStr = getDateFromDailyNumber(n);
    const rec = save.daily.records[dateStr];
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'archive-row';
    if (n === maxNum) row.autofocus = true;
    const status = rec
      ? `✓ ${rec.officialMoves}/${rec.par}${rec.officialTimeMs !== null ? ` · ${formatDuration(rec.officialTimeMs, { tenths: true })}` : ''}`
      : n === maxNum
        ? 'TODAY'
        : 'PLAY';
    row.innerHTML = `
      <span>#${String(n).padStart(3, '0')} · ${dateStr}</span>
      <span style="color:${rec ? 'var(--emerald)' : 'var(--accent)'}">${status}</span>
    `;
    row.addEventListener('click', () => {
      dialog.close();
      onSelectDate(dateStr);
    });
    list.appendChild(row);
  }

  body.appendChild(list);
  dialog.addEventListener('close', () => dialog.remove());
  parent.appendChild(dialog);
  dialog.showModal();
}

export function openRulesGuideDialog(parent: HTMLElement, onStartTutorial?: () => void): void {
  const existing = parent.querySelector('#guide-dialog') as HTMLDialogElement | null;
  if (existing) existing.remove();

  const { dialog, body } = createModalDialog('guide-dialog', 'guide-title', 'RULE MATRIX');
  const rules: RuleKind[] = ['WRAP', 'PHASE', 'SLIDE', 'SPLIT'];
  for (const r of rules) {
    const meta = RULE_META[r];
    const row = document.createElement('div');
    row.className = 'setting-row';
    row.innerHTML = `
      <div>
        <strong class="mono">${meta.symbol} ${meta.label}</strong>
        <div style="font-size:13px;color:var(--text-muted);margin-top:2px">${meta.description}</div>
      </div>
      <span class="mono" style="font-size:18px">${meta.emoji}</span>
    `;
    body.appendChild(row);
  }
  if (onStartTutorial) {
    const tutBtn = document.createElement('button');
    tutBtn.type = 'button';
    tutBtn.className = 'primary-cta';
    tutBtn.style.width = '100%';
    tutBtn.textContent = 'Start Interactive Tutorial →';
    tutBtn.addEventListener('click', () => {
      dialog.close();
      onStartTutorial();
    });
    body.appendChild(tutBtn);
  }
  dialog.addEventListener('close', () => dialog.remove());
  parent.appendChild(dialog);
  dialog.showModal();
}

export interface WinShareImageConfig {
  payload: ShareImagePayload;
  theme: ResolvedTheme;
  filename: string;
}

export interface WinDialogOptions {
  title: string;
  moves: number;
  timeMs: number;
  par: number;
  stars: number;
  timeline: RuleKind[][];
  isDaily: boolean;
  isLiveToday: boolean;
  officialLocked?: { moves: number; timeMs?: number | null; par: number; timeline: RuleKind[][] } | null;
  shareImage?: WinShareImageConfig;
  shareText?: string;
  nextLabel?: string;
  onNext?: () => void;
  onReplay: () => void;
  onShare?: () => Promise<boolean> | boolean | void;
  onShowToast?: (msg: string) => void;
  onOpenLeaderboard?: () => void;
  onHome: () => void;
}

export function openShareCardDialog(
  parent: HTMLElement,
  opts: Pick<WinDialogOptions, 'title' | 'shareImage' | 'shareText' | 'onShare' | 'onShowToast'>,
): HTMLDialogElement {
  const existing = parent.querySelector('#share-card-dialog') as HTMLDialogElement | null;
  if (existing) existing.remove();

  const { dialog, body } = createModalDialog('share-card-dialog', 'share-card-title', 'SHARE RESULT');

  let canvasEl: HTMLCanvasElement | null = null;
  let copyImgBtnEl: HTMLButtonElement | null = null;
  const actionsRow = document.createElement('div');
  actionsRow.className = 'win-share-card-actions';

  if (opts.shareImage) {
    const cfg = opts.shareImage;
    const canvas = document.createElement('canvas');
    canvas.className = 'share-modal-canvas';
    canvas.setAttribute('aria-label', `${opts.title} result image card`);
    renderShareCardCanvas(canvas, cfg.payload, cfg.theme);
    canvasEl = canvas;
    body.appendChild(canvas);

    const copyImgBtn = document.createElement('button');
    copyImgBtn.type = 'button';
    copyImgBtn.id = 'share-copy-img-btn';
    copyImgBtn.className = 'primary-cta';
    copyImgBtn.autofocus = true;
    copyImgBtn.textContent = 'Copy Image';
    copyImgBtn.addEventListener('click', async () => {
      copyImgBtn.textContent = 'Copying...';
      const ok = await copyShareCardImage(canvas);
      copyImgBtn.textContent = ok ? 'Copied ✓' : 'Save PNG →';
      opts.onShowToast?.(ok ? 'Image card copied — paste anywhere!' : 'Clipboard blocked — use Save PNG.');
      window.setTimeout(() => {
        copyImgBtn.textContent = 'Copy Image';
      }, 2000);
    });
    copyImgBtnEl = copyImgBtn;
    actionsRow.appendChild(copyImgBtn);

    const dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.id = 'share-dl-img-btn';
    dlBtn.className = 'secondary-btn';
    dlBtn.textContent = 'Save PNG';
    dlBtn.addEventListener('click', () => {
      downloadShareCardImage(canvas, cfg.filename);
      opts.onShowToast?.('Saved share card PNG!');
    });
    actionsRow.appendChild(dlBtn);
  } else if (opts.shareText) {
    const preview = document.createElement('textarea');
    preview.className = 'win-share-preview mono';
    preview.readOnly = true;
    preview.rows = 3;
    preview.value = opts.shareText;
    preview.setAttribute('aria-label', 'Shareable result text');
    preview.addEventListener('click', () => preview.select());
    body.appendChild(preview);
  }

  if (opts.onShare) {
    const copyTxtBtn = document.createElement('button');
    copyTxtBtn.type = 'button';
    copyTxtBtn.id = 'share-copy-text-btn';
    copyTxtBtn.className = 'secondary-btn';
    copyTxtBtn.textContent = 'Copy Text';
    copyTxtBtn.addEventListener('click', async () => {
      const ok = Boolean(await opts.onShare?.());
      copyTxtBtn.textContent = ok ? 'Text Copied ✓' : 'Copy Text';
      window.setTimeout(() => {
        copyTxtBtn.textContent = 'Copy Text';
      }, 2000);
    });
    actionsRow.appendChild(copyTxtBtn);
  }

  if (opts.shareImage && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const cfg = opts.shareImage;
    const nativeBtn = document.createElement('button');
    nativeBtn.type = 'button';
    nativeBtn.className = 'secondary-btn';
    nativeBtn.textContent = 'Share...';
    nativeBtn.addEventListener('click', async () => {
      if (!canvasEl) return;
      const blob = await canvasToPngBlob(canvasEl);
      try {
        if (blob && typeof File !== 'undefined') {
          const file = new File([blob], cfg.filename, { type: 'image/png' });
          if (!navigator.canShare || navigator.canShare({ files: [file] })) {
            await navigator.share({ title: 'Rule-Shift Board', text: opts.shareText, files: [file] });
            return;
          }
        }
        await navigator.share({ title: 'Rule-Shift Board', text: opts.shareText });
      } catch {
        // User cancelled share sheet
      }
    });
    actionsRow.appendChild(nativeBtn);
  }

  body.appendChild(actionsRow);
  dialog.addEventListener('close', () => dialog.remove());
  parent.appendChild(dialog);
  dialog.showModal();

  if (canvasEl) {
    void copyShareCardImage(canvasEl).then((copied) => {
      if (!dialog.isConnected) return;
      if (copied && copyImgBtnEl) {
        copyImgBtnEl.textContent = 'Copied ✓';
        window.setTimeout(() => {
          if (copyImgBtnEl?.isConnected) copyImgBtnEl.textContent = 'Copy Image';
        }, 2000);
      }
      opts.onShowToast?.(copied ? 'Image card copied — paste anywhere!' : 'Use Save PNG or Copy Text below.');
    });
  } else if (opts.onShare) {
    void opts.onShare();
  }

  return dialog;
}

export function openWinDialog(parent: HTMLElement, opts: WinDialogOptions): HTMLDialogElement {
  const existing = parent.querySelector('#win-dialog') as HTMLDialogElement | null;
  if (existing) existing.remove();

  const { dialog, body } = createModalDialog('win-dialog', 'win-title', 'BOARD CLEARED');
  const displayMoves = opts.officialLocked ? opts.officialLocked.moves : opts.moves;
  const displayPar = opts.officialLocked ? opts.officialLocked.par : opts.par;
  const displayTimeline = opts.officialLocked ? opts.officialLocked.timeline : opts.timeline;
  const officialTimeStr =
    opts.officialLocked && typeof opts.officialLocked.timeMs === 'number'
      ? ` · ${formatDuration(opts.officialLocked.timeMs, { tenths: true })}`
      : '';
  const starStr = '★'.repeat(opts.stars) + '☆'.repeat(3 - opts.stars);

  const summary = document.createElement('div');
  summary.style.textAlign = 'center';
  summary.innerHTML = `
    <div class="win-stars" aria-label="${opts.stars} out of 3 stars">${starStr}</div>
    <div style="font-size:18px;font-weight:800;margin-top:6px">${opts.title}</div>
    <div class="win-metrics">
      <div class="win-metric-pill">
        <span class="win-metric-label">MOVES</span>
        <strong>${opts.moves} / ${opts.par}</strong>
      </div>
      <div class="win-metric-pill">
        <span class="win-metric-label">TIME</span>
        <strong>${formatDuration(opts.timeMs, { tenths: true })}</strong>
      </div>
    </div>
    ${
      opts.officialLocked
        ? `<div class="mono" style="font-size:12px;color:var(--text-muted);margin-top:6px">Official #1: ${displayMoves}/${displayPar}${officialTimeStr}</div>`
        : ''
    }
    <div class="win-emoji-strip" style="margin-top:10px" aria-label="Rule sequence">${formatTimelineStrip(displayTimeline)}</div>
  `;

  const actions = document.createElement('div');
  actions.className = 'win-actions';

  const triggerShareModal = () => {
    if (!opts.shareImage && !opts.onShare) return;
    openShareCardDialog(parent, opts);
  };

  if (opts.shareImage || opts.onShare) {
    const shareBtn = document.createElement('button');
    shareBtn.type = 'button';
    shareBtn.id = 'win-share-btn';
    shareBtn.className = 'primary-cta';
    shareBtn.style.gridColumn = '1 / -1';
    shareBtn.innerHTML = `${ICONS.share} <span>Share Result</span>`;
    shareBtn.autofocus = true;
    shareBtn.addEventListener('click', triggerShareModal);
    actions.appendChild(shareBtn);
  }

  if (opts.onNext && opts.nextLabel) {
    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = opts.onShare ? 'secondary-btn' : 'primary-cta';
    nextBtn.textContent = opts.nextLabel;
    if (!opts.onShare) nextBtn.autofocus = true;
    nextBtn.addEventListener('click', () => {
      dialog.close();
      opts.onNext?.();
    });
    actions.appendChild(nextBtn);
  }

  const replayBtn = document.createElement('button');
  replayBtn.type = 'button';
  replayBtn.className = 'secondary-btn';
  replayBtn.textContent = opts.isDaily ? 'Practice Replay' : 'Replay';
  replayBtn.addEventListener('click', () => {
    dialog.close();
    opts.onReplay();
  });
  actions.appendChild(replayBtn);

  if (opts.onOpenLeaderboard) {
    const lbBtn = document.createElement('button');
    lbBtn.type = 'button';
    lbBtn.className = 'secondary-btn';
    lbBtn.innerHTML = `${ICONS.trophy} <span>Leaderboard</span>`;
    lbBtn.addEventListener('click', () => {
      dialog.close();
      opts.onOpenLeaderboard?.();
    });
    actions.appendChild(lbBtn);
  }

  const homeBtn = document.createElement('button');
  homeBtn.type = 'button';
  homeBtn.className = 'secondary-btn';
  homeBtn.textContent = 'Home';
  homeBtn.addEventListener('click', () => {
    dialog.close();
    opts.onHome();
  });
  actions.appendChild(homeBtn);

  body.appendChild(summary);
  body.appendChild(actions);
  if (opts.shareImage || opts.onShare) {
    dialog.addEventListener('keydown', (e) => {
      if ((e.key === 'c' || e.key === 'C') && !e.repeat) {
        e.preventDefault();
        triggerShareModal();
      }
    });
  }
  dialog.addEventListener('close', () => dialog.remove());
  parent.appendChild(dialog);
  dialog.showModal();
  return dialog;
}

export function openLeaderboardDialog(
  parent: HTMLElement,
  save: SaveData,
  initialMode: LeaderboardMode | 'all' = 'all',
): void {
  const existing = parent.querySelector('#leaderboard-dialog') as HTMLDialogElement | null;
  if (existing) existing.remove();

  const { dialog, body } = createModalDialog('leaderboard-dialog', 'leaderboard-title', 'LEADERBOARD');
  let modeFilter: LeaderboardMode | 'all' = initialMode;
  let sortBy: LeaderboardSort = 'moves-time';

  const { el: modeTabs, sync: syncModes } = createAnimatedPillGroup({
    className: 'chapter-tabs',
    options: [
      { value: 'all', text: 'All' },
      { value: 'daily', text: 'Daily' },
      { value: 'campaign', text: 'Campaign' },
      { value: 'endless', text: 'Endless' },
    ] as const,
    current: modeFilter,
    autofocusValue: modeFilter,
    onChange: (val) => {
      modeFilter = val;
      renderResults();
    },
  });

  const sortRow = document.createElement('div');
  sortRow.className = 'lb-sort-row';
  sortRow.innerHTML = `<span class="mono" style="font-size:12px;color:var(--text-muted)">RANK BY</span>`;
  const { el: sortSeg, sync: syncSort } = createAnimatedPillGroup({
    className: 'segmented',
    options: [
      { value: 'moves-time', text: 'Moves → Time' },
      { value: 'time', text: 'Fastest Time' },
    ] as const,
    current: sortBy,
    onChange: (val) => {
      sortBy = val;
      renderResults();
    },
  });
  sortRow.appendChild(sortSeg);

  const resultsWrap = document.createElement('div');
  resultsWrap.className = 'lb-results-wrap';

  const renderResults = () => {
    resultsWrap.innerHTML = '';

    const filtered =
      modeFilter === 'all'
        ? save.leaderboard
        : save.leaderboard.filter((entry) => entry.mode === modeFilter);
    const ranked = sortLeaderboardEntries(filtered, sortBy);

    const bestMovesEntry = ranked.length > 0 ? sortLeaderboardEntries(filtered, 'moves-time')[0] : null;
    const bestTimeEntry = ranked.length > 0 ? sortLeaderboardEntries(filtered, 'time')[0] : null;

    const statsBar = document.createElement('div');
    statsBar.className = 'lb-summary-grid';
    statsBar.innerHTML = `
      <div class="lb-stat-card">
        <span class="lb-stat-label">RUNS</span>
        <strong>${ranked.length}</strong>
      </div>
      <div class="lb-stat-card">
        <span class="lb-stat-label">BEST MOVES</span>
        <strong>${bestMovesEntry ? `${bestMovesEntry.moves}/${bestMovesEntry.par}` : '—'}</strong>
      </div>
      <div class="lb-stat-card">
        <span class="lb-stat-label">BEST TIME</span>
        <strong>${bestTimeEntry ? formatDuration(bestTimeEntry.timeMs, { tenths: true }) : '—'}</strong>
      </div>
    `;

    const head = document.createElement('div');
    head.className = 'lb-header-row mono';
    head.innerHTML = `<span>#</span><span>BOARD</span><span>MOVES</span><span>TIME</span>`;

    const table = document.createElement('div');
    table.className = 'lb-list';

    if (ranked.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'lb-empty mono';
      empty.textContent = 'Clear any Daily, Campaign, or Endless board to post a ranked run.';
      table.appendChild(empty);
    } else {
      ranked.slice(0, 50).forEach((entry, idx) => {
        const row = document.createElement('div');
        row.className = 'lb-row';
        const modeTag =
          entry.mode === 'daily'
            ? `Daily #${String(entry.dailyNum ?? 0).padStart(3, '0')}`
            : entry.mode === 'endless'
              ? `Endless · ${entry.tier ?? '2R'}`
              : 'Campaign';
        const rankBadge = idx === 0 ? 'gold' : idx === 1 ? 'silver' : idx === 2 ? 'bronze' : '';
        row.innerHTML = `
          <span class="lb-rank ${rankBadge}">#${idx + 1}</span>
          <div class="lb-board-col">
            <strong class="lb-board-name">${entry.levelName}</strong>
            <span class="lb-board-sub mono">${modeTag} · ${'★'.repeat(entry.stars)}</span>
          </div>
          <span class="lb-metric mono">${entry.moves}/${entry.par}</span>
          <span class="lb-metric mono" style="color:var(--accent)">${formatDuration(entry.timeMs, { tenths: true })}</span>
        `;
        table.appendChild(row);
      });
    }

    resultsWrap.appendChild(statsBar);
    if (ranked.length > 0) resultsWrap.appendChild(head);
    resultsWrap.appendChild(table);
  };

  body.appendChild(modeTabs);
  body.appendChild(sortRow);
  body.appendChild(resultsWrap);
  renderResults();
  dialog.addEventListener('close', () => dialog.remove());
  parent.appendChild(dialog);
  dialog.showModal();
  requestAnimationFrame(() => {
    syncModes();
    syncSort();
  });
}
