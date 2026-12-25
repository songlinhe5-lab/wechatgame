/**
 * `[WXG-T-1294]` 阶段 2 感官升级包 D2 定向回归（spec `beads-phase2-transition-polish-and-perf-verify §6`）。
 *
 * 判据只钉工程可证面：
 * - **S1** 300ms 暖木亚麻卷帘进关转场：普通/每日/禅意三入口 + 下一关/重玩起播、单峰推进到点归 0、
 *   左右对称双帘双腿（`curtainLinen` blit / 程序化暖亚麻）、`reduceMotion` 直接 0 图元、不阻塞输入；
 * - **S2** 110ms 取消选中缓落：棋盘/托盘取消与换锚起播、抬起量平滑衰减到 0、落子/取回不触发、`reduceMotion` 跳过；
 * - **S3** 220ms 托盘抽屉展开：进度推进与从行记录、新增行错峰淡入、到点归 0、崩溃恢复与 `reduceMotion` 跳过；
 * - **S4** P2-1 双宿主 4 键登记 + P2-2 `CrashSnapshot.runFlowScore` 往返/钳制/老快照兼容；
 * - **S5** `JV-1` `SYN-48x48` `C4` 全感官帧零抛错/命令数有界、`ShellPerfProbe` 60fps 稳态合约、
 *   振荡周期 ≤ 1.5Hz 与单峰包络守卫。
 *
 * ⛔ 无 `Math.random()`（L4）；全部定步长 / 固定种子 / 手工构造局面。
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AudioScheduler,
  EventBus,
  InputManager,
  NullAssetProvider,
  NullAudioBackend,
  RenderModelBuilder,
  Viewport,
  createRng,
  type DrawCommand,
  type EventMap,
  type GameServices,
  type Storage,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { BeadsGame } from '../src/game/beads-game.js';
import { BeadsShell } from '../src/game/beads-shell.js';
import { defaultBeadsSave } from '../src/game/save-schema.js';
import { defaultBeadsMeta } from '../src/game/meta-save-schema.js';
import { CRASH_KEY, CRASH_VERSION, parseCrashSnapshot } from '../src/game/crash-snapshot.js';
import { FX_SHARD_FIELDS } from '../src/game/snapshot-shards.js';
import type { BeadsSnapshot } from '../src/game/state.js';
import {
  DESELECT_DROP_MS,
  DESIGN_H,
  DESIGN_W,
  FLIGHT_KIND_BOARD_TO_BOARD,
  FLIGHT_KIND_BOARD_TO_TRAY,
  FLIGHT_KIND_TRAY_TO_BOARD,
  FLIGHT_POOL_MAX,
  FLOW_FEVER_RIM_PERIOD_MS,
  FOCUS_RING_PERIOD_MS,
  LEVEL_ENTER_CURTAIN_HOLD_MS,
  LEVEL_ENTER_CURTAIN_MS,
  SELECT_LIFT_MS,
  SETTLE_SCORE_MAX,
  TRAY_BASE_SLOTS,
  TRAY_COLS,
  TRAY_DOT_PERIOD_MS,
  TRAY_EXPAND_MS,
  WALL_ROWS,
} from '../src/config/tuning.js';
import { DIALOG_CONTENT_TEXTURES } from '../src/config/tuning/dialog.js';
import { levelIdentityKeys, type BeadsLevelRaw } from '../src/config/levels.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { drawPlayPage } from '../src/view/play-page.js';
import { setMenuBitmapResolver } from '../src/view/meta-widgets.js';
import { createWhitelistBeadTintRuntime, setBeadTintRuntime } from '../src/view/bead-render.js';
import {
  curtainOverlayAlpha,
  curtainSlideFraction,
  deselectDropLiftRatio,
  trayExpandDisplayHeight,
  trayExpandRowAlpha,
} from '../src/view/scene-vfx.js';
import { ShellPerfProbe, type StressSampleInput } from '../src/diagnostics/shell-perf-probe.js';
import { metaLayout, type MetaAction, type MetaOverlay } from '../src/view/meta-view.js';
import { clearPanelLayout } from '../src/systems/clear-panel.js';
import {
  advancePastClearWave,
  createBeadsHarness,
  simpleTestLevel,
} from './helpers.js';

const STEP = 1 / 60;
const FRAME_MS = 16.7;
const DAY_NOON = new Date(2026, 11, 6, 12, 0, 0).getTime();

afterEach(() => {
  setMenuBitmapResolver(undefined);
  setBeadTintRuntime(undefined);
});

// ────────────────────────────────────────────────────────────── 共用助手

function renderPlay(snap: BeadsSnapshot): readonly DrawCommand[] {
  const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
  b.begin();
  drawPlayPage(b, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS, true);
  return b.end().commands;
}

const blitsOf = (cmds: readonly DrawCommand[], id: string) =>
  cmds.filter((c): c is Extract<DrawCommand, { kind: 'blit' }> => c.kind === 'blit' && c.textureId === id);
const rectsOf = (cmds: readonly DrawCommand[]) =>
  cmds.filter((c): c is Extract<DrawCommand, { kind: 'rect' }> => c.kind === 'rect');

/** 把测试夹具的 `reduceMotion` 打开（沿用 `board-camera.test.ts` 既有写法）。 */
function setReduceMotion(game: BeadsGame, value: boolean): void {
  (game as unknown as { _settings: { values: { reduceMotion: boolean } } })._settings.values.reduceMotion = value;
}

/** 盘面填满就位珠（直接走 `grid.fill`，不经落子判定 ⇒ 不触发过关相位）。 */
function fillEmptyBoard(game: BeadsGame): void {
  const grid = game.grid;
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const cell = grid.cell(r, c)!;
      if (!cell.void && cell.state === 'empty') grid.fill(r, c);
    }
  }
}

/** 逐格 give → select → tap 拼满当前盘（触发过关）。 */
function placeWholeBoard(game: BeadsGame): void {
  const grid = game.grid;
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      if (!grid.isFillable(r, c)) continue;
      const slot = game.giveTrayBead(grid.requiredColor(r, c));
      if (slot < 0) throw new Error(`托盘满：(${r},${c})`);
      expect(game.selectTraySlot(slot)).toBe(true);
      expect(game.tapGridCell(r, c)).toBe(true);
    }
  }
}

interface ShellRigOptions {
  saveKey: string;
  metaKey: string;
  levels: readonly BeadsLevelRaw[];
  saveOverrides?: Record<string, unknown>;
  metaOverrides?: Record<string, unknown>;
  now?: number;
  noAssemble?: boolean;
}

function shellRig(opts: ShellRigOptions): {
  shell: BeadsShell;
  storage: Storage;
  advance(seconds: number): void;
} {
  const platform = new NodePlatform({ width: DESIGN_W, height: DESIGN_H, pixelRatio: 2 });
  const storage = platform.createStorage();
  const services: GameServices = {
    events: new EventBus<EventMap>(),
    input: new InputManager(),
    audio: new AudioScheduler(new NullAudioBackend()),
    storage,
    rng: createRng('phase2-transition-test'),
    viewport: new Viewport(DESIGN_W, DESIGN_H),
    assets: new NullAssetProvider(),
    platform: platform.info,
    rewardedAd: platform.createRewardedAdProvider(),
  };
  const keys = levelIdentityKeys(opts.levels);
  storage.set(opts.saveKey, JSON.stringify({
    ...defaultBeadsSave(),
    runs: 4,
    onboarded: true,
    maxUnlockedKey: keys[keys.length - 1] ?? '',
    lastPlayedKey: keys[0] ?? '',
    ...(opts.saveOverrides ?? {}),
  }));
  storage.set(opts.metaKey, JSON.stringify({
    ...defaultBeadsMeta(),
    staminaCur: 8,
    ...(opts.metaOverrides ?? {}),
  }));
  const shell = new BeadsShell({
    clock: () => opts.now ?? DAY_NOON,
    initialScreen: 'menu',
    metaKey: opts.metaKey,
    play: {
      saveKey: opts.saveKey,
      levels: [...opts.levels],
      armClockOnStart: true,
      ...(opts.noAssemble ? { noBootAssembly: true } : {}),
    },
  });
  shell.init(services);
  return {
    shell,
    storage,
    advance: (seconds: number) => {
      const steps = Math.max(1, Math.round(seconds / STEP));
      for (let i = 0; i < steps; i++) shell.update(STEP);
    },
  };
}

function tapMetaPoint(shell: BeadsShell, overlay: MetaOverlay, id: MetaAction, slot?: number): void {
  const btn = metaLayout(overlay, WALL_ROWS, shell.menuAnchors)
    .buttons.find((b) => b.id === id && (slot === undefined || b.slot === slot));
  if (!btn) throw new Error(`菜单热区缺失：${id}`);
  expect(shell.tapMeta(btn.box.x + btn.box.w / 2, btn.box.y + btn.box.h / 2), `tap ${id}`).toBe(true);
}

// ══════════════════════════════════════════════════════════════ S1 · 300ms 进关卷帘

describe('WXG-T-1294 S1 · 300ms 暖木亚麻卷帘进关转场', () => {
  it('纯函数：curtainSlideFraction / curtainOverlayAlpha 单峰、边界与 reduceMotion 退化', () => {
    expect(LEVEL_ENTER_CURTAIN_MS).toBe(300);
    expect(curtainSlideFraction(0, false)).toBe(1);
    expect(curtainSlideFraction(1, false)).toBe(1);
    expect(curtainSlideFraction(-0.2, false)).toBe(1);
    expect(curtainSlideFraction(1.2, false)).toBe(1);
    expect(curtainSlideFraction(0.5, false)).toBeCloseTo(0.5, 6);
    // 起势缓：首帧附近仍近乎合拢（不得像旧 ease-out 那样首帧就露出大中缝）。
    expect(curtainSlideFraction(0.05, false)).toBeLessThan(0.02);
    // 单峰 0 往复：样本严格递增。
    let prev = 0;
    for (let i = 1; i <= 20; i++) {
      const v = curtainSlideFraction(i / 21, false);
      expect(v).toBeGreaterThan(prev);
      prev = v;
    }
    expect(curtainSlideFraction(0.5, true)).toBe(1);

    expect(curtainOverlayAlpha(0, false)).toBe(0);
    expect(curtainOverlayAlpha(1, false)).toBe(0);
    expect(curtainOverlayAlpha(0.5, false)).toBe(1);
    expect(curtainOverlayAlpha(0.75, false)).toBe(1);
    expect(curtainOverlayAlpha(0.875, false)).toBeCloseTo(0.5, 6);
    expect(curtainOverlayAlpha(0.99, false)).toBeCloseTo(0.04, 6);
    // 0.75 之后单调淡出。
    let prevA = 1;
    for (let i = 1; i <= 10; i++) {
      const v = curtainOverlayAlpha(0.75 + i * 0.02, false);
      expect(v).toBeLessThanOrEqual(prevA);
      prevA = v;
    }
    expect(curtainOverlayAlpha(0.5, true)).toBe(0);
  });

  it('FX 推进：arm 后单峰推进到点归 0；init() 与裸 goToLevel() 不触发', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.d2-s1-curtain' });
    const game = h.game;
    h.advance(STEP);
    expect(game.snapshot.curtainProgress).toBe(0);

    game.armLevelEnterCurtain();
    // 首帧立即处于完全合拢幕布态（progress > 0 但滑移量 ≈ 0），不会跳过闭幕帧。
    const pArm = game.snapshot.curtainProgress;
    expect(pArm).toBeGreaterThan(0);
    expect(curtainSlideFraction(pArm, false)).toBeLessThan(1e-5);

    // 即使首帧遇到 200ms 切关耗时尖峰（单帧大 dt），受单步上限 + 闭幕驻留保护，依然完全看到合拢幕布。
    game.update(0.2);
    expect(curtainSlideFraction(game.snapshot.curtainProgress, false)).toBeLessThan(1e-5);

    // 推过闭幕驻留期后开始对开。
    const holdSteps = Math.ceil(LEVEL_ENTER_CURTAIN_HOLD_MS / (STEP * 1000));
    for (let i = 0; i < holdSteps; i++) h.advance(STEP);
    const p0 = game.snapshot.curtainProgress;
    expect(p0).toBeGreaterThan(1e-4);

    // 窗内不阻塞输入：卷帘进行中照样可选中托盘珠。
    const slot = game.giveTrayBead(1);
    expect(slot).toBeGreaterThanOrEqual(0);
    expect(game.selectTraySlot(slot)).toBe(true);
    expect(game.snapshot.curtainProgress).toBeGreaterThan(0);

    let prev = p0;
    let sawReset = false;
    for (let i = 0; i < 40; i++) {
      h.advance(STEP);
      const p = game.snapshot.curtainProgress;
      if (sawReset) {
        expect(p).toBe(0);
      } else if (p === 0) {
        sawReset = true;
      } else {
        expect(p).toBeGreaterThanOrEqual(prev);
        prev = p;
      }
    }
    expect(sawReset).toBe(true);
    expect(prev).toBeGreaterThan(0.9); // 单峰逼近 1 后归 0

    // 裸 goToLevel 不触发卷帘。
    game.goToLevel(0);
    h.advance(STEP);
    expect(game.snapshot.curtainProgress).toBe(0);
  });

  it('渲染双腿：真腿双帘对称 blit + 中缝金珠；假腿程序化暖亚麻；静息 / reduceMotion 零卷帘图元', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.d2-s1-render' });
    h.advance(STEP);
    const base = h.game.snapshot as BeadsSnapshot;
    const mid: BeadsSnapshot = { ...base, curtainProgress: 0.5, reduceMotion: false };

    const halfW = DESIGN_W / 2;
    const fullH = DESIGN_H;
    const slide = curtainSlideFraction(0.5, false);
    const offset = halfW * slide;

    setMenuBitmapResolver(() => true);
    const real = renderPlay(mid);
    const curtainBlits = blitsOf(real, DIALOG_CONTENT_TEXTURES.curtainLinen);
    expect(curtainBlits, '真腿双帘 blit 恰 2').toHaveLength(2);
    expect(curtainBlits[0]!.x).toBeCloseTo(-offset, 6);
    expect(curtainBlits[0]!.w).toBeCloseTo(halfW, 6);
    expect(curtainBlits[1]!.x).toBeCloseTo(halfW + offset, 6);
    expect(curtainBlits[1]!.w).toBeCloseTo(halfW, 6);
    for (const c of curtainBlits) {
      expect(c.y).toBe(0);
      expect(c.h).toBeCloseTo(fullH, 6);
    }
    // 高屏完整性：高度直取实际画布高，逐机铺满不依赖快照 hudDy / capsuleBottom 偏移。
    const tallH = DESIGN_H + 291;
    const tallBuilder = new RenderModelBuilder(DESIGN_W, tallH);
    tallBuilder.begin();
    drawPlayPage(tallBuilder, mid, DEFAULT_PALETTE, DEMO_BEAD_INKS, true);
    const tallBlits = blitsOf(tallBuilder.end().commands, DIALOG_CONTENT_TEXTURES.curtainLinen);
    expect(tallBlits).toHaveLength(2);
    for (const c of tallBlits) {
      expect(c.y).toBe(0);
      expect(c.h).toBeCloseTo(tallH, 6);
    }
    // 淡出窗 α：progress 0.9 ⇒ (1-0.9)/0.25 = 0.4。
    const fadeSnap: BeadsSnapshot = { ...base, curtainProgress: 0.9, reduceMotion: false };
    const fading = renderPlay(fadeSnap);
    const fadedBlits = blitsOf(fading, DIALOG_CONTENT_TEXTURES.curtainLinen);
    expect(fadedBlits).toHaveLength(2);
    for (const c of fadedBlits) expect(c.alpha).toBeCloseTo(0.4, 6);

    setMenuBitmapResolver(() => false);
    const procedural = renderPlay(mid);
    expect(blitsOf(procedural, DIALOG_CONTENT_TEXTURES.curtainLinen)).toHaveLength(0);
    const curtainRects = rectsOf(procedural).filter(
      (c) => Math.abs(c.w - halfW) < 1e-6 && Math.abs(c.h - fullH) < 1e-6,
    );
    expect(curtainRects.length).toBeGreaterThanOrEqual(2);

    // 静息（progress 0）与 reduceMotion：零卷帘图元（与中性快照同流）。
    const rest: BeadsSnapshot = { ...base, curtainProgress: 0, reduceMotion: false };
    const rm: BeadsSnapshot = { ...base, curtainProgress: 0.5, reduceMotion: true };
    setMenuBitmapResolver(() => true);
    expect(blitsOf(renderPlay(rest), DIALOG_CONTENT_TEXTURES.curtainLinen)).toHaveLength(0);
    expect(blitsOf(renderPlay(rm), DIALOG_CONTENT_TEXTURES.curtainLinen)).toHaveLength(0);
    expect(JSON.stringify(renderPlay(rest))).toBe(JSON.stringify(renderPlay(rm)));
  });

  it('BeadsShell 三入口（普通 / 每日 / 禅意）切入对局后起播卷帘', () => {
    // ① 普通关：菜单主钮 startGame → _startLevel。
    const normal = shellRig({
      saveKey: 'wxgame.beads.test.d2-shell-normal.save',
      metaKey: 'wxgame.beads.test.d2-shell-normal.meta',
      levels: [simpleTestLevel()],
    });
    expect(normal.shell.startGame()).toBe(true);
    expect(normal.shell.screen).toBe('play');
    normal.advance(STEP);
    expect((normal.shell.play.snapshot as BeadsSnapshot).curtainProgress).toBeGreaterThan(0);
    normal.shell.dispose();

    // ② 每日挑战：open-daily → daily-start → _startDaily。
    const d6: BeadsLevelRaw[] = [0, 1, 2, 3, 4, 5].map((i) => simpleTestLevel({ id: 90 + i }));
    const daily = shellRig({
      saveKey: 'wxgame.beads.test.d2-shell-daily.save',
      metaKey: 'wxgame.beads.test.d2-shell-daily.meta',
      levels: d6,
      metaOverrides: { staminaCur: 0 },
      now: DAY_NOON,
      noAssemble: true,
    });
    tapMetaPoint(daily.shell, 'none', 'open-daily');
    tapMetaPoint(daily.shell, 'daily', 'daily-start');
    expect(daily.shell.screen).toBe('play');
    expect(daily.shell.play.mode).toBe('daily');
    daily.advance(STEP);
    expect((daily.shell.play.snapshot as BeadsSnapshot).curtainProgress).toBeGreaterThan(0);
    daily.shell.dispose();

    // ③ 禅意重拼：open-gallery → gallery-pick → gallery-start-zen → _startGalleryZen。
    const z3: BeadsLevelRaw[] = [simpleTestLevel(), simpleTestLevel({ id: 91 }), simpleTestLevel({ id: 92 })];
    const zk = levelIdentityKeys(z3);
    const zen = shellRig({
      saveKey: 'wxgame.beads.test.d2-shell-zen.save',
      metaKey: 'wxgame.beads.test.d2-shell-zen.meta',
      levels: z3,
      saveOverrides: {
        starsByUid: { [zk[0]!]: 3 },
        maxUnlockedKey: zk[2]!,
        lastPlayedKey: zk[2]!,
      },
      metaOverrides: { staminaCur: 0 },
      noAssemble: true,
    });
    tapMetaPoint(zen.shell, 'none', 'open-gallery');
    tapMetaPoint(zen.shell, 'gallery', 'gallery-pick', 0);
    zen.advance(0.25);
    expect(zen.shell.overlay).toBe('gallery-card');
    tapMetaPoint(zen.shell, 'gallery-card', 'gallery-start-zen');
    expect(zen.shell.screen).toBe('play');
    expect(zen.shell.play.mode).toBe('zen');
    zen.advance(STEP);
    expect((zen.shell.play.snapshot as BeadsSnapshot).curtainProgress).toBeGreaterThan(0);
    zen.shell.dispose();
  });

  it('下一关（advanceAfterClear）与 retryLevel 装配后起播卷帘', () => {
    // 下一关：拼满第 1 关 → 结算面板点 next。
    const next = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ id: 90 }), simpleTestLevel({ id: 91 })],
      saveKey: 'wxgame.beads.test.d2-s1-next',
    });
    placeWholeBoard(next.game);
    advancePastClearWave(next);
    expect(next.game.phase).toBe('level-clear');
    const rect = clearPanelLayout({ lastLevel: false }).buttons.find((b) => b.id === 'next')!.rect;
    expect(next.game.tapDesign((rect.xMin + rect.xMax) / 2, (rect.yMin + rect.yMax) / 2)).toBe(true);
    expect(next.game.phase).toBe('playing');
    expect(next.game.levelIndex).toBe(1);
    next.advance(STEP);
    expect(next.game.snapshot.curtainProgress).toBeGreaterThan(0);

    // 重玩：超时进 game-over → retryLevel。
    const retry = createBeadsHarness({
      levels: [simpleTestLevel({ time: 30 })],
      saveKey: 'wxgame.beads.test.d2-s1-retry',
    });
    retry.advance(32);
    expect(retry.game.phase).toBe('game-over');
    expect(retry.game.retryLevel()).toBe(true);
    expect(retry.game.phase).toBe('playing');
    retry.advance(STEP);
    expect(retry.game.snapshot.curtainProgress).toBeGreaterThan(0);
  });

  it('FX 清零：clearComboPresentations() 与 resetForLevel() 完整复位 3 组字段；8 字段登记在 FX_SHARD_FIELDS', () => {
    const newFields = [
      'curtainProgress',
      'deselectDropKind',
      'deselectDropRow',
      'deselectDropCol',
      'deselectDropSlot',
      'deselectDropLift',
      'trayExpandProgress',
      'trayExpandFromRows',
    ];
    for (const f of newFields) expect(FX_SHARD_FIELDS as readonly string[], `缺 ${f}`).toContain(f);

    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.d2-s1-fxreset' });
    const fx = (h.game as unknown as {
      _fx: {
        armLevelEnterCurtain(): void;
        armDeselectDrop(kind: 1 | 2, rowOrSlot: number, col: number, startLiftRatio: number): void;
        armTrayExpand(fromRows: number): void;
        clearComboPresentations(): void;
      };
    })._fx;
    fx.armLevelEnterCurtain();
    fx.armDeselectDrop(1, 2, 3, 0.6);
    fx.armTrayExpand(1);
    h.advance(STEP);
    let s = h.game.snapshot;
    expect(s.curtainProgress).toBeGreaterThan(0);
    expect(s.deselectDropKind).toBe(1);
    expect(s.deselectDropRow).toBe(2);
    expect(s.deselectDropCol).toBe(3);
    expect(s.deselectDropLift).toBeGreaterThan(0);
    expect(s.trayExpandProgress).toBeGreaterThan(0);
    expect(s.trayExpandFromRows).toBe(1);

    fx.clearComboPresentations();
    s = h.game.snapshot;
    expect(s.curtainProgress).toBe(0);
    expect(s.deselectDropKind).toBe(0);
    expect(s.deselectDropRow).toBe(-1);
    expect(s.deselectDropCol).toBe(-1);
    expect(s.deselectDropSlot).toBe(-1);
    expect(s.deselectDropLift).toBe(0);
    expect(s.trayExpandProgress).toBe(0);
    expect(s.trayExpandFromRows).toBe(0);

    // resetForLevel 同口径（goToLevel 重装本关）。
    fx.armLevelEnterCurtain();
    fx.armTrayExpand(1);
    h.advance(STEP);
    expect(h.game.snapshot.curtainProgress).toBeGreaterThan(0);
    h.game.goToLevel(0);
    s = h.game.snapshot;
    expect(s.curtainProgress).toBe(0);
    expect(s.trayExpandProgress).toBe(0);
    expect(s.trayExpandFromRows).toBe(0);
  });
});

// ══════════════════════════════════════════════════════════════ S2 · 110ms 取消选中缓落

describe('WXG-T-1294 S2 · 110ms 取消选中缓落（棋盘 & 托盘）', () => {
  it('纯函数：deselectDropLiftRatio 边界 / ease-out 衰减 / reduceMotion', () => {
    expect(DESELECT_DROP_MS).toBe(110);
    expect(deselectDropLiftRatio(0, 0.8, false)).toBe(0);
    expect(deselectDropLiftRatio(1, 0.8, false)).toBe(0);
    expect(deselectDropLiftRatio(0.5, 0.8, false)).toBeCloseTo(0.2, 6);
    expect(deselectDropLiftRatio(0.5, 2, false)).toBeCloseTo(0.25, 6);
    expect(deselectDropLiftRatio(0.5, 0, false)).toBe(0);
    expect(deselectDropLiftRatio(0.5, -1, false)).toBe(0);
    expect(deselectDropLiftRatio(0.5, 0.8, true)).toBe(0);
    let prev = 1;
    for (let i = 1; i <= 20; i++) {
      const v = deselectDropLiftRatio(i / 20, 1, false);
      expect(v).toBeLessThan(prev);
      prev = v;
    }
  });

  it('盘面选中换托盘锚：kind=1 且抬起量平滑衰减到 0 后归零；落子/取回不触发', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.d2-s2-board' });
    const game = h.game;
    fillEmptyBoard(game);
    expect(game.grid.setBead(0, 0, 3)).toBe(true);
    expect(game.selectBoardBead(0, 0)).toBe(true);
    h.advance(0.1);
    const liftBefore = game.snapshot.liftProgress;
    expect(liftBefore).toBeCloseTo(100 / SELECT_LIFT_MS, 3);

    const slot = game.giveTrayBead(1);
    expect(slot).toBeGreaterThanOrEqual(0);
    expect(game.selectTraySlot(slot)).toBe(true);
    let s = game.snapshot;
    expect(s.deselectDropKind).toBe(1);
    expect(s.deselectDropRow).toBe(0);
    expect(s.deselectDropCol).toBe(0);
    expect(s.deselectDropSlot).toBe(-1);
    expect(s.deselectDropLift).toBeCloseTo(liftBefore, 5);

    const lift0 = s.deselectDropLift;
    h.advance(STEP);
    s = game.snapshot;
    expect(s.deselectDropKind).toBe(1);
    expect(s.deselectDropLift).toBeGreaterThan(0);
    expect(s.deselectDropLift).toBeLessThan(lift0);

    h.advance(0.12);
    s = game.snapshot;
    expect(s.deselectDropKind).toBe(0);
    expect(s.deselectDropRow).toBe(-1);
    expect(s.deselectDropCol).toBe(-1);
    expect(s.deselectDropSlot).toBe(-1);
    expect(s.deselectDropLift).toBe(0);

    // 落子成功清除选中不播缓落。
    const place = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.d2-s2-place' });
    const g2 = place.game;
    const traySlot = g2.giveTrayBead(1);
    expect(g2.selectTraySlot(traySlot)).toBe(true);
    place.advance(0.1);
    expect(g2.snapshot.liftProgress).toBeGreaterThan(0);
    expect(g2.tapGridCell(0, 0)).toBe(true);
    expect(g2.snapshot.deselectDropKind).toBe(0);
    expect(g2.snapshot.deselectDropLift).toBe(0);
    place.advance(STEP);
    expect(g2.snapshot.deselectDropKind).toBe(0);

    // 取回（盘面锚消费）同样不播缓落。
    const take = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.d2-s2-retrieve' });
    const g3 = take.game;
    fillEmptyBoard(g3);
    expect(g3.grid.setBead(0, 0, 3)).toBe(true);
    expect(g3.selectBoardBead(0, 0)).toBe(true);
    take.advance(0.1);
    expect(g3.retrieveSelectedGroup()).toBe(true);
    expect(g3.snapshot.deselectDropKind).toBe(0);
    expect(g3.snapshot.deselectDropLift).toBe(0);
  });

  it('托盘取消/换槽：kind=2 且抬起量衰减；静默清托盘选中（盘面锚建立）同样触发 kind=2', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.d2-s2-tray' });
    const game = h.game;
    const s0 = game.giveTrayBead(1);
    const s1 = game.giveTrayBead(2);
    expect(s0).toBeGreaterThanOrEqual(0);
    expect(s1).toBeGreaterThanOrEqual(0);
    expect(s1).not.toBe(s0);
    expect(game.selectTraySlot(s0)).toBe(true);
    h.advance(0.1);
    const liftBefore = game.snapshot.liftProgress;
    expect(liftBefore).toBeCloseTo(100 / SELECT_LIFT_MS, 3);

    expect(game.selectTraySlot(s1)).toBe(true);
    let s = game.snapshot;
    expect(s.deselectDropKind).toBe(2);
    expect(s.deselectDropSlot).toBe(s0);
    expect(s.deselectDropRow).toBe(-1);
    expect(s.deselectDropCol).toBe(-1);
    expect(s.deselectDropLift).toBeCloseTo(liftBefore, 5);

    h.advance(STEP);
    s = game.snapshot;
    expect(s.deselectDropKind).toBe(2);
    expect(s.deselectDropLift).toBeLessThan(liftBefore);
    expect(s.deselectDropLift).toBeGreaterThan(0);

    h.advance(0.12);
    s = game.snapshot;
    expect(s.deselectDropKind).toBe(0);
    expect(s.deselectDropSlot).toBe(-1);
    expect(s.deselectDropLift).toBe(0);

    // 盘面锚建立时静默清托盘选中（`_clearTraySelection`）。
    const h2 = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.d2-s2-clear' });
    const g2 = h2.game;
    fillEmptyBoard(g2);
    expect(g2.grid.setBead(0, 0, 3)).toBe(true);
    const slot = g2.giveTrayBead(1);
    expect(g2.selectTraySlot(slot)).toBe(true);
    h2.advance(0.1);
    expect(g2.selectBoardBead(0, 0)).toBe(true);
    const s2 = g2.snapshot;
    expect(s2.deselectDropKind).toBe(2);
    expect(s2.deselectDropSlot).toBe(slot);
    expect(s2.deselectDropLift).toBeGreaterThan(0);
  });

  it('reduceMotion：选中切换 / 取消均直接归 0，不起播缓落', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.d2-s2-rm' });
    const game = h.game;
    fillEmptyBoard(game);
    expect(game.grid.setBead(0, 0, 3)).toBe(true);
    setReduceMotion(game, true);
    const s0 = game.giveTrayBead(1);
    const s1 = game.giveTrayBead(2);
    expect(game.selectBoardBead(0, 0)).toBe(true);
    h.advance(0.1);
    expect(game.selectTraySlot(s0)).toBe(true);
    let s = game.snapshot;
    expect(s.deselectDropKind).toBe(0);
    expect(s.deselectDropLift).toBe(0);
    expect(game.selectTraySlot(s1)).toBe(true);
    s = game.snapshot;
    expect(s.deselectDropKind).toBe(0);
    expect(s.deselectDropLift).toBe(0);
    // 卷帘同样跳过。
    game.armLevelEnterCurtain();
    h.advance(STEP);
    expect(game.snapshot.curtainProgress).toBe(0);
  });
});

// ══════════════════════════════════════════════════════════════ S3 · 220ms 托盘抽屉展开

describe('WXG-T-1294 S3 · 220ms 托盘扩容抽屉展开', () => {
  it('纯函数：trayExpandDisplayHeight / trayExpandRowAlpha 边界、超调与错峰', () => {
    expect(TRAY_EXPAND_MS).toBe(220);
    expect(trayExpandDisplayHeight(100, 300, 0, false)).toBe(300);
    expect(trayExpandDisplayHeight(100, 300, 1, false)).toBe(300);
    expect(trayExpandDisplayHeight(100, 300, 0.5, true)).toBe(300);
    expect(trayExpandDisplayHeight(100, 300, 0.5, false)).toBeCloseTo(302.5, 6); // easeOutBack c1=1.1 超调
    expect(trayExpandDisplayHeight(100, 300, 0.5, false)).toBeGreaterThan(300);
    expect(trayExpandDisplayHeight(300, 100, 0.5, false)).toBeGreaterThanOrEqual(100);
    // 回摆仍钳不低于 min(fromH,toH)。
    expect(trayExpandDisplayHeight(300, 100, 0.9, false)).toBe(100);
    for (let i = 1; i < 50; i++) {
      expect(trayExpandDisplayHeight(300, 100, i / 50, false)).toBeGreaterThanOrEqual(100);
    }
    expect(trayExpandDisplayHeight(Number.NaN, 300, 0.5, false)).toBe(300);

    expect(trayExpandRowAlpha(0, 1, 0, 0.5, false)).toBe(1); // 既有行恒满档
    expect(trayExpandRowAlpha(2, 1, 0, 0, false)).toBe(1);
    expect(trayExpandRowAlpha(2, 1, 0, 1, false)).toBe(1);
    expect(trayExpandRowAlpha(2, 1, 0, 0.5, true)).toBe(1);
    expect(trayExpandRowAlpha(2, 0, 0, 0.5, false)).toBe(1);
    expect(trayExpandRowAlpha(2, 1, 0, 0.5, false)).toBeCloseTo(0.5, 6);
    // 新增行按列左→右错峰：同 progress 下 col 越大 α 越小（≤ 1）。
    expect(trayExpandRowAlpha(2, 1, 12, 0.2, false)).toBe(0);
    const col0 = trayExpandRowAlpha(2, 1, 0, 0.4, false);
    const col4 = trayExpandRowAlpha(2, 1, 4, 0.4, false);
    const col8 = trayExpandRowAlpha(2, 1, 8, 0.4, false);
    const col12 = trayExpandRowAlpha(2, 1, 12, 0.4, false);
    expect(col0).toBeGreaterThan(col4);
    expect(col4).toBeGreaterThan(col8);
    expect(col8).toBeGreaterThan(col12);
    for (const v of [col0, col4, col8, col12]) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it('expandTray() 推进进度 220ms 归 0；记录 fromRows；animate=false / reduceMotion 跳过；渲染零抛错', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.d2-s3-expand' });
    const game = h.game;
    h.advance(STEP);
    expect(game.tray.capacity).toBe(TRAY_BASE_SLOTS);
    const fromRows1 = Math.ceil(TRAY_BASE_SLOTS / TRAY_COLS);
    expect(fromRows1).toBe(1);

    expect(game.expandTray()).toBe(true);
    expect(game.tray.capacity).toBe(24);
    let s = game.snapshot;
    expect(s.trayExpandProgress).toBe(0);
    expect(s.trayExpandFromRows).toBe(fromRows1);

    let prev = 0;
    let sawMid = false;
    let sawReset = false;
    for (let i = 0; i < 30; i++) {
      h.advance(STEP);
      const p = game.snapshot.trayExpandProgress;
      if (sawReset) {
        expect(p).toBe(0);
      } else if (p === 0) {
        sawReset = true;
      } else {
        if (p > 0 && p < 1) sawMid = true;
        expect(p).toBeGreaterThanOrEqual(prev);
        prev = p;
      }
    }
    expect(sawMid).toBe(true);
    expect(sawReset).toBe(true);
    s = game.snapshot;
    expect(s.trayExpandProgress).toBe(0);
    expect(s.trayExpandFromRows).toBe(0);

    // 第二档 24→48：fromRows = 2。
    expect(game.expandTray()).toBe(true);
    expect(game.tray.capacity).toBe(48);
    h.advance(0.1);
    s = game.snapshot;
    expect(s.trayExpandFromRows).toBe(2);
    expect(s.trayExpandProgress).toBeGreaterThan(0);
    expect(s.trayExpandProgress).toBeLessThan(1);

    // 渲染：展开中点零抛错且与静态帧命令流不同；所有 rect/blit 宽高为正。
    const mid = renderPlay(s);
    for (const c of mid) {
      if (c.kind === 'rect' || c.kind === 'blit') {
        expect(c.w).toBeGreaterThan(0);
        expect(c.h).toBeGreaterThan(0);
      }
    }
    const staticSnap: BeadsSnapshot = { ...s, trayExpandProgress: 0, trayExpandFromRows: 0 };
    const staticCmds = renderPlay(staticSnap);
    expect(JSON.stringify(mid)).not.toBe(JSON.stringify(staticCmds));

    // 到点归 0 ⇒ 恢复静态帧（字段回到中性）。
    h.advance(0.15);
    s = game.snapshot;
    expect(s.trayExpandProgress).toBe(0);
    expect(s.trayExpandFromRows).toBe(0);

    // animate=false 跳过动画（崩溃恢复同判例）。
    const h2 = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.d2-s3-noanim' });
    expect(h2.game.expandTray(false)).toBe(true);
    h2.advance(STEP);
    expect(h2.game.snapshot.trayExpandProgress).toBe(0);
    expect(h2.game.snapshot.trayExpandFromRows).toBe(0);

    // reduceMotion 跳过动画。
    const h3 = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.d2-s3-rm' });
    setReduceMotion(h3.game, true);
    expect(h3.game.expandTray()).toBe(true);
    h3.advance(STEP);
    expect(h3.game.snapshot.trayExpandProgress).toBe(0);
    expect(h3.game.snapshot.trayExpandFromRows).toBe(0);
  });

  it('崩溃恢复扩容态：容量还原且不播抽屉动画', () => {
    const storage = new NodePlatform({ width: DESIGN_W, height: DESIGN_H, pixelRatio: 2 }).createStorage();
    const key = 'wxgame.beads.test.d2-s3-crash';
    const first = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: key, storage });
    expect(first.game.expandTray()).toBe(true);
    first.advance(0.05);
    expect(first.game.snapshot.trayExpandProgress).toBeGreaterThan(0);
    first.game.onPause();
    const raw = storage.get(CRASH_KEY);
    expect(raw).not.toBeNull();
    expect((JSON.parse(raw!) as Record<string, unknown>)['trayExpanded']).toBe(true);

    const relaunch = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: key, storage });
    const restored = relaunch.game;
    expect(restored.phase).toBe('paused');
    expect(restored.tray.capacity).toBe(24);
    expect(restored.snapshot.trayExpandProgress).toBe(0);
    expect(restored.snapshot.trayExpandFromRows).toBe(0);
    relaunch.advance(0.05);
    expect(restored.snapshot.trayExpandProgress).toBe(0);
    expect(restored.snapshot.trayExpandFromRows).toBe(0);
  });
});

// ══════════════════════════════════════════════════════ S4 · P2-1 4 键 & P2-2 流分保值

describe('WXG-T-1294 S4 · P2-1 双宿主 4 键齐全 & P2-2 runFlowScore 崩溃恢复', () => {
  it('DIALOG_CONTENT_TEXTURES 19 键（`[WXG-T-1428]` 连击四档牌面 +4）；4 键在 Cocos carrier + dev/harness + serve-harness 均登记', () => {
    expect(Object.keys(DIALOG_CONTENT_TEXTURES)).toHaveLength(19);
    expect(DIALOG_CONTENT_TEXTURES.curtainLinen).toBe('bitmap__ui_curtain_linen');
    expect(existsSync(fileURLToPath(new URL('../cocos/assets/textures/ui_curtain_linen.jpg', import.meta.url)))).toBe(true);
    expect(existsSync(fileURLToPath(new URL('../design/art/final/assets/play/ui_curtain_linen.png', import.meta.url)))).toBe(true);

    const carrier = readFileSync(fileURLToPath(new URL('../cocos/assets/scripts/host/beads-blit-carrier.ts', import.meta.url)), 'utf8');
    const harnessMain = readFileSync(fileURLToPath(new URL('../../../dev/harness/main.ts', import.meta.url)), 'utf8');
    const serve = readFileSync(fileURLToPath(new URL('../../../tools/scripts/serve-harness.mjs', import.meta.url)), 'utf8');
    const files = [
      'ui_combo_plaque_wood_9s',
      'ui_combo_plaque_gold_9s',
      'ui_badge_new_best',
      'ui_curtain_linen',
    ];
    for (const f of files) {
      expect(carrier.includes(`path: '${f}'`), `carrier 缺 ${f}`).toBe(true);
      expect(harnessMain.includes(`/play-assets/${f}.png`), `harness 缺 ${f}`).toBe(true);
    }
    expect(serve.includes("'/play-assets/'")).toBe(true);
    expect(serve.includes("'final', 'assets', 'play'")).toBe(true);
  });

  it('parseCrashSnapshot：runFlowScore 缺失/非法降级 0，有限数向下取整钳 [0, SETTLE_SCORE_MAX]，版本保持 1', () => {
    expect(CRASH_VERSION).toBe(1);
    const ctx = { levelCount: 1, fillableCountFor: () => 30 };
    const base = {
      version: 1,
      mode: 'normal',
      levelIndex: 0,
      gridFilled: '0'.repeat(30),
      traySlots: Array.from({ length: TRAY_BASE_SLOTS }, () => ({ colorIdx: 0 })),
      trayExpanded: false,
      traySelected: -1,
      remaining: 120,
      timeTotal: 300,
      spawnAcc: 1,
      spawnInterval: 4,
      spawnFullReported: false,
    };
    const missing = parseCrashSnapshot(base, ctx);
    expect(missing.snapshot).not.toBeNull();
    expect(missing.snapshot!.runFlowScore).toBe(0);

    const value = parseCrashSnapshot({ ...base, runFlowScore: 2400 }, ctx);
    expect(value.snapshot?.runFlowScore).toBe(2400);

    expect(parseCrashSnapshot({ ...base, runFlowScore: -5 }, ctx).snapshot?.runFlowScore).toBe(0);
    expect(parseCrashSnapshot({ ...base, runFlowScore: 1234.9 }, ctx).snapshot?.runFlowScore).toBe(1234);
    expect(parseCrashSnapshot({ ...base, runFlowScore: SETTLE_SCORE_MAX + 500 }, ctx).snapshot?.runFlowScore).toBe(SETTLE_SCORE_MAX);
    expect(parseCrashSnapshot({ ...base, runFlowScore: 'abc' }, ctx).snapshot?.runFlowScore).toBe(0);
    expect(parseCrashSnapshot({ ...base, runFlowScore: Number.NaN }, ctx).snapshot?.runFlowScore).toBe(0);
    expect(parseCrashSnapshot({ ...base, runFlowScore: Number.POSITIVE_INFINITY }, ctx).snapshot?.runFlowScore).toBe(0);
  });

  it('杀进程恢复：_runFlowScore 2400 往返保值；老快照缺字段降级 0 且不丢档', () => {
    const storage = new NodePlatform({ width: DESIGN_W, height: DESIGN_H, pixelRatio: 2 }).createStorage();
    const key = 'wxgame.beads.test.d2-s4-crash';
    const first = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: key, storage });
    const game = first.game;
    const firstCell = { row: 0, col: 0 };
    const slot = game.giveTrayBead(game.grid.requiredColor(firstCell.row, firstCell.col));
    expect(game.selectTraySlot(slot)).toBe(true);
    expect(game.tapGridCell(firstCell.row, firstCell.col)).toBe(true);
    const filledBefore = game.grid.filledCount;
    expect(filledBefore).toBe(1);
    (game as unknown as { _runFlowScore: number })._runFlowScore = 2400;
    game.onPause();
    const raw = storage.get(CRASH_KEY);
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw!) as Record<string, unknown>;
    expect(parsed['version']).toBe(1);
    expect(parsed['runFlowScore']).toBe(2400);

    const relaunch = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: key, storage });
    const restored = relaunch.game;
    expect(restored.phase).toBe('paused');
    expect((restored as unknown as { _runFlowScore: number })._runFlowScore).toBe(2400);
    expect(restored.grid.filledCount).toBe(filledBefore);

    // 老 v1 快照（无 runFlowScore 字段）：降级 0，棋盘/相位不丢档。
    const legacy = { ...parsed };
    delete legacy['runFlowScore'];
    storage.set(CRASH_KEY, JSON.stringify(legacy));
    const legacyBoot = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: key, storage });
    const legacyGame = legacyBoot.game;
    expect(legacyGame.phase).toBe('paused');
    expect(legacyGame.grid.filledCount).toBe(filledBefore);
    expect((legacyGame as unknown as { _runFlowScore: number })._runFlowScore).toBe(0);
  });
});

// ═══════════════════════════════════════════════════ S5 · JV-1 48×48 全感官与频闪守卫

describe('WXG-T-1294 S5 · JV-1 48×48 全感官压测与 §3.8 守卫', () => {
  it('振荡周期 ≤ 1.5Hz；新增三项时长精确且为单峰包络（0 往复）', () => {
    expect(LEVEL_ENTER_CURTAIN_MS).toBe(300);
    expect(DESELECT_DROP_MS).toBe(110);
    expect(TRAY_EXPAND_MS).toBe(220);
    expect(FLOW_FEVER_RIM_PERIOD_MS).toBe(900);
    expect(FOCUS_RING_PERIOD_MS).toBe(1100);
    expect(TRAY_DOT_PERIOD_MS).toBe(1200);
    for (const period of [FLOW_FEVER_RIM_PERIOD_MS, FOCUS_RING_PERIOD_MS, TRAY_DOT_PERIOD_MS]) {
      expect(1000 / period).toBeLessThanOrEqual(1.5);
    }
    // 卷帘对开 / 遮罩淡出 / 缓落衰减：单峰单调，零往复（窗内 (0,1)；p=0 边界按契约返 1）。
    let slidePrev = curtainSlideFraction(1 / 51, false);
    let dropPrev = deselectDropLiftRatio(1 / 51, 1, false);
    for (let i = 2; i <= 50; i++) {
      const slide = curtainSlideFraction(i / 51, false);
      expect(slide).toBeGreaterThan(slidePrev);
      slidePrev = slide;
      const drop = deselectDropLiftRatio(i / 51, 1, false);
      expect(drop).toBeLessThan(dropPrev);
      dropPrev = drop;
    }
    for (let i = 1; i <= 10; i++) {
      expect(curtainOverlayAlpha(0.75 + i * 0.02, false)).toBeLessThanOrEqual(curtainOverlayAlpha(0.75 + (i - 1) * 0.02, false));
    }
    // 抽屉高度：单次超调后回归 toH（至多 1 个局部极值）。
    let peaks = 0;
    let prevDelta = 0;
    for (let i = 1; i <= 60; i++) {
      const p = i / 61;
      const delta = trayExpandDisplayHeight(100, 300, p, false) - 300;
      if (i > 1 && delta < 0 && prevDelta > 0) peaks += 1;
      prevDelta = delta;
    }
    expect(peaks).toBeLessThanOrEqual(1);
    expect(trayExpandDisplayHeight(100, 300, 1, false)).toBe(300);
  });

  it('ShellPerfProbe 60fps 稳态合约：60 帧 16.7ms 判 smooth，全字段有限', () => {
    const probe = new ShellPerfProbe();
    probe.startStress('d2-c4-steady', 0);
    const input: StressSampleInput = {
      frameMs: FRAME_MS,
      stepsSinceDraw: 1,
      gridLeft: 0,
      camZoom: 2,
      dragging: false,
      gliding: false,
      flightCount: 0,
      moveEventCount: 0,
      drawCost: null,
    };
    for (let i = 0; i < 60; i++) probe.sampleStressFrame(input);
    const summary = probe.stopStress();
    expect(summary).not.toBeNull();
    if (!summary) return;
    expect(summary.frames).toBe(60);
    expect(summary.verdict).toBe('smooth');
    expect(summary.dtMedianMs).toBeCloseTo(FRAME_MS, 6);
    expect(summary.dtP95Ms).toBeCloseTo(FRAME_MS, 6);
    expect(summary.dtMaxMs).toBeCloseTo(FRAME_MS, 6);
    for (const v of Object.values(summary)) {
      if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true);
    }
  });

  it('SYN-48x48 C4 全感官满载帧：零抛错、命令数有界、rect/blit 正尺寸、reduceMotion 不抛错', () => {
    const colors = '1234567';
    const pattern: string[] = [];
    for (let r = 0; r < 48; r++) {
      let row = '';
      for (let c = 0; c < 48; c++) row += colors[(r + c) % colors.length];
      pattern.push(row);
    }
    const level: BeadsLevelRaw = {
      uid: 'L90048',
      id: 9048,
      name: '合成48',
      cols: 48,
      rows: 48,
      time: 600,
      swaps: [[0, 0, 0, 1] as [number, number, number, number]],
      cycleProfile: 'short',
      decoys: [],
      pattern,
    };
    const h = createBeadsHarness({ noAssemble: true, levels: [level], saveKey: 'wxgame.beads.test.d2-s5-c4' });
    const game = h.game;
    expect(game.tray.capacity).toBe(TRAY_BASE_SLOTS);
    expect(game.expandTray()).toBe(true);
    expect(game.expandTray()).toBe(true);
    expect(game.tray.capacity).toBe(48);
    h.advance(STEP);

    const snap = game.snapshot as BeadsSnapshot;
    // C3 基础：满盘错位 + 48 槽满托 + 选中槽 0 + 32 槽飞行。
    for (const cell of snap.cells) {
      if (cell.void || cell.state === 'locked') continue;
      cell.state = 'filled';
      cell.beadColorIdx = (cell.colorIdx % 7) + 1;
    }
    for (let k = 0; k < snap.traySlots.length; k++) {
      snap.traySlots[k]!.state = 'holding';
      snap.traySlots[k]!.colorIdx = (k % 6) + 1;
    }
    snap.traySlots[0]!.state = 'selected';
    snap.liftProgress = 1;
    for (let i = 0; i < FLIGHT_POOL_MAX; i++) {
      snap.flightKinds[i] = 0;
      snap.flightFromRows[i] = -1;
      snap.flightFromCols[i] = -1;
      snap.flightToRows[i] = -1;
      snap.flightToCols[i] = -1;
      snap.flightSlots[i] = -1;
      snap.flightColors[i] = 0;
      snap.flightProgress[i] = 0;
      snap.flightPopProgress[i] = 0;
    }
    snap.flightCount = 0;
    snap.activeColorIdx = 1;
    snap.focusDimProgress = 1;
    snap.trayActionableMask = 0b111110;
    const trayN = snap.traySlots.length;
    for (let i = 0; i < 16; i++) {
      snap.flightKinds[i] = FLIGHT_KIND_BOARD_TO_TRAY;
      snap.flightFromRows[i] = (i * 7) % snap.gridRows;
      snap.flightFromCols[i] = (i * 11) % snap.gridCols;
      snap.flightSlots[i] = i % trayN;
      snap.flightColors[i] = 1 + (i % 6);
      snap.flightProgress[i] = (1 + (i % 8)) / 9;
    }
    for (let i = 0; i < 8; i++) {
      const k = 16 + i;
      snap.flightKinds[k] = FLIGHT_KIND_TRAY_TO_BOARD;
      snap.flightSlots[k] = i % trayN;
      snap.flightToRows[k] = (k * 5) % snap.gridRows;
      snap.flightToCols[k] = (k * 13) % snap.gridCols;
      snap.flightColors[k] = 1 + (k % 6);
      snap.flightProgress[k] = (1 + (k % 8)) / 9;
    }
    for (let i = 0; i < 8; i++) {
      const k = 24 + i;
      snap.flightKinds[k] = FLIGHT_KIND_BOARD_TO_BOARD;
      snap.flightFromRows[k] = (k * 3) % snap.gridRows;
      snap.flightFromCols[k] = (k * 17) % snap.gridCols;
      snap.flightToRows[k] = (k * 11) % snap.gridRows;
      snap.flightToCols[k] = (k * 7) % snap.gridCols;
      snap.flightColors[k] = 1 + (k % 6);
      snap.flightProgress[k] = (1 + (k % 8)) / 9;
    }
    snap.flightCount = 32;

    // C4 全感官叠加：16 冲击环 + 4 槽 Lv4 飘字 + Lv4 Fever 盘缘 + 4 槽飞钟 + 弹跳 + 抽屉 + 缓落 + 卷帘。
    for (let i = 0; i < 16; i++) {
      snap.impactRows[i] = (i * 5) % snap.gridRows;
      snap.impactCols[i] = (i * 7) % snap.gridCols;
      snap.impactColors[i] = 1 + (i % 6);
      snap.impactProgress[i] = 0.2 + (i % 7) * 0.1;
      snap.impactTiers[i] = i % 3;
    }
    snap.impactCount = 16;
    for (let i = 0; i < 4; i++) {
      snap.comboToastStreaks[i] = 15 + i;
      snap.comboToastTiers[i] = 4;
      snap.comboToastRows[i] = (i * 3) % snap.gridRows;
      snap.comboToastCols[i] = (i * 5) % snap.gridCols;
      snap.comboToastProgress[i] = 0.2 + i * 0.12;
      snap.comboToastPoints[i] = 30 + i * 10;
    }
    snap.comboToastCount = 4;
    snap.flowComboTier = 4;
    snap.flowComboMultiplier = 5;
    snap.flowComboWindowRatio = 1;
    snap.flowComboStreak = 20;
    snap.phaseElapsed = 0.35;
    for (let i = 0; i < 4; i++) {
      snap.timeFlySeconds[i] = 3 + i;
      snap.timeFlyReason[i] = i % 2;
      snap.timeFlyRows[i] = (i * 4) % snap.gridRows;
      snap.timeFlyCols[i] = (i * 6) % snap.gridCols;
      snap.timeFlyProgress[i] = 0.25 + i * 0.12;
    }
    snap.timeFlyCount = 4;
    snap.timerBounceProgress = 0.5;
    const unlockedRows = Math.ceil(snap.traySlots.length / 12);
    expect(unlockedRows).toBe(4);
    snap.trayExpandFromRows = unlockedRows - 1;
    snap.trayExpandProgress = 0.5;
    let dropRow = 0;
    let dropCol = 0;
    outer: for (let r = 0; r < snap.gridRows; r++) {
      for (let c = 0; c < snap.gridCols; c++) {
        const cell = snap.cells[r * snap.gridCols + c];
        if (cell && cell.state === 'filled') {
          dropRow = r;
          dropCol = c;
          break outer;
        }
      }
    }
    snap.deselectDropKind = 1;
    snap.deselectDropRow = dropRow;
    snap.deselectDropCol = dropCol;
    snap.deselectDropSlot = -1;
    snap.deselectDropLift = 0.5;
    snap.curtainProgress = 0.5;
    snap.reduceMotion = false;

    setBeadTintRuntime(createWhitelistBeadTintRuntime((id) => id));
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    drawPlayPage(b, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS, true);
    const model = b.end();
    const total = model.commands.length;
    expect(total).toBeGreaterThan(1000);
    expect(total).toBeLessThan(8000);
    let blitCount = 0;
    for (const c of model.commands) {
      if (c.kind === 'blit') blitCount += 1;
      if (c.kind === 'rect' || c.kind === 'blit') {
        expect(Number.isFinite(c.x) && Number.isFinite(c.y)).toBe(true);
        expect(c.w).toBeGreaterThan(0);
        expect(c.h).toBeGreaterThan(0);
      }
    }
    expect(blitCount).toBeGreaterThan(0);

    // reduceMotion 全关停：卷帘 / 缓落 / 抽屉均退化为静态，不抛错且命令数不增。
    snap.reduceMotion = true;
    const b2 = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b2.begin();
    drawPlayPage(b2, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS, true);
    const rmModel = b2.end();
    expect(rmModel.commands.length).toBeGreaterThan(0);
    expect(rmModel.commands.length).toBeLessThanOrEqual(total);
    expect(blitsOf(rmModel.commands, DIALOG_CONTENT_TEXTURES.curtainLinen)).toHaveLength(0);
  });
});
