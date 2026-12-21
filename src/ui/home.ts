import { getDailyNumber, getDailyTier, type EndlessTier } from '../engine/generator';
import type { ResolvedTheme } from '../render/theme';
import { sortLeaderboardEntries, type SaveData } from '../storage/persistence';
import { formatDuration } from '../utils/time';
import { ICONS } from './icons';
import { attachPillGlider } from './pills';

export interface HomeViewCallbacks {
  onPlayDaily: () => void;
  onOpenArchive: () => void;
  onOpenLeaderboard: () => void;
  onStartLesson: () => void;
  onOpenCampaign: () => void;
  onPlayEndless: (tier: EndlessTier) => void;
  onSelectEndlessTier: (tier: EndlessTier) => void;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
}

export function renderHomeView(
  parent: HTMLElement,
  save: SaveData,
  resolvedTheme: ResolvedTheme,
  todayUtc: string,
  cb: HomeViewCallbacks,
): void {
  const dailyNum = getDailyNumber(todayUtc);
  const dailyTier = getDailyTier(todayUtc);
  const dailyRec = save.daily.records[todayUtc];
  const totalStars = Object.values(save.campaign.stars).reduce((a, b) => a + b, 0);
  const solvedLevels = Object.keys(save.campaign.bestMoves).length;
  const tierLabel = dailyTier === '1R' ? '1-Rule' : dailyTier === '2R' ? '2-Rule' : '3-Rule';

  parent.innerHTML = '';
  const view = document.createElement('main');
  view.className = 'home-view';

  const container = document.createElement('div');
  container.className = 'home-container';

  // Header
  const header = document.createElement('header');
  header.className = 'home-header';
  header.innerHTML = `
    <div class="brand-lockup">
      <div class="brand-mark" aria-hidden="true">
        <span style="background:#0ea5e9"></span>
        <span style="background:#8b5cf6"></span>
        <span style="background:#f59e0b"></span>
        <span style="background:#ec4899"></span>
      </div>
      <h1 class="brand-title">RULE-SHIFT</h1>
    </div>
    <div class="header-actions">
      <div class="streak-pill" title="Live Daily Streak">
        <span style="color:var(--amber);display:inline-flex">${ICONS.flame}</span>
        <span>${save.daily.streak}</span>
      </div>
      <button type="button" class="icon-btn" id="home-theme-btn" aria-label="Toggle dark or light theme">
        ${resolvedTheme === 'dark' ? ICONS.sun : ICONS.moon}
      </button>
      <button type="button" class="icon-btn" id="home-settings-btn" aria-label="Open settings">
        ${ICONS.settings}
      </button>
    </div>
  `;

  const dailyTimeStr =
    dailyRec && dailyRec.officialTimeMs !== null
      ? ` · ${formatDuration(dailyRec.officialTimeMs, { tenths: true })}`
      : '';

  // Hero Daily Card
  const dailyCard = document.createElement('section');
  dailyCard.className = 'hero-daily-card';
  dailyCard.setAttribute('aria-label', 'Today Daily Board');
  dailyCard.innerHTML = `
    <div class="hero-daily-meta">
      <span class="daily-kicker">TODAY · DAILY #${String(dailyNum).padStart(3, '0')}</span>
      <h2 class="hero-daily-title">${dailyRec ? 'Daily Cleared' : 'Daily Rule Shift'}</h2>
      <div class="hero-daily-sub">
        <span>Tier: ${tierLabel}</span>
        <span>·</span>
        <span>${dailyRec ? `Official: ${dailyRec.officialMoves}/${dailyRec.par}${dailyTimeStr}` : 'BFS Verified'}</span>
      </div>
    </div>
    <button type="button" class="primary-cta" id="home-daily-play">
      <span>${dailyRec ? 'PRACTICE REPLAY →' : 'PLAY DAILY →'}</span>
    </button>
  `;

  // 3-Mode Grid
  const grid = document.createElement('section');
  grid.className = 'mode-grid';
  grid.setAttribute('aria-label', 'Game modes');

  // Interactive Tutorial Card
  const lessonCard = document.createElement('button');
  lessonCard.type = 'button';
  lessonCard.id = 'home-tutorial-card';
  lessonCard.className = 'mode-card';
  lessonCard.innerHTML = `
    <div class="mode-card-head">
      <h2 style="color:var(--emerald)">Interactive Tutorial</h2>
      <span class="mode-badge" style="border-color:var(--emerald);color:var(--emerald)">${save.tutorialDone ? 'DONE ✓' : 'START →'}</span>
    </div>
    <p class="mode-desc">4 guided live-board lessons for WRAP, PHASE, SLIDE, and SPLIT.</p>
  `;
  lessonCard.addEventListener('click', cb.onStartLesson);

  // Campaign Card
  const campaignCard = document.createElement('button');
  campaignCard.type = 'button';
  campaignCard.className = 'mode-card';
  campaignCard.innerHTML = `
    <div class="mode-card-head">
      <h2 style="color:var(--violet)">Campaign</h2>
      <span class="mode-badge">${solvedLevels}/24 · ${totalStars}★</span>
    </div>
    <p class="mode-desc">24 handcrafted 5×5 puzzles across 4 escalating chapters.</p>
  `;
  campaignCard.addEventListener('click', cb.onOpenCampaign);

  // Endless Lab Card (contains interactive difficulty pills + play button, so container is a div)
  const endlessCard = document.createElement('div');
  endlessCard.className = 'mode-card';
  let selectedTier: EndlessTier = save.endless.lastTier;
  endlessCard.innerHTML = `
    <div class="mode-card-head">
      <h2 style="color:var(--amber)">Endless Lab</h2>
      <button type="button" class="mode-badge" id="home-endless-go" style="border-color:var(--amber);color:var(--amber);min-height:44px;padding:0 14px">PLAY →</button>
    </div>
    <p class="mode-desc">Infinite verified boards tuned by rule complexity.</p>
    <div class="diff-pills" role="group" aria-label="Endless difficulty">
      <button type="button" class="diff-pill${selectedTier === '1R' ? ' active' : ''}" data-tier="1R">1-Rule</button>
      <button type="button" class="diff-pill${selectedTier === '2R' ? ' active' : ''}" data-tier="2R">2-Rule</button>
      <button type="button" class="diff-pill${selectedTier === '3R' ? ' active' : ''}" data-tier="3R">3-Rule</button>
    </div>
  `;

  grid.appendChild(lessonCard);
  grid.appendChild(campaignCard);
  grid.appendChild(endlessCard);

  const fastestEntry =
    save.leaderboard.length > 0 ? sortLeaderboardEntries(save.leaderboard, 'time')[0] : null;
  const lbBadge = fastestEntry ? ` · ${formatDuration(fastestEntry.timeMs, { tenths: true })}` : '';

  // Footer row
  const footer = document.createElement('div');
  footer.className = 'home-footer-row';
  footer.innerHTML = `
    <div class="footer-btn-group">
      <button type="button" class="secondary-btn" id="home-archive-btn">
        ${ICONS.calendar}
        <span>Daily Archive (#001–#${String(dailyNum).padStart(3, '0')})</span>
      </button>
      <button type="button" class="secondary-btn" id="home-leaderboard-btn">
        <span style="color:var(--amber);display:inline-flex">${ICONS.trophy}</span>
        <span>Leaderboard (${save.leaderboard.length}${lbBadge})</span>
      </button>
    </div>
    <div class="mono" style="font-size:12px;color:var(--text-muted)">
      Endless Solved: ${save.endless.solvedCount}
    </div>
  `;

  const centerStage = document.createElement('div');
  centerStage.className = 'home-center-stage';
  centerStage.appendChild(dailyCard);
  centerStage.appendChild(grid);
  centerStage.appendChild(footer);

  container.appendChild(header);
  container.appendChild(centerStage);
  view.appendChild(container);
  parent.appendChild(view);

  // Wire events
  view.querySelector('#home-theme-btn')?.addEventListener('click', cb.onToggleTheme);
  view.querySelector('#home-settings-btn')?.addEventListener('click', cb.onOpenSettings);
  view.querySelector('#home-daily-play')?.addEventListener('click', cb.onPlayDaily);
  view.querySelector('#home-archive-btn')?.addEventListener('click', cb.onOpenArchive);
  view.querySelector('#home-leaderboard-btn')?.addEventListener('click', cb.onOpenLeaderboard);
  view.querySelector('#home-endless-go')?.addEventListener('click', () => cb.onPlayEndless(selectedTier));

  let diffSync: (() => void) | null = null;
  const diffGroup = endlessCard.querySelector<HTMLElement>('.diff-pills');
  if (diffGroup) diffSync = attachPillGlider(diffGroup);

  endlessCard.querySelectorAll<HTMLButtonElement>('.diff-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tier = btn.dataset.tier as EndlessTier;
      selectedTier = tier;
      endlessCard.querySelectorAll('.diff-pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      diffSync?.();
      cb.onSelectEndlessTier(tier);
    });
  });
}
