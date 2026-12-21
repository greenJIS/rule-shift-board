import './style.css';

import { SoundSynth } from './audio/synth';
import { getDailyNumber, getUtcDateString, type EndlessTier } from './engine/generator';
import { CAMPAIGN_LEVELS, TUTORIAL_LESSONS } from './engine/levels';
import { requestBoardAsync } from './engine/workerClient';
import { StageBackdrop } from './render/background';
import { applyThemeToDocument, resolveTheme, type ResolvedTheme } from './render/theme';
import {
  computeCampaignStars,
  loadSaveData,
  recordCampaignWin,
  recordDailyWin,
  recordLeaderboardRun,
  resetProgress,
  saveSaveData,
  type SaveData,
  type SettingsState,
} from './storage/persistence';
import { GameView, type GameViewSession } from './ui/gameView';
import { renderHomeView } from './ui/home';
import {
  openArchiveDialog,
  openCampaignDialog,
  openLeaderboardDialog,
  openRulesGuideDialog,
  openSettingsDialog,
  openWelcomeTutorialDialog,
  openWinDialog,
} from './ui/modals';
import { formatBoardShareCard, formatShareCard } from './ui/shareCard';
import { RouteSkeleton } from './ui/skeleton';
import { BootSplash } from './ui/splash';

const appRoot = document.getElementById('app')!;
const bgCanvas = document.createElement('canvas');
bgCanvas.className = 'stage-backdrop';
bgCanvas.setAttribute('aria-hidden', 'true');
appRoot.appendChild(bgCanvas);
const backdrop = new StageBackdrop(bgCanvas);
backdrop.attachListeners();

const stageRoot = document.createElement('div');
stageRoot.className = 'stage-layer';
appRoot.appendChild(stageRoot);

const toastEl = document.createElement('div');
toastEl.className = 'toast';
toastEl.setAttribute('role', 'status');
toastEl.setAttribute('aria-live', 'polite');
if ('showPopover' in toastEl) {
  toastEl.setAttribute('popover', 'manual');
}
appRoot.appendChild(toastEl);

const skeleton = new RouteSkeleton(appRoot);
const splash = new BootSplash(appRoot);
const synth = new SoundSynth();

let save: SaveData = loadSaveData();
let activeGameView: GameView | null = null;
let currentScreen: 'home' | 'game' = 'home';
let toastTimer: number | null = null;

function systemPrefersDark(): boolean {
  return Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
}

function systemPrefersReducedMotion(): boolean {
  return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

function getResolvedTheme(): ResolvedTheme {
  return resolveTheme(save.settings.theme, systemPrefersDark());
}

function getEffectiveReducedMotion(): boolean {
  return save.settings.motion === 'reduced' || systemPrefersReducedMotion();
}

function applyAppearance(): void {
  const theme = getResolvedTheme();
  applyThemeToDocument(theme);
  document.documentElement.setAttribute('data-motion', save.settings.motion);
  synth.setMuted(!save.settings.sound);
  backdrop.setTheme(theme);
  backdrop.setReducedMotion(getEffectiveReducedMotion());
  activeGameView?.syncSettings(theme, save.settings.inputMode, getEffectiveReducedMotion());
}

function showToast(msg: string): void {
  toastEl.textContent = msg;
  if ('showPopover' in toastEl) {
    try {
      toastEl.showPopover();
    } catch {
      // Ignore if already open or unsupported
    }
  }
  toastEl.classList.add('visible');
  if (toastTimer !== null) clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.classList.remove('visible');
    if ('hidePopover' in toastEl) {
      try {
        toastEl.hidePopover();
      } catch {
        // Ignore if already hidden
      }
    }
  }, 2200);
}

async function copyShareText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      showToast('Result copied to clipboard!');
      return true;
    }
  } catch {
    // Fallback below
  }
  // Mount inside topmost open modal dialog when active so modal inertness does not block selection/copy
  const openDialogs = document.querySelectorAll('dialog[open]');
  const container = openDialogs[openDialogs.length - 1] ?? document.body;
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.top = '0';
  ta.style.left = '0';
  ta.style.width = '2px';
  ta.style.height = '2px';
  ta.style.fontSize = '16px';
  ta.style.opacity = '0.01';
  container.appendChild(ta);
  ta.focus();
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
    showToast(ok ? 'Result copied to clipboard!' : 'Select & copy the result text.');
  } catch {
    showToast('Select & copy the result text.');
  } finally {
    ta.remove();
  }
  return ok;
}

async function withSkeleton<T>(label: string, task: () => Promise<T>): Promise<T> {
  skeleton.show(label);
  const start = performance.now();
  try {
    const result = await task();
    const elapsed = performance.now() - start;
    // Brief smooth reveal on fast machines without blocking slower ones
    if (elapsed < 120) {
      await new Promise<void>((r) => setTimeout(r, 120 - elapsed));
    }
    return result;
  } finally {
    skeleton.hide();
  }
}

function updateSettings(patch: Partial<SettingsState>): void {
  save = {
    ...save,
    settings: { ...save.settings, ...patch },
  };
  saveSaveData(save);
  applyAppearance();
  if (currentScreen === 'home') renderHome();
}

function toggleQuickTheme(): void {
  const next: ResolvedTheme = getResolvedTheme() === 'dark' ? 'light' : 'dark';
  updateSettings({ theme: next });
}

function openSettings(): void {
  openSettingsDialog(appRoot, {
    getSettings: () => save.settings,
    onUpdate: updateSettings,
    onResetProgress: () => {
      save = resetProgress();
      applyAppearance();
      showToast('Progress reset');
      if (currentScreen === 'home') renderHome();
      else activeGameView?.resetBoard();
    },
  });
}

function renderHome(): void {
  currentScreen = 'home';
  activeGameView?.destroy();
  activeGameView = null;
  backdrop.setScreen('home');
  backdrop.setActiveRules(new Set());

  const todayUtc = getUtcDateString();
  renderHomeView(stageRoot, save, getResolvedTheme(), todayUtc, {
    onPlayDaily: () => void launchDaily(todayUtc),
    onOpenArchive: () =>
      openArchiveDialog(appRoot, save, todayUtc, (dateStr) => {
        void launchDaily(dateStr);
      }),
    onOpenLeaderboard: () => openLeaderboardDialog(appRoot, save),
    onStartLesson: () => void launchLesson(0),
    onOpenCampaign: () =>
      openCampaignDialog(appRoot, save, null, (idx) => {
        void launchCampaign(idx);
      }),
    onPlayEndless: (tier) => void launchEndless(tier),
    onSelectEndlessTier: (tier) => {
      save = { ...save, endless: { ...save.endless, lastTier: tier } };
      saveSaveData(save);
    },
    onToggleTheme: toggleQuickTheme,
    onOpenSettings: openSettings,
  });
}

function mountGameSession(session: GameViewSession): void {
  currentScreen = 'game';
  activeGameView?.destroy();
  backdrop.setScreen('game');

  activeGameView = new GameView(stageRoot, session, {
    getTheme: getResolvedTheme,
    getInputMode: () => save.settings.inputMode,
    getReducedMotion: getEffectiveReducedMotion,
    isMuted: () => !save.settings.sound,
    synth,
    onHome: () => {
      if (session.mode === 'lesson' && !save.tutorialSeen) {
        save = { ...save, tutorialSeen: true };
        saveSaveData(save);
      }
      void withSkeleton('RETURNING HOME...', async () => {
        renderHome();
      });
    },
    onToggleTheme: toggleQuickTheme,
    onToggleMute: () => {
      updateSettings({ sound: !save.settings.sound });
    },
    onOpenSettings: openSettings,
    onOpenGuide: () => openRulesGuideDialog(appRoot, () => void launchLesson(0)),
    onSelectLessonStep: (idx) => void launchLesson(idx),
    onActiveRulesChange: (rules) => backdrop.setActiveRules(rules),
    onWinShare: (wonSession, finalState, elapsedMs) => {
      if (wonSession.mode === 'daily') {
        const dateStr = wonSession.dailyDateStr ?? getUtcDateString();
        const dailyNum = getDailyNumber(dateStr);
        const rec = save.daily.records[dateStr];
        const shareText = rec
          ? formatShareCard(dailyNum, rec.officialMoves, rec.par, rec.timeline, rec.officialTimeMs)
          : formatShareCard(
              dailyNum,
              finalState.moves,
              wonSession.level.par,
              finalState.ruleTimeline,
              elapsedMs,
            );
        void copyShareText(shareText);
        return;
      }
      if (wonSession.mode === 'campaign' || wonSession.mode === 'endless') {
        const shareText = formatBoardShareCard({
          mode: wonSession.mode,
          title: wonSession.level.name,
          tier: save.endless.lastTier,
          moves: finalState.moves,
          par: wonSession.level.par,
          timeline: finalState.ruleTimeline,
          timeMs: elapsedMs,
        });
        void copyShareText(shareText);
      }
    },
    onOpenModesOrLevels: () => {
      if (session.mode === 'campaign') {
        openCampaignDialog(appRoot, save, session.level.id, (idx) => void launchCampaign(idx));
      } else if (session.mode === 'endless') {
        void launchEndless(save.endless.lastTier);
      } else if (session.mode === 'daily') {
        openArchiveDialog(appRoot, save, getUtcDateString(), (d) => void launchDaily(d));
      } else {
        const nextIdx = ((session.lessonIndex ?? 0) + 1) % TUTORIAL_LESSONS.length;
        void launchLesson(nextIdx);
      }
    },
    onWin: (wonSession, finalState, elapsedMs) => {
      const moves = finalState.moves;
      const par = wonSession.level.par;
      const stars = computeCampaignStars(moves, par);

      if (wonSession.mode === 'lesson') {
        const idx = wonSession.lessonIndex ?? 0;
        const isLast = idx >= TUTORIAL_LESSONS.length - 1;
        save = {
          ...save,
          tutorialSeen: true,
          tutorialDone: save.tutorialDone || isLast,
        };
        saveSaveData(save);
        openWinDialog(appRoot, {
          title: wonSession.level.name,
          moves,
          timeMs: elapsedMs,
          par,
          stars,
          timeline: finalState.ruleTimeline,
          isDaily: false,
          isLiveToday: false,
          nextLabel: isLast ? 'Start Campaign →' : 'Next Lesson →',
          onNext: () => (isLast ? void launchCampaign(0) : void launchLesson(idx + 1)),
          onReplay: () => activeGameView?.resetBoard(),
          onHome: renderHome,
        });
        return;
      }

      if (wonSession.mode === 'campaign') {
        const idx = wonSession.campaignIndex ?? 0;
        save = recordCampaignWin(save, wonSession.level.id, idx, moves, par, elapsedMs);
        save = recordLeaderboardRun(save, {
          mode: 'campaign',
          levelId: wonSession.level.id,
          levelName: wonSession.level.name,
          moves,
          par,
          timeMs: elapsedMs,
          stars,
        });
        saveSaveData(save);
        const hasNext = idx < CAMPAIGN_LEVELS.length - 1;
        const shareText = formatBoardShareCard({
          mode: 'campaign',
          title: wonSession.level.name,
          moves,
          par,
          timeline: finalState.ruleTimeline,
          timeMs: elapsedMs,
        });
        openWinDialog(appRoot, {
          title: wonSession.level.name,
          moves,
          timeMs: elapsedMs,
          par,
          stars,
          timeline: finalState.ruleTimeline,
          isDaily: false,
          isLiveToday: false,
          shareImage: {
            payload: {
              mode: 'campaign',
              modeLabel: `CAMPAIGN CH.${Math.floor(idx / 6) + 1}`,
              boardName: wonSession.level.name,
              moves,
              par,
              timeMs: elapsedMs,
              stars,
              timeline: finalState.ruleTimeline,
            },
            theme: getResolvedTheme(),
            filename: `rule-shift-${wonSession.level.id}.png`,
          },
          shareText,
          onShare: () => copyShareText(shareText),
          onShowToast: showToast,
          nextLabel: hasNext ? 'Next Level →' : undefined,
          onNext: hasNext ? () => void launchCampaign(idx + 1) : undefined,
          onOpenLeaderboard: () => openLeaderboardDialog(appRoot, save, 'campaign'),
          onReplay: () => activeGameView?.resetBoard(),
          onHome: renderHome,
        });
        return;
      }

      if (wonSession.mode === 'daily') {
        const dateStr = wonSession.dailyDateStr ?? getUtcDateString();
        const todayUtc = getUtcDateString();
        const isLiveToday = dateStr === todayUtc;
        const dailyNum = getDailyNumber(dateStr);
        const priorOfficial = save.daily.records[dateStr] ?? null;

        save = recordDailyWin(
          save,
          dateStr,
          dailyNum,
          moves,
          par,
          finalState.ruleTimeline,
          isLiveToday,
          elapsedMs,
        );
        save = recordLeaderboardRun(save, {
          mode: 'daily',
          levelId: dateStr,
          levelName: wonSession.level.name,
          dailyNum,
          moves,
          par,
          timeMs: elapsedMs,
          stars,
        });
        saveSaveData(save);

        const rec = save.daily.records[dateStr];
        const shareText = formatShareCard(
          dailyNum,
          rec.officialMoves,
          rec.par,
          rec.timeline,
          rec.officialTimeMs,
        );

        openWinDialog(appRoot, {
          title: wonSession.level.name,
          moves,
          timeMs: elapsedMs,
          par,
          stars,
          timeline: finalState.ruleTimeline,
          isDaily: true,
          isLiveToday,
          officialLocked: priorOfficial
            ? {
                moves: priorOfficial.officialMoves,
                timeMs: priorOfficial.officialTimeMs,
                par: priorOfficial.par,
                timeline: priorOfficial.timeline,
              }
            : null,
          shareImage: {
            payload: {
              mode: 'daily',
              modeLabel: `DAILY #${String(dailyNum).padStart(3, '0')}`,
              boardName: wonSession.level.name,
              moves: rec.officialMoves,
              par: rec.par,
              timeMs: rec.officialTimeMs ?? elapsedMs,
              stars: computeCampaignStars(rec.officialMoves, rec.par),
              timeline: rec.timeline,
            },
            theme: getResolvedTheme(),
            filename: `rule-shift-daily-${dailyNum}.png`,
          },
          shareText,
          onShare: () => copyShareText(shareText),
          onShowToast: showToast,
          onOpenLeaderboard: () => openLeaderboardDialog(appRoot, save, 'daily'),
          onReplay: () => activeGameView?.resetBoard(),
          onHome: renderHome,
        });
        return;
      }

      // Endless win
      save = {
        ...save,
        endless: { ...save.endless, solvedCount: save.endless.solvedCount + 1 },
      };
      save = recordLeaderboardRun(save, {
        mode: 'endless',
        levelId: wonSession.level.id,
        levelName: wonSession.level.name,
        tier: save.endless.lastTier,
        moves,
        par,
        timeMs: elapsedMs,
        stars,
      });
      saveSaveData(save);
      const shareText = formatBoardShareCard({
        mode: 'endless',
        title: wonSession.level.name,
        tier: save.endless.lastTier,
        moves,
        par,
        timeline: finalState.ruleTimeline,
        timeMs: elapsedMs,
      });
      openWinDialog(appRoot, {
        title: wonSession.level.name,
        moves,
        timeMs: elapsedMs,
        par,
        stars,
        timeline: finalState.ruleTimeline,
        isDaily: false,
        isLiveToday: false,
        shareImage: {
          payload: {
            mode: 'endless',
            modeLabel: `ENDLESS · ${save.endless.lastTier}`,
            boardName: wonSession.level.name,
            moves,
            par,
            timeMs: elapsedMs,
            stars,
            timeline: finalState.ruleTimeline,
          },
          theme: getResolvedTheme(),
          filename: `rule-shift-endless-${save.endless.lastTier.toLowerCase()}.png`,
        },
        shareText,
        onShare: () => copyShareText(shareText),
        onShowToast: showToast,
        nextLabel: 'Next Board →',
        onNext: () => void launchEndless(save.endless.lastTier),
        onOpenLeaderboard: () => openLeaderboardDialog(appRoot, save, 'endless'),
        onReplay: () => activeGameView?.resetBoard(),
        onHome: renderHome,
      });
    },
  });
}

async function launchLesson(index: number): Promise<void> {
  const lesson = TUTORIAL_LESSONS[index] ?? TUTORIAL_LESSONS[0];
  await withSkeleton(`LOADING LESSON ${lesson.stepNum}...`, async () => {
    mountGameSession({
      mode: 'lesson',
      level: lesson,
      lessonMeta: lesson,
      lessonIndex: index,
    });
  });
}

async function launchCampaign(index: number): Promise<void> {
  const clamped = Math.max(0, Math.min(CAMPAIGN_LEVELS.length - 1, index));
  const level = CAMPAIGN_LEVELS[clamped];
  await withSkeleton(`LOADING LEVEL ${clamped + 1}...`, async () => {
    mountGameSession({
      mode: 'campaign',
      level,
      campaignIndex: clamped,
    });
  });
}

async function launchDaily(dateStr: string): Promise<void> {
  const dailyNum = getDailyNumber(dateStr);
  const board = await withSkeleton(`VERIFYING DAILY #${String(dailyNum).padStart(3, '0')}...`, () =>
    requestBoardAsync('daily', { dateStr }),
  );
  mountGameSession({
    mode: 'daily',
    level: board,
    dailyDateStr: dateStr,
  });
}

async function launchEndless(tier: EndlessTier): Promise<void> {
  const seed = `${Date.now()}-${Math.floor(Math.random() * 100_000)}`;
  const board = await withSkeleton(`GENERATING ${tier} BOARD...`, () =>
    requestBoardAsync('endless', { tier, seed }),
  );
  mountGameSession({
    mode: 'endless',
    level: board,
  });
}

// Watch OS color scheme & reduced-motion changes for 'auto' settings
if (window.matchMedia) {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (save.settings.theme === 'auto') applyAppearance();
  });
  window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => {
    applyAppearance();
  });
}

applyAppearance();
renderHome();
const isFirstRun =
  !save.tutorialSeen &&
  !save.tutorialDone &&
  Object.keys(save.campaign.bestMoves).length === 0 &&
  Object.keys(save.daily.records).length === 0 &&
  save.endless.solvedCount === 0;
void splash.dismiss().then(() => {
  if (!isFirstRun || currentScreen !== 'home') return;
  openWelcomeTutorialDialog(appRoot, {
    onPlayTutorial: () => {
      save = { ...save, tutorialSeen: true };
      saveSaveData(save);
      void launchLesson(0);
    },
    onSkipToHome: () => {
      if (!save.tutorialSeen) {
        save = { ...save, tutorialSeen: true };
        saveSaveData(save);
      }
    },
  });
});
