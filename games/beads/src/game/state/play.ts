/**
 * 快照分片 · 片一 · 对局（HUD / 棋盘 / 托盘 / 选择 / 相机 / 道具体 / 首屏引导）。
 *
 * WXG-T-1375：由 `game/state.ts` 按 `snapshot-shards.ts::PLAY_SHARD_FIELDS` 拆出。
 * 本片自持字段声明与初值工厂；⛔ 互引其他分片；引 `state.ts` 类型一律 `import type`。
 */

import { DEFAULT_POWERUP_LOADOUT, POWERUP_FREE_USES, type AllPowerupType, type PowerupLevel, type PowerupType } from '../../config/tuning/gameplay-powerups.js';
import type { BeadsTuning } from '../../config/tuning/gameplay-scoring.js';
import type { HintStyleTier } from '../../config/tuning/motion-hint.js';

import type { OnboardingStep } from '../../systems/onboarding.js';
import type { TutorialSceneId } from '../../systems/tutorial-director.js';
import type { BeadsPhase, GameMode, SnapshotCell, SnapshotSlot } from '../state.js';

export interface PlaySnapshotFields {
  phase: BeadsPhase;
  phaseElapsed: number;
  mode: GameMode;

  /**
   * EP15-S2：托管标记（`PLAYING` 内的 `assist='bot'`；非状态机相位）。
   * HUD 只读徽标；暂停面板开关与玩家接管同写此字段。
   */
  assist: 'off' | 'bot';

  /**
   * §3.5/§3.7 v2.23（从容一局，WXG-T-1270）：本局是否从容一局（`retryLevel(true)` 达
   * 连败阈值开启；换关 / 普通重开一律 `false`，真源 = `BeadsGame._calmMode`）。
   * 视图据此给关标追加「从容一局」后缀、结算页切封顶提示行；`false` 时视图逐字节零变化。
   */
  calmMode: boolean;

  /** EP15-S4：真有可播「上一局」录像（结算面板回放钮的显隐）。 */
  clearReplayAvailable: boolean;
  levelIndex: number;
  levelId: string;
  levelName: string;
  levelCount: number;
  /** `[WXG-T-1254]` 大关序号（1-based，`ARCS` 下标 + 1；无归属的 dev/测试关 = 0）。 */
  arcSeq: number;
  /** `[WXG-T-1254]` 大关名（`ARCS[arc].title` 引用；无归属 = ''）。投影层算好 ⇒ 视图 ⛔ 查表。 */
  arcTitle: string;
  /** `[WXG-T-1254]` 大关内小关序号（1-based = 全局关号 − 本大关首关号 + 1；无归属 = 0）。 */
  levelInArc: number;

  /** Countdown, display seconds (ceiled). */
  remaining: number;
  timeTotal: number;
  urgent: boolean;

  /**
   * `[WXG-T-1349 · spec §3.4]` 告急视觉段（带 `+2s` 迟滞防抖：进入 `remaining <= T_vis`、
   * 退出 `remaining > T_vis + 2`；真源 = `BeadsGame` ⇒ play 片，视图只读归 Wave 1-B）。
   */
  urgentVisual: boolean;
  /** 告急冲刺段（`urgentVisual && remaining <= URGENT_SPRINT_S`）。 */
  urgentSprint: boolean;
  /** 剩余未归位颗数（`grid.misplacedCount + tray.holdingCount`；残局统一口径）。 */
  remainingUnplaced: number;
  /** 盘面非 `void` 总格数（供 3px 进度条分母；投影侧算好，视图 ⛔ 查表）。 */
  fillableTotal: number;
  /** 提示强度档（基线来自 `RunFlowModifiers`，残局/濒满槽可动态升 `'B'`）。 */
  hintStyleTier: HintStyleTier;
  /** `[WXG-T-1351]` 学徒阶位（`0..4`；真源 = `BeadsGame._apprenticeRank` ⇒ play 片）。 */
  apprenticeRank: number;
  /** `[WXG-T-1351]` 当前同屏局内引导位索引（`-1` = 无；真源 = `InRunGuideGate` ⇒ play 片）。 */
  activeInRunGuideId: number;
  /** `[WXG-T-1351]` 道具栏可见门（默认 `true`；真源 = `BeadsGame._powerupBarVisible` ⇒ play 片）。 */
  powerupBarVisible: boolean;
  /**
   * `[WXG-T-1356 · spec §2.4-6]` 定格沙漏 / 演出短冻结 5 字段只读投影（真源 =
   * `BeadsGame` / `PowerupSystem` ⇒ play 片）；中性默认保 3 槽金样零漂移，
   * 视图消费归 Wave 3-B。
   */
  hourglassFreezeRemainingSec: number;
  hourglassFreezeTotalSec: number;
  hourglassUsedThisLevel: number;
  hourglassSlotEnabled: boolean;
  castFreezeActive: boolean;
  /** `[2026-12-30 用户拍板 A]` 局内 4 选 3 携带槽位（下标 = 底栏左→右 0..2；热路径原地覆写）。 */
  activePowerupSlots: [AllPowerupType, AllPowerupType, AllPowerupType];
  /**
   * `[WXG-T-1358 · spec §2.4]` 轨道二【灵光心流 A′】只读投影（真源 = `BeadsGame` ⇒ play 片；
   * 默认 `false` 保金样零漂移；视图消费归 Wave 5-B `WXG-T-1362`）。
   */
  flowAuraActive: boolean;
  flowAuraGraduated: boolean;

  /** Grid dimensions; `cells` is a flat row-major array (row 0 = top row). */
  gridCols: number;
  gridRows: number;
  cells: SnapshotCell[];

  /** Tray slots (flat; capacity ∈ `TRAY_TIER_SLOTS` = 12 / 24 / 48). */
  traySlots: SnapshotSlot[];
  trayExpanded: boolean;
  /**
   * 还能再开一次扩容广告（§3.4 v1.83 三档：12 → 24 → 48，顶档为假）。
   * 视图据此决定 `btn_expand` 是否绘制、以及虚线预览行是否留位。
   */
  trayCanExpand: boolean;
  /**
   * 扩槽钮处于限免直开态（无广告位且仍在首档 12 → 24）：视图据此换「限免」文案与 ▶ 图标，
   * 点击不拉广告、直接扩容，计时不动。
   */
  trayExpandFree: boolean;
  traySelected: number;
  /**
   * v2.0 统一选择锚 · board 侧（Epic T-133 E2）：选中的错位珠格坐标，E6 据此
   * 画高亮；`-1` = 无 board 锚。与 `traySelected`（tray 锚）**三值互斥**
   * （input-control §2.1：`selection ∈ {tray, board, none}`）——至多一侧 ≥ 0。
   */
  boardSelectedRow: number;
  boardSelectedCol: number;
  /**
   * [WXG-T-1146 TODO-FLOW-01 · 计划 §3.3] 当前选中锚的主角色（`colorIdx`，无锚 = -1）：
   * tray 锚 = 选中组珠色，board 锚 = 锚珠 `beadColorIdx`。投影侧算好入快照 ⇒ view 只读（L5）。
   */
  activeColorIdx: number;
  /**
   * [WXG-T-1146] **盘面存在 ≥1 个同色 `empty` 格**的颜色位图（bit = `colorIdx`，`colorIdx ≤ 16`，
   * 口径同 `colorLockedMask` 先例）；game 侧置位、view 查位 ⇒ 合 L5，逐帧整数位或零分配。
   */
  emptyColorMask: number;
  /**
   * [WXG-T-1146] 托盘中「此刻点击即可直接落位清槽」的颜色位图
   * = `trayColorMask & emptyColorMask`（托盘可直清微光点的判据）。
   */
  trayActionableMask: number;
  /**
   * board 锚的**连通错位珠组**（WXG-T-148 ③，预分配 64 容量写值不新建）。
   * `boardGroupCount = 0` 表示无锚；组内格渲染层画统一抬起效果。
   */
  boardGroupRows: number[];
  boardGroupCols: number[];
  boardGroupCount: number;
  /**
   * `[WXG-T-1173]` 闲置选珠提示（静止蓝环）：锁存组逐帧按当前镜头判「在带」后
   * 抄进本片（预分配长度 3，逐帧只写值）。`slot ≥ 0` = 托盘代表槽（row/col = -1），
   * `slot = -1` = 盘面代表珠格。无提示 ⇒ `idleHintCount = 0`（静态默认帧零图元）。
   */
  idleHintCount: number;
  idleHintRows: number[];
  idleHintCols: number[];
  idleHintSlots: number[];
  /** `[2026-12-26]` 选中态停顿延时已触发（`#11` 可落空洞光环门控，超时后点亮全部可落空洞）。 */
  selectedIdleFired: boolean;

  /** Stage geometry for hit-testing-agnostic rendering (§3.3 derivation). */
  gridLeft: number;
  gridTop: number;
  /** Camera-scaled grid pitch / cell edge (WXG-T-169 丁-3; = BEAD_PITCH/BEAD_CELL at identity). */
  gridPitch: number;
  gridCell: number;
  /**
   * ADR-0017 zoom 自适应 LOD：0 = 满层，>0 = 降层集层数（现 = `ZOOM_LOD_LAYERS`，C7 拆名后不再复用波浪常量）。
   * 阈值与滞回均在 game 侧算完才入快照 ⇒ 视图只读（L5）。
   */
  beadLodLayers: number;

  /**
   * `[WXG-T-280]` **HUD 顶带逐机平移量**（设计 px）= 实际设计高 − 1334 基准。
   * 宽恒定版式下高屏多出量全落在顶部净空 ⇒ HUD 带（`HUD_BAND` 为 1334 档真源）
   * 随屏顶整体上移；`[WXG-T-295 续]` 再减去胶囊底缘深度（小游戏宿主），把 HUD 带压到
   * 安全区内。静态档（SE / 单测 / 非小游戏）无胶囊 ⇒ 该减数为 0，旧行为逐字节不变。
   */
  hudDy: number;

  /**
   * 棋盘缩放控件（盘面下方净空带）：slider 归一位 `0..1` 与当前倍率。
   * 均**由相机派生**（game 侧算完才入快照）⇒ 视图只读（L5）。
   */
  zoomSliderT: number;
  camZoom: number;
  /** Whether the play-page zoom control strip should be drawn (game-side projection, L5/§20-3). */
  showZoomControl: boolean;
  /** `[WXG-T-1148 S3]` 全景导航胶囊：0=隐藏，1=全景，2=返回记忆。 */
  panoramaMode: number;
  /** `[WXG-T-1148 S3]` 屏外方向箭头（目标扫描与几何均由相机控制器只读投影）。 */
  offscreenArrowVisible: boolean;
  offscreenArrowX: number;
  offscreenArrowY: number;
  offscreenArrowAngle: number;
  offscreenArrowColorIdx: number;

  /** Sprint HUD — normal mode leaves these at zero and the view hides them. */
  score: number;
  multiplier: number;
  streak: number;
  stageIndex: number;
  sprintBestScore: number;
  isNewBest: boolean;
  /**
   * `[WXG-T-1291 · v2.27 · spec §3.4]` 普通关心流四阶连击只读投影（真源 = `BeadsGame`
   * 归位连击字段 ⇒ play 片，由 `projectPlayShard` 写出）。非 normal 模式恒 `0 / 0 / 1 / 0`。
   * - `flowComboStreak`：当前活跃连击拍；`flowComboTier`：`0..4`；
   * - `flowComboMultiplier`：`1..5`；`flowComboWindowRatio`：剩余窗 / 当前档满窗（`0..1`）。
   */
  flowComboStreak: number;
  flowComboTier: number;
  flowComboMultiplier: number;
  flowComboWindowRatio: number;

  /**
   * S6 **剩余免费次数**，每道具一项（`0..POWERUP_FREE_USES`）。视图把 `0` 的卡
   * 变灰，超限入口靠常驻 `ad_badge`（powerups §2.6 布局 A —— 仅角标，零 wx API）。
   *
   * 注意与崩溃快照的 `powerupUses`（语义 = **已用次数**）区分：这里给视图，
   * 那里给恢复档，两者互为 `POWERUP_FREE_USES − x`。
   */
  powerupFreeUses: Record<PowerupType, number>;
  /** `[WXG-T-1361]` 四型道具库存只读投影（预分配对象原地覆写，热路径零分配）。 */
  powerupInventory: Record<AllPowerupType, number>;
  /** `[WXG-T-1361]` 是否已启用库存读数模式（注入 `getPowerupInventory` 时为 `true`）。 */
  powerupInventoryMode: boolean;
  /** `[WXG-T-1362]` 四型道具 Lv1–Lv3 等级只读投影（预分配对象原地覆写，默认全 1）。 */
  powerupLevels: Record<AllPowerupType, PowerupLevel>;
  /** 道具广告位是否可用（未配位 / 无激励 API ⇒ false ⇒ 隐藏道具视频角标）。 */
  powerupAdUsable: boolean;
  /** One-shot light hint under the powerup band (over-limit tap only, §2.6). */
  powerupHint: string;

  /** GAP-03 首屏引导是否激活（runs==0 且本会话未落过子）。 */
  onboarding: boolean;
  /**
   * `[WXG-T-1153 · TODO-FLOW-06]` 3 步软引导步号（`-1` = 无引导；`0` 建洞 / `1` 取回露洞 /
   * `2` 盘内直填）。真源 = `systems/onboarding.ts::resolveOnboardingGuide`，视图只读（L5）。
   */
  onboardingStep: OnboardingStep;
  /** GAP-03/04 单一 `hint` 目标格（行主序首个匹配首珠色的空槽；无 = -1）。 */
  hintRow: number;
  hintCol: number;
  /** GAP-03 首珠脉冲所在托盘槽（无 = -1）。 */
  guideSlot: number;
  /** `[WXG-T-1428 · spec §3.1]` Layer A 强引导：活跃场景（`''` = 无；视图只读）。 */
  tutorialScene: TutorialSceneId | '';
  /** Layer A 当前步（场景 1 为 `1..7`，其余场景恒 `1`；`0` = 无）。 */
  tutorialStep: number;
  /** Layer A 挖洞框（设计 px；`w <= 0` = 无洞）。 */
  tutorialHoleX: number;
  tutorialHoleY: number;
  tutorialHoleW: number;
  tutorialHoleH: number;
  /** Layer A 暗区连点脉冲进度（0..1；非脉冲期恒 0）。 */
  tutorialPulse: number;
  /** `[WXG-T-1434]` Scene 1 步 1 自动推进进度（0..1；非步 1 恒 0）。 */
  tutorialAutoProgress: number;
  /** `[WXG-T-1434]` Scene 1 步 2→3 飞萤过渡已推进毫秒数（0 未激活/清零；`-1` 已过窗）。 */
  tutorialFireflyElapsedMs: number;

  /**
   * `[WXG-T-1206 · beads-flow-hint-ui §3.3]` 免费「寻珠指路」钮冷却进度（0..1 归一，
   * 真源 = `BeadsGame._locateCooldownMs` / `LOCATE_HINT_COOLDOWN_MS` ⇒ play 片）。
   * 非 playing 恒 0；视图只读（L5）。
   */
  locateHintCooldown: number;

  /**
   * `[WXG-T-1206]` 寻珠钮可见门（投影布尔：仅 playing）——相位判断收在投影层，
   * 视图不比较 phase（守则 §20-3，口径同 `showZoomControl`）。视图只读（L5）。
   */
  showLocateHint: boolean;

  tuning: BeadsTuning;
}

/** Build the play shard's initial values (same object shape as the flattened snapshot). */
export function createPlayShard(tuning: BeadsTuning): PlaySnapshotFields {
  return {
    phase: 'boot',
    phaseElapsed: 0,
    mode: 'normal',
    assist: 'off',
    calmMode: false, // [WXG-T-1270] 从容一局初值 false（静态默认帧零图元）。
    clearReplayAvailable: false,
    levelIndex: 0,
    levelId: '',
    levelName: '',
    levelCount: 0,
    arcSeq: 0,
    arcTitle: '',
    levelInArc: 0,
    remaining: 0,
    timeTotal: 0,
    urgent: false,
    // `[WXG-T-1349]` 告急/残局只读投影初值（默认帧零图元；视图消费归 Wave 1-B）。
    urgentVisual: false,
    urgentSprint: false,
    remainingUnplaced: 0,
    fillableTotal: 0,
    hintStyleTier: 'A',
    // `[WXG-T-1351]` 学徒阶 / 局内引导 / 道具栏可见门初值（默认帧零图元；视图消费归 Wave 2-B）。
    apprenticeRank: 0,
    activeInRunGuideId: -1,
    powerupBarVisible: true,
    // `[WXG-T-1356]` 沙漏 5 字段中性初值（全隐/全零 ⇒ 金样零漂移）。
    hourglassFreezeRemainingSec: 0,
    hourglassFreezeTotalSec: 0,
    hourglassUsedThisLevel: 0,
    hourglassSlotEnabled: false,
    castFreezeActive: false,
    activePowerupSlots: [DEFAULT_POWERUP_LOADOUT[0], DEFAULT_POWERUP_LOADOUT[1], DEFAULT_POWERUP_LOADOUT[2]],
    // `[WXG-T-1358]` 轨道二【灵光心流 A′】中性初值（false ⇒ 金样零漂移）。
    flowAuraActive: false,
    flowAuraGraduated: false,
    gridCols: 0,
    gridRows: 0,
    cells: [],
    gridLeft: 0,
    gridTop: 0,
    gridPitch: 0,
    gridCell: 0,
    beadLodLayers: 0,
    zoomSliderT: 0,
    camZoom: 1,
    showZoomControl: false,
    panoramaMode: 0,
    offscreenArrowVisible: false,
    offscreenArrowX: 0,
    offscreenArrowY: 0,
    offscreenArrowAngle: 0,
    offscreenArrowColorIdx: -1,
    hudDy: 0,
    traySlots: [],
    trayExpanded: false,
    trayCanExpand: true,
    trayExpandFree: false,
    traySelected: -1,
    boardSelectedRow: -1,
    boardSelectedCol: -1,
    // [WXG-T-1146] 双向视觉桥三字段：无锚初值（静态默认帧 ⇒ 零图元，封箱红线）。
    activeColorIdx: -1,
    emptyColorMask: 0,
    trayActionableMask: 0,
    // [WXG-T-1206] 寻珠钮冷却进度初值（非冷却期 ⇒ 0）；可见门初值 false（静态默认帧零图元）。
    locateHintCooldown: 0,
    showLocateHint: false,
    boardGroupRows: new Array<number>(64).fill(-1),
    boardGroupCols: new Array<number>(64).fill(-1),
    boardGroupCount: 0,
    // [WXG-T-1173] 闲置提示：无环初值（静态默认帧零图元，封箱红线）。
    idleHintCount: 0,
    idleHintRows: [-1, -1, -1],
    idleHintCols: [-1, -1, -1],
    idleHintSlots: [-1, -1, -1],
    selectedIdleFired: false,
    powerupFreeUses: {
      windowRestore: POWERUP_FREE_USES,
      randomRestore: POWERUP_FREE_USES,
      trayRestore: POWERUP_FREE_USES,
    },
    powerupInventory: {
      windowRestore: 0,
      randomRestore: 0,
      trayRestore: 0,
      hourglass: 0,
    },
    powerupInventoryMode: false,
    // `[WXG-T-1362]` 四型道具等级初值（全 1 ⇒ 金样零漂移）。
    powerupLevels: {
      windowRestore: 1,
      randomRestore: 1,
      trayRestore: 1,
      hourglass: 1,
    },
    powerupAdUsable: true,
    powerupHint: '',
    score: 0,
    multiplier: 1,
    streak: 0,
    stageIndex: 0,
    sprintBestScore: 0,
    isNewBest: false,
    // `[WXG-T-1291]` 心流连击投影初值（非激活 ⇒ 0/0/1/0，静态默认帧零图元）。
    flowComboStreak: 0,
    flowComboTier: 0,
    flowComboMultiplier: 1,
    flowComboWindowRatio: 0,
    onboarding: false,
    onboardingStep: -1,
    hintRow: -1,
    hintCol: -1,
    guideSlot: -1,
    // `[WXG-T-1428 · spec §3.1]` Layer A 强引导初值（无场景 ⇒ 静态默认帧零图元）。
    tutorialScene: '',
    tutorialStep: 0,
    tutorialHoleX: 0,
    tutorialHoleY: 0,
    tutorialHoleW: 0,
    tutorialHoleH: 0,
    tutorialPulse: 0,
    tutorialAutoProgress: 0,
    tutorialFireflyElapsedMs: 0,
    tuning,
  };
}
