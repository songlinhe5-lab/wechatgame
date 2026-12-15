/**
 * [WXG-T-1189] 禅意无倒计时重拼模式（TODO-MT-03）单测（判据 = spec.md §6 Scenarios 1–6）。
 *
 * 反假绿纪律（K-089）：断言一律具体值 / 逐字节串（存档、崩溃快照、录像 JSON、帧文本），
 * 实现回退（zen 计时门、零写档分支、三钮路由、投影归零、壳层游标还原）任一腿退色即红。
 * K-245：跨帧对比每次重取 `game.snapshot` / `_metaViewData()` 派生读数，基线一律深拷或
 * 字节化（`JSON.stringify` / `storage.get` 原文），⛔ 复用快照对象引用做多帧对比。
 */
import { describe, expect, it, vi } from 'vitest';
import {
  AudioScheduler, EventBus, InputManager, NullAssetProvider, NullAudioBackend,
  RenderModelBuilder, Viewport, createRng,
  type EventMap, type GameServices, type RewardedAdProvider, type ShareOptions,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { BeadsShell } from '../src/game/beads-shell.js';
import { BeadsGame } from '../src/game/beads-game.js';
import { defaultBeadsSave } from '../src/game/save-schema.js';
import { defaultBeadsMeta } from '../src/game/meta-save-schema.js';
import { CRASH_KEY } from '../src/game/crash-snapshot.js';
import { LEVELS, levelIdentityKeys, type BeadsLevelRaw } from '../src/config/levels.js';
import {
  CLEAR_PANEL_DELAY_MS, DESIGN_H, DESIGN_W, FLIGHT_TRAY_TO_BOARD_MS,
  WALL_ROWS, expandButtonLayout, powerupCardRects,
} from '../src/config/tuning.js';
import { metaLayout, type MetaAction, type MetaOverlay } from '../src/view/meta-view.js';
import { clearPanelLayout, ZEN_CLEAR_PANEL_TITLE } from '../src/systems/clear-panel.js';
import { pausePanelLayout } from '../src/systems/pause-panel.js';
import { failConfirmLayout } from '../src/systems/fail-panel.js';
import {
  type OffscreenCanvasFactory, type OffscreenCanvasLike, type PosterExportResult,
} from '../src/ui/poster-export.js';
import { simpleTestLevel } from './helpers.js';

const SAVE = 'test.zen.save';
const META = 'test.zen.meta';
const NOW = 1796524800000;
const KEYS = levelIdentityKeys(LEVELS);
// 三关定制表（L1/L2/L3 = id 90/91/92）：游标 L3（index 2）+ L1 已通 = spec §6 场景布景。
const Z3: readonly BeadsLevelRaw[] = [simpleTestLevel(), simpleTestLevel({ id: 91 }), simpleTestLevel({ id: 92 })];
const Z3K = levelIdentityKeys(Z3);
const TRACKED = ['timer:tick', 'timer:urgent', 'timer:bonus', 'level:failed', 'level:cleared', 'powerup:used', 'tray:expanded'];

/** 记录 fillText 的结构化假画布（同 poster-share 夹具；data-url 腿）。 */
function makeCanvas(impl: { url?: (type?: string) => string }): { canvas: OffscreenCanvasLike; texts: string[] } {
  const texts: string[] = [];
  const ctx = new Proxy({} as Record<string, unknown>, {
    get(_t, prop: string) {
      if (prop === 'fillText') return (s: string) => { texts.push(String(s)); };
      return () => undefined;
    },
    set() { return true; },
  });
  const canvas: OffscreenCanvasLike = { width: 0, height: 0, getContext: () => (ctx as never) };
  if (impl.url) canvas.toDataURL = (type?: string) => impl.url!(type);
  return { canvas, texts };
}

interface ZenRigOpts {
  levels?: readonly BeadsLevelRaw[];
  metaOverrides?: Record<string, unknown>;
  factory?: OffscreenCanvasFactory;
  onPosterExported?: (r: PosterExportResult) => void;
  noAssemble?: boolean;
}

function zenRig(saveOverrides: Record<string, unknown> = {}, opts: ZenRigOpts = {}) {
  const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
  const storage = platform.createStorage();
  const events = new EventBus<EventMap>();
  const shareCalls: ShareOptions[] = [];
  const adCalls = { show: 0, load: 0 };
  const rewardedAd: RewardedAdProvider = {
    load() { adCalls.load += 1; },
    isReady() { return false; },
    show() { adCalls.show += 1; },
    onRewarded() { return () => {}; },
    onClose() { return () => {}; },
    onError() { return () => {}; },
    destroy() {},
  };
  const services: GameServices = {
    events, input: new InputManager(), storage,
    audio: new AudioScheduler(new NullAudioBackend()),
    rng: createRng('zen-test'), viewport: new Viewport(750, 1334),
    assets: new NullAssetProvider(), platform: platform.info,
    rewardedAd,
    share: (o?: ShareOptions) => { shareCalls.push(o ?? {}); },
  };
  storage.set(SAVE, JSON.stringify({
    ...defaultBeadsSave(), runs: 4, onboarded: true,
    maxUnlockedKey: KEYS[8], lastPlayedKey: KEYS[0], ...saveOverrides,
  }));
  storage.set(META, JSON.stringify({ ...defaultBeadsMeta(), staminaCur: 8, ...opts.metaOverrides }));
  const shell = new BeadsShell({
    clock: () => NOW, initialScreen: 'menu', metaKey: META,
    ...(opts.factory !== undefined ? { createOffscreenCanvas: opts.factory } : {}),
    ...(opts.onPosterExported !== undefined ? { onPosterExported: opts.onPosterExported } : {}),
    play: {
      saveKey: SAVE,
      ...(opts.levels ? { levels: opts.levels } : {}),
      ...(opts.noAssemble ? { noBootAssembly: true } : {}),
    },
  });
  shell.init(services);
  const counts: Record<string, number> = {};
  for (const type of TRACKED) {
    counts[type] = 0;
    events.on(type, () => { counts[type]! += 1; });
  }
  return { shell, services, storage, events, shareCalls, adCalls, counts };
}

type ZenRig = ReturnType<typeof zenRig>;

function view(shell: BeadsShell) {
  return (shell as unknown as { _metaViewData(): Record<string, unknown> })._metaViewData();
}

function pointFor(shell: BeadsShell, overlay: MetaOverlay, id: MetaAction, slot?: number) {
  const b = metaLayout(overlay, WALL_ROWS, shell.menuAnchors)
    .buttons.find((v) => v.id === id && (slot === undefined || v.slot === slot))!;
  return { x: b.box.x + b.box.w / 2, y: b.box.y + b.box.h / 2 };
}

function frameTexts(shell: BeadsShell): string[] {
  const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
  b.begin();
  shell.buildRenderModel(b);
  return b.end().commands.filter((c) => c.kind === 'text').map((c) => (c as { text: string }).text);
}

/** 菜单 → 展厅 → 打开第 `slot` 格纪念卡（须已通关）。 */
function openGalleryCard(r: ZenRig, slot = 0) {
  const p = pointFor(r.shell, 'none', 'open-gallery');
  expect(r.shell.tapMeta(p.x, p.y)).toBe(true);
  const pick = pointFor(r.shell, 'gallery', 'gallery-pick', slot);
  expect(r.shell.tapMeta(pick.x, pick.y)).toBe(true);
  expect(r.shell.overlay).toBe('gallery-card');
  r.shell.update(0.25); // `[WXG-T-1220 包 2 · Task 4.1]` 纪念卡整版走模版 ⇒ 推进 Q 弹至稳态才落笔
}

function clearPanelCenter(id: 'next' | 'retry' | 'menu') {
  const b = clearPanelLayout({ lastLevel: false, mode: 'zen' }).buttons.find((v) => v.id === id)!;
  return { x: (b.rect.xMin + b.rect.xMax) / 2, y: (b.rect.yMin + b.rect.yMax) / 2 };
}

function advanceFrames(shell: BeadsShell, seconds: number, step = 1 / 60): void {
  const n = Math.max(1, Math.round(seconds / step));
  for (let i = 0; i < n; i += 1) shell.update(step);
}

/** 逐格 give→select→tap 拼满当前盘（同 poster-share S7 手法）。 */
function fillBoard(game: BeadsGame): void {
  const grid = game.grid;
  for (let row = 0; row < grid.rows; row += 1) {
    for (let col = 0; col < grid.cols; col += 1) {
      if (!grid.isFillable(row, col)) continue;
      const slot = game.giveTrayBead(grid.requiredColor(row, col));
      expect(slot).toBeGreaterThanOrEqual(0);
      expect(game.selectTraySlot(slot)).toBe(true);
      expect(game.tapGridCell(row, col)).toBe(true);
    }
  }
}

/** 放 `count` 颗珠造现场（不整关拼完）。 */
function placeBeads(game: BeadsGame, count: number): void {
  const grid = game.grid;
  let placed = 0;
  for (let row = 0; row < grid.rows && placed < count; row += 1) {
    for (let col = 0; col < grid.cols && placed < count; col += 1) {
      if (!grid.isFillable(row, col)) continue;
      const slot = game.giveTrayBead(grid.requiredColor(row, col));
      expect(game.selectTraySlot(slot)).toBe(true);
      expect(game.tapGridCell(row, col)).toBe(true);
      placed += 1;
    }
  }
  expect(placed).toBe(count);
}

describe('WXG-T-1189 Scenario 1 · 纪念卡三钮几何与 0 心免体力进禅意', () => {
  it('cardBack/cardZen/cardShare 对称 146×88 间距 14；0 心点击中钮 ⇒ zen playing 且不扣心不拉广告；总览页无禅意钮', () => {
    const r = zenRig({
      starsByUid: { [KEYS[0]!]: 3 },
      maxUnlockedKey: KEYS[8],
      lastPlayedKey: KEYS[2], // 主线游标 L3
    }, { metaOverrides: { staminaCur: 0 } });
    // 纪念卡 2 钮（禅意重拼 / 分享海报）：216×76 距 24
    const card = metaLayout('gallery-card').buttons;
    const zen = card.find((b) => b.id === 'gallery-start-zen')!;
    const share = card.find((b) => b.id === 'gallery-share-poster')!;
    expect(zen.box.x).toBe(147);
    expect(share.box.x).toBe(387);
    for (const b of [zen, share]) {
      expect(b.box.w).toBe(216);
      expect(b.box.h).toBe(88);
    }
    expect(share.box.x - (zen.box.x + zen.box.w)).toBe(24);
    expect(share.box.x + share.box.w).toBe(603);
    expect(metaLayout('gallery').buttons.some((b) => b.id === 'gallery-start-zen')).toBe(false);
    expect(r.shell.play.levelIndex).toBe(2);
    openGalleryCard(r);
    expect(frameTexts(r.shell)).toContain('禅意重拼');
    const p = pointFor(r.shell, 'gallery-card', 'gallery-start-zen');
    expect(r.shell.tapMeta(p.x, p.y)).toBe(true);
    expect(r.shell.screen).toBe('play');
    expect(r.shell.play.mode).toBe('zen');
    expect(r.shell.play.levelIndex).toBe(0);
    expect(r.shell.play.phase).toBe('playing');
    expect(r.shell.meta!.stamina).toBe(0);
    expect(r.adCalls.show).toBe(0);
    expect(r.adCalls.load).toBe(0);
    r.shell.dispose();
  });
});

describe('WXG-T-1189 Scenario 2 · 无倒计时永不超时与 HUD 柔和呈现', () => {
  it('首步操作后推进 2000s ⇒ 恒 playing、零计时/告急/加时/失败事件；快照归零；帧含「禅意模式」无倒计时/总星/道具带/扩槽钮', () => {
    // id:1 关 + onboarded:false ⇒ 普通模式首关 s.onboarding 应为 true，zen 下必须恒 false（K-089 有牙）。
    const Z1: readonly BeadsLevelRaw[] = [simpleTestLevel({ id: 1 })];
    const K1 = levelIdentityKeys(Z1);
    const r = zenRig({
      starsByUid: { [K1[0]!]: 3 },
      maxUnlockedKey: K1[0],
      lastPlayedKey: K1[0],
      onboarded: false,
    }, { levels: Z1, noAssemble: true, metaOverrides: { staminaCur: 0 } });
    const shell = r.shell;
    const game = shell.play;
    openGalleryCard(r);
    const p = pointFor(shell, 'gallery-card', 'gallery-start-zen');
    expect(shell.tapMeta(p.x, p.y)).toBe(true);
    expect(game.mode).toBe('zen');
    // 首步有效操作（普通关会由此起跑倒计时）。
    placeBeads(game, 1);
    expect(game.phase).toBe('playing');
    advanceFrames(shell, 2000, 1); // 远超 simpleTestLevel time=300
    expect(game.phase).toBe('playing');
    expect(r.counts['timer:tick']).toBe(0);
    expect(r.counts['timer:urgent']).toBe(0);
    expect(r.counts['timer:bonus']).toBe(0);
    expect(r.counts['level:failed']).toBe(0);
    const snap = game.snapshot; // K-245：本帧重取，只读原始值
    expect(snap.remaining).toBe(0);
    expect(snap.timeTotal).toBe(0);
    expect(snap.urgent).toBe(false);
    expect(snap.onboarding).toBe(false);
    expect(snap.trayCanExpand).toBe(false);
    const texts = frameTexts(shell);
    expect(texts).toContain('禅意模式');
    expect(texts.some((t) => /^\d{2}:\d{2}$/.test(t))).toBe(false);
    expect(texts.some((t) => t.startsWith('★'))).toBe(false);
    expect(texts).not.toContain('扩展');
    expect(texts.some((t) => /^×\d$/.test(t))).toBe(false);
    shell.dispose();
  });
});

describe('WXG-T-1189 Scenario 3 · 道具与广告扩槽双保险禁用（触摸 + API）', () => {
  it('道具带/扩槽钮热区 tapDesign 不消费；直调四 API 恒 false；额度/钱包/12 槽/事件/广告全不动', () => {
    const r = zenRig({
      starsByUid: { [Z3K[0]!]: 3 },
      maxUnlockedKey: Z3K[2],
      lastPlayedKey: Z3K[0],
    }, { levels: Z3, noAssemble: true, metaOverrides: { staminaCur: 5, coins: 100 } });
    const shell = r.shell;
    const game = shell.play;
    openGalleryCard(r);
    const p = pointFor(shell, 'gallery-card', 'gallery-start-zen');
    expect(shell.tapMeta(p.x, p.y)).toBe(true);
    const freeBefore = JSON.stringify(game.snapshot.powerupFreeUses);
    for (const rect of powerupCardRects()) {
      expect(game.tapDesign(rect.x + rect.w / 2, rect.bottom + rect.h / 2)).toBe(false);
    }
    const eb = expandButtonLayout();
    expect(game.tapDesign(eb.hitX + eb.hitW / 2, eb.hitBottom + eb.hitH / 2)).toBe(false);
    expect(game.usePowerup('windowRestore')).toBe(false);
    expect(game.confirmPowerupBuy()).toBe(false);
    expect(game.requestTrayExpand()).toBe(false);
    expect(game.expandTray()).toBe(false);
    expect(game.tray.capacity).toBe(12);
    expect(r.counts['powerup:used']).toBe(0);
    expect(r.counts['tray:expanded']).toBe(0);
    expect(JSON.stringify(game.snapshot.powerupFreeUses)).toBe(freeBefore);
    expect(shell.meta!.coins).toBe(100);
    expect(shell.meta!.stamina).toBe(5);
    expect(r.adCalls.show).toBe(0);
    shell.dispose();
  });
});

describe('WXG-T-1189 Scenario 4 · 完整烫熨演出与禅意过关零主线污染', () => {
  it('先布普通关现场（lastRecording + 崩溃快照 + 星账）→ 展厅进禅意拼完 ⇒ 烫熨演出 + 完工面板；存档/快照/录像/豆/心逐字节不变、零 level:cleared', () => {
    const r = zenRig({
      starsByUid: { [Z3K[0]!]: 2 },
      firstClearByUid: { [Z3K[0]!]: { elapsedMs: 84320, stars: 2, clearedAtMs: NOW } },
      settleBestByUid: { [Z3K[0]!]: 500 },
      maxUnlockedKey: Z3K[2],
      lastPlayedKey: Z3K[2],
    }, { levels: Z3, noAssemble: true, metaOverrides: { staminaCur: 8, coins: 100 } });
    const shell = r.shell;
    const game = shell.play;
    // 普通关现场①：通关 L3 一次 ⇒ 产生 lastRecording（录制器在 LEVEL_CLEAR 定稿）。
    expect(shell.startGame()).toBe(true);
    advanceFrames(shell, 1 / 60);
    fillBoard(game);
    expect(game.phase).toBe('level-clear');
    advanceFrames(shell, 0.2);
    expect(shell.replayRecorder.lastRecording).not.toBeNull();
    // 普通关现场②：重开本关放两颗珠 → 后台暂停 ⇒ 崩溃快照落盘。
    expect(game.retryLevel()).toBe(true);
    advanceFrames(shell, 1 / 60);
    placeBeads(game, 2);
    shell.onPause();
    expect(game.phase).toBe('paused');
    // 基线（K-245：全部字节化 / 深拷）。
    const saveRaw = r.storage.get(SAVE);
    const crashRaw = r.storage.get(CRASH_KEY);
    expect(crashRaw).not.toBeNull();
    const coins = shell.meta!.coins;
    const stamina = shell.meta!.stamina;
    const starsCopy = Array.from(game.starsByLevelRaw);
    const firstCopy = JSON.stringify(game.firstClearForLevel(0));
    const settle = game.settleBestForLevel(0);
    const maxUnlocked = game.maxUnlockedLevel;
    const recCopy = JSON.stringify(shell.replayRecorder.lastRecording);
    const clearedBefore = r.counts['level:cleared']!;
    expect(clearedBefore).toBe(1); // 普通关那一腿确实发过（防静默基线）
    // 展厅 → L1 纪念卡 → 禅意重拼。
    shell.showMenu();
    openGalleryCard(r);
    const p = pointFor(shell, 'gallery-card', 'gallery-start-zen');
    expect(shell.tapMeta(p.x, p.y)).toBe(true);
    expect(game.mode).toBe('zen');
    expect(game.levelIndex).toBe(0);
    fillBoard(game);
    expect(game.phase).toBe('level-clear');
    // 1400ms 烫熨演出：末珠触底点火门后 `waveProgress>0` → `ironFused` → 面板开。
    advanceFrames(shell, FLIGHT_TRAY_TO_BOARD_MS / 1000 + 0.15);
    expect(game.snapshot.waveProgress).toBeGreaterThan(0);
    advanceFrames(shell, (CLEAR_PANEL_DELAY_MS + FLIGHT_TRAY_TO_BOARD_MS) / 1000 + 0.6);
    expect(game.snapshot.ironFused).toBe(true);
    expect(game.snapshot.clearPanelVisible).toBe(true);
    expect(game.snapshot.clearStars).toBe(0);
    expect(game.snapshot.clearCoins).toBe(0);
    expect(game.snapshot.clearReplayAvailable).toBe(false); // 普通关有录像也不露回放钮
    const texts = frameTexts(shell);
    expect(texts).toContain(ZEN_CLEAR_PANEL_TITLE);
    expect(texts).toContain('再拼一次');
    expect(texts).toContain('分享');
    expect(texts).toContain('回展厅');
    expect(texts).toContain('无压烫熨完工');
    expect(texts).toContain('测试关');
    expect(texts).not.toContain('过关'); // 普通标题回退即红
    expect(texts.some((t) => /\+\d+ ?豆/.test(t))).toBe(false);
    // 零污染：逐字节对拍。
    expect(r.counts['level:cleared']).toBe(clearedBefore);
    expect(r.storage.get(SAVE)).toBe(saveRaw);
    expect(r.storage.get(CRASH_KEY)).toBe(crashRaw);
    expect(shell.meta!.coins).toBe(coins);
    expect(shell.meta!.stamina).toBe(stamina);
    expect(Array.from(game.starsByLevelRaw)).toEqual(starsCopy);
    expect(JSON.stringify(game.firstClearForLevel(0))).toBe(firstCopy);
    expect(game.settleBestForLevel(0)).toBe(settle);
    expect(game.maxUnlockedLevel).toBe(maxUnlocked);
    expect(JSON.stringify(shell.replayRecorder.lastRecording)).toBe(recCopy);
    shell.dispose();
  });
});

describe('WXG-T-1189 Scenario 5 · 完工三钮闭环（分享 / 再拼一次 / 回展厅）', () => {
  it('①分享走 MT-02 海报管线且面板保持 ②再拼一次 0 心重置仍 zen 不清崩溃快照 ③暂停回展厅保章并还原主线游标', () => {
    const { canvas } = makeCanvas({ url: () => 'data:image/png;base64,ZEN' });
    const exported = vi.fn();
    const r = zenRig({
      starsByUid: { [Z3K[0]!]: 3 },
      maxUnlockedKey: Z3K[2],
      lastPlayedKey: Z3K[2], // 主线游标 L3
    }, {
      levels: Z3, noAssemble: true,
      metaOverrides: { staminaCur: 0, coins: 50 },
      factory: () => canvas, onPosterExported: exported,
    });
    const shell = r.shell;
    const game = shell.play;
    openGalleryCard(r);
    // 展厅当前浏览章下标 ≠ 走马灯页位 ⇒ 「保章」断言有牙。
    (shell as unknown as { _galleryArc: number })._galleryArc = 1;
    const crashPreset = JSON.stringify({ version: 1, preset: 'normal-run-residue' });
    r.storage.set(CRASH_KEY, crashPreset);
    const p = pointFor(shell, 'gallery-card', 'gallery-start-zen');
    expect(shell.tapMeta(p.x, p.y)).toBe(true);
    expect(game.mode).toBe('zen');
    expect(game.levelIndex).toBe(0);
    fillBoard(game);
    expect(game.phase).toBe('level-clear');
    advanceFrames(shell, (CLEAR_PANEL_DELAY_MS + FLIGHT_TRAY_TO_BOARD_MS) / 1000 + 0.6);
    expect(game.snapshot.clearPanelVisible).toBe(true);
    // ① 「分享」（retry 槽）⇒ 动态海报管线，面板保持。
    const share = clearPanelCenter('retry');
    expect(game.tapDesign(share.x, share.y)).toBe(true);
    expect(exported).toHaveBeenCalledTimes(1);
    expect(exported.mock.calls[0]![0]).toMatchObject({ kind: 'data-url', imageUrl: 'data:image/png;base64,ZEN' });
    expect(r.shareCalls).toHaveLength(1);
    expect(game.phase).toBe('level-clear');
    expect(game.snapshot.clearPanelVisible).toBe(true);
    // ② 「再拼一次」（next 槽）⇒ 0 心免体力重置，仍 zen，不清普通关崩溃快照。
    const next = clearPanelCenter('next');
    expect(game.tapDesign(next.x, next.y)).toBe(true);
    expect(game.phase).toBe('playing');
    expect(game.mode).toBe('zen');
    expect(game.levelIndex).toBe(0);
    expect(shell.meta!.stamina).toBe(0);
    expect(r.storage.get(CRASH_KEY)).toBe(crashPreset);
    // ③ 暂停 → 「回展厅」⇒ 先弹退出确认，确定放弃后菜单 + 展厅 overlay + 保章 + 游标还原。
    shell.onPause();
    expect(game.phase).toBe('paused');
    advanceFrames(shell, 0.4);
    const gm = pausePanelLayout('zen').buttons.find((b) => b.id === 'go-menu')!;
    expect(game.tapDesign((gm.rect.xMin + gm.rect.xMax) / 2, (gm.rect.yMin + gm.rect.yMax) / 2)).toBe(true);
    expect(shell.screen).toBe('play');
    expect(game.phase).toBe('paused');
    expect(game.snapshot.failConfirming).toBe(true);
    const yesRect = failConfirmLayout().buttons.find((b) => b.id === 'confirm-yes')!.rect;
    expect(game.tapDesign((yesRect.xMin + yesRect.xMax) / 2, (yesRect.yMin + yesRect.yMax) / 2)).toBe(true);
    expect(shell.screen).toBe('menu');
    expect(shell.overlay).toBe('gallery');
    expect(view(shell).galleryArcIndex).toBe(1);
    expect(game.mode).toBe('normal');
    expect(game.levelIndex).toBe(2);
    shell.dispose();
  });
});

describe('WXG-T-1189 Scenario 6 · 边界与异常拦截', () => {
  it('未通关关强行触发 gallery-start-zen ⇒ false 零切屏、体力不动', () => {
    const Z2: readonly BeadsLevelRaw[] = [simpleTestLevel(), simpleTestLevel({ id: 91 })];
    const K2 = levelIdentityKeys(Z2);
    const r = zenRig({
      starsByUid: { [K2[0]!]: 3 },
      maxUnlockedKey: K2[1],
      lastPlayedKey: K2[0],
    }, { levels: Z2, noAssemble: true, metaOverrides: { staminaCur: 5 } });
    openGalleryCard(r);
    // 纪念卡指向**未通关**的 L2（slot 1，stars=0）。
    (r.shell as unknown as { _viewData: { galleryCardLevelIndex: number } })._viewData.galleryCardLevelIndex = 1;
    const p = pointFor(r.shell, 'gallery-card', 'gallery-start-zen');
    expect(r.shell.tapMeta(p.x, p.y)).toBe(false);
    expect(r.shell.screen).toBe('menu');
    expect(r.shell.overlay).toBe('gallery-card');
    expect(r.shell.play.mode).toBe('normal');
    expect(r.shell.meta!.stamina).toBe(5);
    r.shell.dispose();
  });

  it('startZenLevel(-5)/(99999)/(NaN) 钳位进 zen playing 无抛错', () => {
    const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
    const services: GameServices = {
      events: new EventBus<EventMap>(), input: new InputManager(), storage: platform.createStorage(),
      audio: new AudioScheduler(new NullAudioBackend()),
      rng: createRng('zen-clamp'), viewport: new Viewport(750, 1334),
      assets: new NullAssetProvider(), platform: platform.info,
      rewardedAd: platform.createRewardedAdProvider(),
    };
    const game = new BeadsGame({ levels: Z3, saveKey: 'test.zen.clamp', noBootAssembly: true });
    game.init(services);
    expect(() => game.startZenLevel(-5)).not.toThrow();
    expect(game.mode).toBe('zen');
    expect(game.phase).toBe('playing');
    expect(game.levelIndex).toBe(0);
    expect(() => game.startZenLevel(99999)).not.toThrow();
    expect(game.levelIndex).toBe(Z3.length - 1);
    expect(() => game.startZenLevel(Number.NaN)).not.toThrow();
    expect(game.levelIndex).toBe(0);
    expect(game.mode).toBe('zen');
    expect(game.phase).toBe('playing');
    game.dispose();
  });

  it('禅意局后台暂停 ⇒ 面板「继续/托管/重新开始/回展厅」，崩溃快照零写入且普通关残局原封不动', () => {
    const r = zenRig({
      starsByUid: { [Z3K[0]!]: 3 },
      maxUnlockedKey: Z3K[2],
      lastPlayedKey: Z3K[2],
    }, { levels: Z3, noAssemble: true, metaOverrides: { staminaCur: 8 } });
    const shell = r.shell;
    const game = shell.play;
    expect(shell.startGame()).toBe(true);
    advanceFrames(shell, 1 / 60);
    placeBeads(game, 2);
    shell.onPause();
    const crashRaw = r.storage.get(CRASH_KEY);
    expect(crashRaw).not.toBeNull(); // 普通关残局已落盘
    game.startZenLevel(0); // 同屏直切禅意
    expect(game.mode).toBe('zen');
    shell.onPause();
    expect(game.phase).toBe('paused');
    expect(r.storage.get(CRASH_KEY)).toBe(crashRaw);
    advanceFrames(shell, 0.4);
    const texts = frameTexts(shell);
    expect(texts).toContain('继续');
    expect(texts).toContain('托管');
    expect(texts).toContain('重新开始');
    expect(texts).toContain('回展厅');
    expect(texts).not.toContain('重玩本关');
    expect(texts).not.toContain('回主菜单');
    shell.dispose();
  });
});
