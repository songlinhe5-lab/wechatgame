/**
 * Shared test helpers.
 *
 * Builds a fully wired `GameServices` bundle backed by the Node platform, so
 * beads tests exercise the real framework services (event bus, input manager,
 * audio scheduler, save manager) rather than hand-rolled doubles.
 */

import {
  EventBus,
  InputManager,
  AudioScheduler,
  NullAudioBackend,
  NullAssetProvider,
  createRng,
  Viewport,
  type EventMap,
  type GameServices,
  type RewardedAdProvider,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { BeadsGame } from '../src/game/beads-game.js';
import { CLEAR_PANEL_DELAY_MS, FLIGHT_TRAY_TO_BOARD_MS, solverSequenceMs, IDENTITY_CAMERA, type PowerupType } from '../src/config/tuning.js';
import { colorIndexOfChar } from '../src/config/bead-charset.js';
// ADR-0034 **DEC-2** 的身份轴：夹具的星账一律从**关卡表**派生（⛔ 硬写本版 token 快照，K-152）。
import { LEVELS, levelIdentityKeys, type BeadsLevelRaw } from '../src/config/levels.js';

export interface Harness {
  readonly services: GameServices;
  readonly game: BeadsGame;
  readonly audio: NullAudioBackend;
  readonly events: EventBus<EventMap>;
  readonly input: InputManager;
  readonly storage: ReturnType<NodePlatform['createStorage']>;
  readonly platform: NodePlatform;
  /** Advance the game by `seconds` in fixed 1/60 steps. */
  advance(seconds: number, step?: number): void;
  /** Record every emitted event. */
  readonly emitted: { type: string; payload: unknown }[];
  /** Count emissions of a given type. */
  count(type: string): number;
  /** All payloads emitted for a type. */
  all<T = unknown>(type: string): T[];
  /** Last payload emitted for a type. */
  last<T = unknown>(type: string): T | undefined;
}

export interface HarnessOptions {
  /**
   * `[WXG-T-1081]` 是否把**计时起跑闸**预置为开（默认 true）。
   *
   * 生产默认为关（进关后要等玩家第一次有效选中才起跑）。但绝大多数测试用 `advance()` 推动关卡
   * （等超时 / 等结算），闸门关着会让这些 `while (phase === 'playing')` 循环永不结束 ⇒ 夹具默认开。
   * **要测闸门本身**（零输入不计时）请传 `armClock: false`。
   */
  armClock?: boolean;
  seed?: string;
  saveKey?: string;
  levels?: readonly BeadsLevelRaw[];
  /** Sprint run length override (C1 validation input). */
  sprintTime?: number;
  /** Share a storage instance between harnesses to simulate a relaunch. */
  storage?: ReturnType<NodePlatform['createStorage']>;
  /** Override the platform rewarded-ad (default = Node Mock pending settle). */
  rewardedAd?: RewardedAdProvider;
  /**
   * 测试专用：跳过 BOOT 期错位装配（透传 `BeadsGameOptions.noBootAssembly`）。
   * 默认**装配**（生产语义）；旧「空盘放置流」测试置 true 后自行构造场景。
   */
  noAssemble?: boolean;
  /**
   * [WXG-T-262] 默认 true：夹具装配后钉恒等档（见 `pinIdentityCamera`）；置 false 则保留
   * 生产 fit 初始视图（专给验证 fit/缩放传导本身的判据腿用）。
   */
  noCameraPin?: boolean;
  /** 透传 `BeadsGameOptions.canStartRun`（新局开局体力闸门，WXG-T-164）。 */
  canStartRun?: () => boolean;
  /** 透传 `BeadsGameOptions.onStaminaRefill`（广告加心激励位发奖，WXG-T-164）。 */
  onStaminaRefill?: () => void;
  /** 透传 `BeadsGameOptions.onMenuRequest`（回主菜单意图上报，core-loop v2.3）。 */
  onMenuRequest?: () => void;
  /** 透传 `BeadsGameOptions.onPowerupPurchase`（§3.6 v1.80 豆子购买扣款腿）。 */
  onPowerupPurchase?: (type: PowerupType) => boolean;
  /** 透传 `BeadsGameOptions.getPowerupBalance`（`[WXG-T-1262]` 购买确认弹窗余额读数腿）。 */
  getPowerupBalance?: () => number;
  /** 透传 `BeadsGameOptions.canWatchStaminaAd`（§3.14 v1.80 广告加心日限闸门）。 */
  canWatchStaminaAd?: () => boolean;
  /**
   * `[WXG-T-1321]` 透传 `BeadsGameOptions.canAdvanceAcrossArc`（跨章推进闸门，S-4）。
   * 生产由 shell 注入门票闸门；harness **默认不设门**（= 无 shell 嵌入语义），要测门票分流
   * 的用例显式传入（判例 = `arc-chapter-finish.test.ts::shellLikeGate`）。
   */
  canAdvanceAcrossArc?: (fromIndex: number, toIndex: number) => boolean;
  /** 透传 `BeadsGameOptions.onCommandApplied`（EP15-S3 录制钩子）。 */
  onCommandApplied?: (
    type: 'selectBoardBead' | 'retrieveSelectedGroup' | 'selectTraySlot' | 'tapGridCell' | 'usePowerup' | 'expandTray',
    args: Readonly<Record<string, number | string>>,
    elapsedMs: number,
  ) => void;
}

export function createBeadsHarness(options: HarnessOptions = {}): Harness {
  const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
  const storage = options.storage ?? platform.createStorage();
  const events = new EventBus<EventMap>();
  const input = new InputManager();
  const audioBackend = new NullAudioBackend();
  const audio = new AudioScheduler(audioBackend);

  const services: GameServices = {
    events,
    input,
    audio,
    storage,
    rng: createRng(options.seed ?? 'beads-test-seed'),
    viewport: new Viewport(750, 1334),
    assets: new NullAssetProvider(),
    platform: platform.info,
    rewardedAd: options.rewardedAd ?? platform.createRewardedAdProvider(),
  };

  const game = new BeadsGame({
    saveKey: options.saveKey ?? 'wxgame.beads.test.save',
    ...(options.levels ? { levels: options.levels } : {}),
    ...(options.sprintTime !== undefined ? { sprintTime: options.sprintTime } : {}),
    ...(options.noAssemble ? { noBootAssembly: true } : {}),
    ...(options.canStartRun ? { canStartRun: options.canStartRun } : {}),
    ...(options.onStaminaRefill ? { onStaminaRefill: options.onStaminaRefill } : {}),
    ...(options.onMenuRequest ? { onMenuRequest: options.onMenuRequest } : {}),
    ...(options.onPowerupPurchase ? { onPowerupPurchase: options.onPowerupPurchase } : {}),
    ...(options.getPowerupBalance ? { getPowerupBalance: options.getPowerupBalance } : {}),
    ...(options.canWatchStaminaAd ? { canWatchStaminaAd: options.canWatchStaminaAd } : {}),
    ...(options.canAdvanceAcrossArc ? { canAdvanceAcrossArc: options.canAdvanceAcrossArc } : {}),
    ...(options.onCommandApplied ? { onCommandApplied: options.onCommandApplied } : {}),
    ...(options.armClock !== false ? { armClockOnStart: true } : {}),
  });
  // `[WXG-T-1081]` 见 `HarnessOptions.armClock`：夹具默认已起跑、生产默认等首次操作。
  // ⚠ 置位**不能只在构造后做一次**：`startLevel` / sprint 重置会把闸门关回 false（生产语义），
  // 而多数测试是先建 harness 再让游戏自己开局 ⇒ 改为在每次 `advance` 前保证（见下方 advance）。


  const emitted: { type: string; payload: unknown }[] = [];
  const tracked = [
    'tray:spawned',
    'tray:selected',
    'board:selected',
    'tray:stored',
    'bead:placed',
    'bead:rejected',
    'tray:full',
    'tray:expanded',
    'powerup:used',
    'timer:tick',
    'timer:urgent',
    'timer:bonus',
    'level:cleared',
    'level:failed',
    'game:paused',
    'game:resumed',
    'combo:up',
    'combo:break',
    'sprint:stage',
    'sprint:ended',
  ];
  for (const type of tracked) {
    events.on(type, (payload) => emitted.push({ type, payload }));
  }

  game.init(services);
  if (!options.noCameraPin) pinIdentityCamera(game);

  const harness: Harness = {
    services,
    game,
    audio: audioBackend,
    events,
    input,
    storage,
    platform,
    emitted,
    advance(seconds: number, step = 1 / 60): void {
      const steps = Math.max(1, Math.round(seconds / step));
      for (let i = 0; i < steps; i++) {
        input.beginFrame();
        game.update(step);
        input.endFrame(step);
      }
    },
    count(type: string): number {
      return emitted.filter((e) => e.type === type).length;
    },
    all<T>(type: string): T[] {
      return emitted.filter((e) => e.type === type).map((e) => e.payload as T);
    },
    last<T>(type: string): T | undefined {
      for (let i = emitted.length - 1; i >= 0; i--) {
        if (emitted[i]!.type === type) return emitted[i]!.payload as T;
      }
      return undefined;
    },
  };

  return harness;
}

/**
 * [WXG-T-262] 夹具统一钉**恒等档**：适配新政（用户裁「不是 1:1，整盘放大到左右留空隙；
 * 初始 = 适配档」）后装配初始 `fit` 可 >1，而本仓像素坐标/命中/封箱字节判据全属恒等档；
 * fit 落点本身归 `board-camera.test.ts` 钉。凡测试中途 `goToLevel` / `startSprint` 重入
 * fit 后仍要恒等坐标，再调一次本函数。相机权威存玩法层私有字段（先例 =
 * board-camera.test `dirtyCamera`），照旧读写、不为测试扩公开 API。
 * ⚠ 生产初始视图（放大档）在 harness/真机验证，不在本夹具。
 */
export function pinIdentityCamera(game: BeadsGame): void {
  const cam = (game as unknown as { _board: { camera: { zoom: number; offsetX: number; offsetY: number } } })._board.camera;
  cam.zoom = IDENTITY_CAMERA.zoom;
  cam.offsetX = IDENTITY_CAMERA.offsetX;
  cam.offsetY = IDENTITY_CAMERA.offsetY;
  (game as unknown as { _recomputeLayout(): void })._recomputeLayout();
}

/**
 * Default `swaps` for a test pattern: the first two fillable cells with
 * **different** 底色 (E5 BOOT rule ②). Computed from the *merged* pattern so
 * pattern overrides keep producing a level that passes BOOT; patterns with
 * fewer than two usable cells yield `[]` (the validator then rejects — which is
 * exactly what those "invalid level" cases want).
 */
function defaultSwaps(pattern: readonly string[]): [number, number, number, number][] {
  // 不再造本地解码表（§3.2 v1.55 / 判据 X1）：旧写法 `ch === 'A' ? 10 : 0` 是全仓
  // 第八份字符↔索引映射，且对 `B`…`Z` 直接当「不可填」⇒ 多色测试关会静默给出空 swaps。
  const colorOf = (ch: string): number => {
    const idx = colorIndexOfChar(ch);
    return typeof idx === 'number' ? idx : 0;
  };
  const picked: { r: number; c: number; color: number }[] = [];
  for (let r = 0; r < pattern.length && picked.length < 2; r++) {
    const row = pattern[r]!;
    for (let c = 0; c < row.length && picked.length < 2; c++) {
      const color = colorOf(row[c]!);
      if (color <= 0) continue;
      if (picked.length === 1 && picked[0]!.color === color) continue;
      picked.push({ r, c, color });
    }
  }
  return picked.length === 2 ? [[picked[0]!.r, picked[0]!.c, picked[1]!.r, picked[1]!.c]] : [];
}

/**
 * A minimal valid test level: 6×5, three colours (validator floor), full
 * rectangular pattern so every cell is fillable. `decoy` adds one decoy colour.
 *
 * v2.0 (E5): carries a valid `swaps` pair by default — BOOT now rejects levels
 * without one (levels-spec v1.2 §2.1). Explicit `swaps` overrides win.
 */
export function simpleTestLevel(overrides: Partial<BeadsLevelRaw> = {}): BeadsLevelRaw {
  const merged: BeadsLevelRaw = {
    uid: '',
    id: 90,
    name: '测试关',
    cols: 6,
    rows: 5,
    time: 300,
    swaps: [],
    cycleProfile: 'short',
    decoys: [],
    pattern: ['123123', '123123', '123123', '123123', '123123'],
    ...overrides,
  };
  // **身份 token**（ADR-0034 DEC-1/DEC-2）：生产侧恒由生成器注入，⛔ 玩法/转换层不得手写
  // （`draftToLevel` 就取 `''` = 草案无身份，不入星账）。但**测试夹具代表的是已入关的关**：
  // 若无身份，星星写档时被 `collapseStars` 跳过 ⇒ 「重启后读到历史星」一类用例集体失真
  // （红基线实测：finish-panel / stars-tier / stars-total-hud 共 4 例因此假红）。
  // 故未显式给 `uid` 时，按生成期同形 `L000NN` 从**作者手挑且恒定的 `id`** 派生一枚。
  // ⚠ 与生产侧禁令不冲突：那条禁的是「运行期拿装配下标 / 存档长度反推身份」（§8-22-④），
  //   本处是测试数据的**出生即身份**。显式 `overrides.uid`（含 `''` = 故意无身份）恒胜。
  if (overrides.uid === undefined) {
    (merged as { uid: string }).uid = `L${String(merged.id).padStart(5, '0')}`;
  }
  // BeadsLevelRaw 的 swaps/cycleProfile 为 readonly（levels.ts 校验面）；
  // 字面量本体可变，此处绕过 readonly 仅做默认值填充（测试基建）。
  // WXG-T-139 BOOT 装配接线后：**测试关默认 swaps = []（空盘）** —— 既有 284 例
  // 的「空盘」假设靠它保住；需要错位局面的测试显式传 swaps 或用 grid.setBead。
  const mutable = merged as { swaps: unknown; cycleProfile: unknown };
  if (overrides.swaps === undefined) mutable.swaps = defaultSwaps(merged.pattern);
  if (overrides.cycleProfile === undefined) mutable.cycleProfile = 'short';
  return merged;
}

/**
 * 位置型星值数组 → **v5 身份账**（ADR-0034 **DEC-1** 形态；夹具换形专用）。
 *
 * 轴一律从**关卡表**派生（`levelIdentityKeys`），⛔ 在夹具里硬写 `L00001` 这类本版快照
 * 字面量（K-152：关表一加关，旧快照就地过期）。产出为**稠密**终态（缺位补 0），
 * 与 `normalizeBeadsSave` 写回的形状一致 ⇒ 完好档夹具能做到 `changed = false`（幂等臂有牙）。
 * 无身份槽（`''`）跳过不入账，与运行期 `collapseStars` 同口径。
 */
export function starsLedger(
  values: readonly number[],
  levels: readonly BeadsLevelRaw[] = LEVELS,
): Record<string, number> {
  const keys = levelIdentityKeys(levels);
  const out: Record<string, number> = {};
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i]!;
    if (key === '') continue;
    out[key] = i < values.length ? values[i]! : 0;
  }
  return out;
}

/**
 * Convenience: give a specific colour into the tray, select it, and place it
 * at (row, col). Returns true when the placement was accepted.
 */
export function placeColor(
  game: BeadsGame,
  colorIdx: number,
  row: number,
  col: number,
): boolean {
  const slot = game.giveTrayBead(colorIdx);
  if (slot < 0) return false;
  if (!game.selectTraySlot(slot)) return false;
  return game.tapGridCell(row, col);
}

/**
 * Deliver a pointer sample **inside a frame** — `beginFrame()` clears the
 * one-shot flags, so pushing before `advance()` would lose the tap.
 *
 * This is the only way to build a true "same frame" case: the tap must be
 * visible to the `_readInput()` call that runs at the head of `update()` — the
 * phase-independent input segment (see `core-loop §2.2.2` 帧内序; moved out of
 * `_stepPlaying` by WXG-T-100/BD-34). Used by `frame-order.test.ts` and
 * `phase-input-realchain.test.ts`.
 * (`pause-settings.test.ts` carries a legacy file-local copy of this helper.)
 */
export function tapInFrame(harness: Harness, designX: number, designY: number): void {
  const screen = { x: 0, y: 0 };
  harness.services.viewport.designToScreen(screen, designX, designY);
  const step = 1 / 60;
  harness.input.beginFrame();
  harness.input.push({ id: 1, x: screen.x, y: screen.y, phase: 'down', time: 0 });
  harness.game.update(step);
  harness.input.endFrame(step);
  // Release immediately so no later frame sees a held pointer.
  // WXG-T-169 / C-3(a)：一次真 tap 跨 down / up 两帧，两帧各跑一次 update（棋盘区
  // 抬起才提交需要 up 帧被处理；区外在 down 帧已提交，up 帧为空调度）。
  harness.input.beginFrame();
  harness.input.push({ id: 1, x: screen.x, y: screen.y, phase: 'up', time: 0 });
  harness.game.update(step);
  harness.input.endFrame(step);
}

/**
 * First fillable-and-empty cell (row-major scan), or null. v2.0 供料关停后，
 * 需要托盘珠的测试夹具一律走 `giveTrayBead`（死路径）+ `placeColor` 直接投放，
 * 本 helper 用于定位目标格。
 */
export function firstEmptyCell(game: BeadsGame): { row: number; col: number } | null {
  for (let row = 0; row < game.grid.rows; row++) {
    for (let col = 0; col < game.grid.cols; col++) {
      if (game.grid.isFillable(row, col)) return { row, col };
    }
  }
  return null;
}

/**
 * Place one tray bead that matches any still-empty cell, if the tray holds
 * one. Returns true when a placement landed.
 */
export function placeAnyMatching(game: BeadsGame): boolean {
  const tray = game.tray;
  for (let slot = 0; slot < tray.capacity; slot++) {
    const s = tray.slot(slot)!;
    if (s.state === 'free') continue;
    for (let row = 0; row < game.grid.rows; row++) {
      for (let col = 0; col < game.grid.cols; col++) {
        if (!game.grid.isFillable(row, col)) continue;
        if (game.grid.requiredColor(row, col) !== s.colorIdx) continue;
        if (!game.selectTraySlot(slot)) continue;
        return game.tapGridCell(row, col);
      }
    }
  }
  return false;
}

/**
 * Advance the game one 1/60 step at a time until `remaining <= target`.
 * With `placeWhileBurning` the loop also plays matching beads each step
 * (keeps the tray breathing like a real player) — off by default so callers
 * can control exactly which placement completes the board.
 */
export function burnToRemaining(
  harness: ReturnType<typeof createBeadsHarness>,
  targetRemaining: number,
  placeWhileBurning = false,
): void {
  let guard = 0;
  while (harness.game.remaining > targetRemaining && harness.game.phase === 'playing') {
    harness.advance(1 / 60);
    if (placeWhileBurning) placeAnyMatching(harness.game);
    if (++guard > 60 * 600) throw new Error('burnToRemaining: ran away');
  }
}

/**
 * 推进过 G4 过关波浪的门（WXG-T-146 / T-128 裁定 1，ux-spec §5「过关庆祝」行）。
 *
 * 裁定 1 的真实语义变更：结算面板**不再与 `LEVEL_CLEAR` 同帧开**——波浪（`WAVE_MS`）
 * 演完才 `open()`，因为 `drawClearPanel` 首行是全屏遮罩（α0.5）且画在 `drawGrid` 之后，
 * 同帧开会把庆祝压死。连带后效（本 helper 存在的理由）：波浪期内
 * `clearPanel.visible === false`、按钮**不可命中**、`sfx_panel_in` 延后、面板绘制命令缺席。
 * 判据迁移一律走这里 + 余量，**不要**在测试里写字面秒数（真源 = `tuning.ts`）。
 */
export function advancePastClearWave(harness: Harness): void {
  // C2：末珠飞行每帧只推进一次，波浪门从真实触底帧起算 ⇒ 必须额外等最长单珠飞行。
  harness.advance((CLEAR_PANEL_DELAY_MS + FLIGHT_TRAY_TO_BOARD_MS) / 1000 + 0.1);
}

/**
 * 推进过 G2′ 解环器归位序列的门（WXG-T-150 / `assets-spec §1.6.2a`）。
 *
 * 裁定「甲」（用户 2026-09-17）的真实语义变更：`usePowerup('solver*')` 成功后**棋盘不变**——
 * 相 A 200ms 只闪环点名，相 B 才逐颗（80ms 错开）真正归位，因此
 * `bead:placed` / `powerup:used.affectedCells`（= 点名格）/ 过关判定全部延后。
 * S6 玩法断言（格子是否归位、错位计数）一律先走本 helper + 余量，
 * **不要**在测试里写字面秒数（真源 = `tuning.solverSequenceMs`）。
 *
 * @param cells 本关点名颗数（solver = 1、solverPlus ≤ `SOLVER_PLUS_COUNT`）。
 */
export function advancePastSolver(harness: Harness, cells = 1): void {
  harness.advance(solverSequenceMs(cells) / 1000 + 0.1);
}
