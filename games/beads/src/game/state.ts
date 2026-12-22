/**
 * Beads phases, transition table and the render snapshot contract.
 *
 * Six states straight from core-loop §2.1; the sprint mode is a *mode flag on
 * the Game*, so the machine itself has zero sprint branches (score-combo §2.1).
 *
 * The snapshot is the ONLY thing the view layer sees — flat, read-only,
 * rebuilt in place from authoritative state each frame (control-manifest §8).
 *
 * WXG-T-420 T8：字段全集按**归属**登记成五片（对局 / 面板 / 菜单 / 调试 / 特效），
 * 清单与分片类型在 `snapshot-shards.ts`；本文件的 `BeadsSnapshot` 仍是扁平契约（⛔ 不
 * 改运行形状），逐片预分配见 `createSnapshot`，逐片写出见 `beads-game/snapshot-projection.ts`。
 */

import type { SlotState } from '../entities/tray.js';
import type { CellState } from '../entities/grid.js';
import type { ModalPhase } from '@wxgame/framework';
import {
  ASSIST_AD_DAILY_LIMIT,
  BEAD_SIZE_DEFAULT,
  DENIED_MAX_CELLS,
  FACET4_STYLE_ID,
  FLIGHT_POOL_MAX,
  IMPACT_POOL_MAX,
  COMBO_TOAST_POOL_MAX,
  TIME_FLY_POOL_MAX,
  POWERUP_FREE_USES,
  GROUP_LAND_MAX,
  SOLVER_MAX_CELLS,
  VIBRATE_DEFAULT,
  type AllPowerupType,
  type BeadsTuning,
  type BeadSizeKind,
  type HintStyleTier,
  type PowerupLevel,
  type PowerupType,
} from '../config/tuning.js';
import { DEFAULT_SKIN_ID } from '../config/skins/registry.js';
import { DEFAULT_VFX_THEME_ID } from '../config/vfx-themes.js';
import type { BeadsLevelRaw } from '../config/levels-data.js';
import { CLOSED_RANK_VIEW, type RankPanelView } from '../systems/rank-panel.js';
import type { OnboardingStep } from '../systems/onboarding.js';
import type {
  SnapshotDebug,
  SnapshotFx,
  SnapshotMenu,
  SnapshotPanel,
  SnapshotPlay,
} from './snapshot-shards.js';

// #region phase-types-transitions 相位类型与迁移表
export type BeadsPhase = 'boot' | 'playing' | 'paused' | 'level-clear' | 'game-over' | 'finish';
export type GameMode = 'normal' | 'sprint' | 'zen' | 'daily';

/**
 * [T-244 十八批 · 用户裁「几种方案都实现出来对比」] **单色齐备提示**的三种候选表达（同一时机、
 * 同一参与集，只换**渲染通道**）：
 *  · `jump`  该色珠逐列**跳一次**（十七批现状；走 `lift`+`scale` ⇒ 与落位动画同通道，靠让位门避开的）
 *  · `pulse` 该色格**亮一档**（单峰 α：格底罩层 + 锁边环，墨 = 本格目标色 `lit`）⇒ **零位移零缩放**
 *  · `lock`  该色进入**常驻锁定态**（环 α 恒亮到本关结束，无任何往复）
 *  · `off`   全关（对照基准）
 * 默认 `pulse`；dev 侧 `?cue=jump|pulse|lock|off` 可切（`BeadsGame.setColorCueMode`）。
 */
export type ColorCueMode = 'jump' | 'pulse' | 'lock' | 'off';

/**
 * Declared legal edges. Anything not listed is impossible by construction:
 * cleared/failed/pause all leave PLAYING; only PLAYING resumes from PAUSED;
 * retry / revive (game-over) and next-level (level-clear) re-enter PLAYING.
 */
export const PHASE_TRANSITIONS: Readonly<Record<BeadsPhase, readonly BeadsPhase[]>> = {
  boot: ['playing'],
  playing: ['paused', 'level-clear', 'game-over'],
  paused: ['playing'],
  'level-clear': ['playing', 'finish'],
  'game-over': ['playing'],
  finish: ['playing', 'level-clear'],
};
// #endregion

// #region snapshot-structs 快照单元结构
/** Mutable per-cell view struct — reused, never retained (hot-path rule). */
export interface SnapshotCell {
  state: CellState;
  /** 底色 — the colour the pattern requires at this cell (0 locked/void). */
  colorIdx: number;
  /**
   * Colour of the bead occupying the cell (v2.0 错位归位; 0 = empty). Differs
   * from `colorIdx` exactly on misplaced cells — E6 renders the bead from
   * this and the socket from `colorIdx`.
   */
  beadColorIdx: number;
  /** `.` cells: outside the pattern shape — render as background. */
  void: boolean;
}

/** Mutable per-slot view struct — reused, never retained. */
export interface SnapshotSlot {
  state: SlotState;
  colorIdx: number;
}
// #endregion

// #region snapshot-contract 快照契约接口
/** Read-only, per-frame view of the world handed to the renderer. */
export interface BeadsSnapshot {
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

  /** S9 pause panel: visible = anything drawn (incl. the exit fade). */
  panelVisible: boolean;
  /** Panel animation progress, 0→1 entering, 1→0 leaving. */
  panelProgress: number;
  /** True only while the panel accepts taps (not during the exit fade). */
  panelInteractive: boolean;
  /**
   * `[WXG-T-1222]` 包 3：暂停面板开合相位（模版动效单源投影；`ModalPhase` 变量恒名
   * `modalState`，§20-3）。安全默认值 `'closed'` ⇒ 旧单测构造快照零破坏。
   */
  panelModalState: ModalPhase;
  /** S9 audio toggles for immediate visual echo (no restart needed). */
  bgmMuted: boolean;
  sfxMuted: boolean;
  /** WXG-T-088 accessibility toggles (view reads these off the snapshot). */
  reduceMotion: boolean;
  largeText: boolean;
  /** §3.8 震动开关（WXG-T-164；view 经 snapshot 回显面板行开/关）。 */
  vibrate: boolean;
  /**
   * `[WXG-T-434]` E4 幽灵符号开关（`systems-index §3.8` v1.23 转正为设置开关，默认关）。
   * 真源 = 设置档 ⇒ 归 menu 片；对局页读它决定空槽是否叠目标色符号。
   */
  ghostSymbol: boolean;
  /** DEBUG 虚线轮廓开关（`BeadsGame.setDebugOutlines`）；view 只读快照，正常恒 false。 */
  debugOutlines: boolean;
  /** DEBUG 性能覆层开关（`BeadsGame.setDebugInfo`，pause-settings v1.6 §2.2）。 */
  debugInfo: boolean;
  /** 菜单安全区标定线（`BeadsGame.setDebugGuides`）；持久化，玩法快照只回显。 */
  debugGuides: boolean;
  /** 试玩全开开关（全关卡解锁 + 5× 宽时间 + 无限体力 + 扩展底槽直通）。 */
  debugPlaytest: boolean;
  /** DEBUG：帧耗时 EMA（ms），view 派生 fps；开关关闭恒 0（热路径零开销）。 */
  perfFrameMs: number;
  /**
   * `[WXG-T-280]` **HUD 顶带逐机平移量**（设计 px）= 实际设计高 − 1334 基准。
   * 宽恒定版式下高屏多出量全落在顶部净空 ⇒ HUD 带（`HUD_BAND` 为 1334 档真源）
   * 随屏顶整体上移；`[WXG-T-295 续]` 再减去胶囊底缘深度（小游戏宿主），把 HUD 带压到
   * 安全区内。静态档（SE / 单测 / 非小游戏）无胶囊 ⇒ 该减数为 0，旧行为逐字节不变。
   */
  hudDy: number;
  /** `[WXG-T-295 续]` 调试划线用：顶部安全区深度（设计 px，距屏顶）；非小游戏宿主 0。 */
  safeTop: number;
  /** 调试划线用：胶囊底缘深度（设计 px，距屏顶）；非小游戏宿主 0。 */
  capsuleBottom: number;
  /** 调试划线用：底部安全区深度（设计 px，距屏底）；非小游戏宿主 0。 */
  safeBottom: number;
  /**
   * **珠子风格 id**（EP11-S5 / S9 v1.7 §2.2 行4 左格）：view 层据此查 `bead-styles/registry`
   * 取层集渲染（含盘面珠与凹槽、⛔ 不自行推断），并回显钮文案。非法值已在
   * `save-schema::normalizeSettings` 降级为默认档 ⇒ view 可直接消费。
   */
  beadStyle: string;
  /** **豆径档**（EP11-S5 行4 右格）：仅网格珠珠体读取（托盘珠恒满幅，ux §3.3 ④）。 */
  beadSize: BeadSizeKind;
  /**
   * **整套皮肤 id**（EP12-S8）：view 层据此查 `config/skins/registry` 回显钮文案
   * （`skin.label` 单源，⛔ 不写死款数）；渲染侧 tokens 走 game 的 `palette` 实例引用
   * （换肤 = 换引用，view 不感知切换过程）。非法值已在
   * `save-schema::normalizeSettings` 降级为默认肤 ⇒ view 可直接消费。
   */
  skinId: string;
  /** `[WXG-T-1357]` 整套光效主题与托盘皮肤 id（view 查 `config/vfx-themes` 渲染）。 */
  vfxThemeId: string;

  /**
   * 主界面总星数 = **Σ 各关历史最高星**（`star-collect-rule.md` R6/R8，EP14-S2）。
   * 数值在 `_syncSnapshot()` 里用局部累加算出（热路径零分配）⇒ 视图 ⛔ 不自算、不持有。
   */
  starsTotal: number;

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
   * `[WXG-T-1119]` 性能归因开关位掩码（`config/debug-flags.ts`）：视图只按位少画，
   * ⛔ 不参与玩法 / 命中。`debugInfo` 关时恒 0（由 `BeadsGame` 的快照源门住）。
   */
  debugFlags: number;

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

  /** Banner text for the current phase ('' when none). */
  banner: string;
  subBanner: string;

  /** BOOT validation failure — the game refuses to enter PLAYING (core-loop §2.1). */
  bootError: string;

  /** Ordinary GAME_OVER: the fail overlay may still offer a revive. */
  reviveAvailable: boolean;
  /**
   * §3.5 v2.23（从容一局，WXG-T-1270）：失败面板「从容一局」可选钮的资格门
   * （同普通关连败 ≥ `CALM_MODE_FAIL_STREAK`；真源 = `BeadsGame.calmOfferAvailable`）。
   * `false` 时失败面板布局与命令流逐字节零变化。
   */
  calmOfferAvailable: boolean;
  /** True after a successful fail-page revive this attempt. */
  revived: boolean;
  /** True while a fail-page ad `show()` is in flight. */
  watchingAd: boolean;
  /**
   * `[WXG-T-1248]` 今日托管激励余量（暂停面板托管钮副文案真源；真源 = `BeadsGame.assistAdsLeft`
   * ← shell 注入的 `MetaState` 日计数。未注入句柄 = `ASSIST_AD_DAILY_LIMIT` 兼容档）。
   */
  assistAdsLeft: number;
  /** 托管广告位是否可用（未配位 / 无激励 API ⇒ false）。 */
  assistAdUsable: boolean;
  /** One-shot copy under the fail panel (e.g. Noop 「即将开放」). */
  failHint: string;
  /** True when the exit confirm dialog is showing (fail dismiss / pause·clear·finish return-to-menu). */
  failConfirming: boolean;
  /** Whether the normal-mode fail overlay is active (game-side projection, L5/§20-3). */
  failOverlayActive: boolean;
  /**
   * `[WXG-T-1222]` 包 3：fail 弹窗（时间到 / 放弃确认共用时钟）开合相位 + 进度
   * （模版动效单源投影）。安全默认值 `'closed'` / `0` ⇒ 旧单测构造快照零破坏。
   */
  failModalState: ModalPhase;
  failProgress: number;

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
  /**
   * 道具购买确认弹窗（`ux-spec §3.7`，§3.6 v1.80 豆子出口）：**>0 = 打开**，值为该型单价
   *（150/80/60 梯度查表，视图直接印在价格行）；`0` = 关闭。**只读**：开关一律由 game 侧写。
   */
  buyConfirmPrice: number;
  /**
   * `[WXG-T-1262]` 购买确认弹窗**余额读数**（`powerups-v2 §2.6`「面板须显示单价与余额」）：
   * 弹窗打开时为 `MetaState.coins` 投影，关闭 = 0。**只读**（L5：余额住在 shell 侧）。
   */
  buyConfirmBalance: number;
  /** 购买确认弹窗「看视频」入口是否可用（未配位 / 无激励 API ⇒ false ⇒ 仅保留豆子购买钮）。 */
  buyConfirmAdUsable: boolean;
  /**
   * `[WXG-T-1222]` 包 3：购买确认弹窗开合相位 + 进度（模版动效单源投影）。
   * 安全默认值 `'closed'` / `0` ⇒ 旧单测构造快照零破坏。
   */
  buyConfirmModalState: ModalPhase;
  buyConfirmProgress: number;

  /**
   * S7 结算·过关面板（`ux-spec §3.4` v1.41）：可见性（面板为**静态卡**，无入/出进度补间；
   * `[WXG-T-947]` 进度 / 可点两字段已随无消费者退场）。
   */
  clearPanelVisible: boolean;
  /**
   * `[WXG-T-1222]` 包 3：过关面板开合相位 + 进度（模版动效单源投影；静态卡仍由
   * `ResultPanelClock` 给出可见/可点门相位）。安全默认值 `'closed'` / `0`。
   */
  clearPanelModalState: ModalPhase;
  clearPanelProgress: number;
  /** 本关星级 1..3。 */
  clearStars: number;
  /** 已入场的星数（`0..clearStars`）—— 视图据此逐颗显示（ux-spec §5，逐颗 150ms）。 */
  clearStarsShown: number;
  /** 最新入场那颗星的弹跳缩放（0→1.2→1；已稳定 = 1）。 */
  clearStarPopScale: number;
  /**
   * `[WXG-T-945]` 本局**实际已用秒数**（= 本局时钟 + 续时加时 − 剩余，`level-clear` 当刻冻结）。
   * 结算面板的「用时 / 再快N秒」只读它 —— ⛔ 不用 `level.time − 剩余`：
   * 2★/3★ 档的本局时钟是 `level.time × 0.85 / 0.70`，旧式会把用时与差距一起算大；
   * 续时局还会漏掉加时。
   */
  clearElapsed: number;
  /**
   * `[WXG-T-1291 · v2.27 · spec §3.4]` 结算面板新版关卡工件分投影（面板片）：
   * `clearScore` = 本局关卡总分（普通/每日结算投影）；`clearIsNewBest` = 是否刷新本关纪录
   * （仅 normal）；`clearDifficultyMul` = 难度 × 选档综合倍率（仅 normal，其余 1）；
   * `clearPanelAgeMs` = 结算面板打开后经过 ms（驱动 360ms 数字滚动与星屑，静态默认帧 0）。
   */
  clearScore: number;
  clearIsNewBest: boolean;
  clearDifficultyMul: number;
  clearPanelAgeMs: number;
  /**
   * `[WXG-T-1230]` 结算木牌第 4 行连击小字的数据源：本局（普通关）最高归位连击峰值。
   * 仅登记于 `PANEL_SHARD_FIELDS`（⛔ 不进 play 片）⇒ 局内 HUD 结构性拿不到（守 D6）；
   * 非 normal 模式投影恒 0。
   */
  clearMaxCombo: number;
  /**
   * `[WXG-T-1315]` 结算木牌连击奖励总加时数据源：本局实际到账的连击加时秒数（D-4 同源）。
   * 仅登记于 `PANEL_SHARD_FIELDS`（⛔ 不进 play 片 ⇒ 局内 HUD 结构性拿不到）；非 normal 恒 0。
   */
  clearComboBonusSec: number;
  /**
   * `[WXG-T-1231]` 结算木牌第 4 行匠人订单行的数据源：本局达成订单的标题（`''` = 未达成）。
   * 仅登记于 `PANEL_SHARD_FIELDS`（⛔ 不进 play 片）⇒ 局内 HUD 结构性拿不到（守 D6）；
   * 非 normal 模式投影恒 `''`。
   */
  clearArtisanOrderTitle: string;
  /** `[WXG-T-1231]` 本局匠人订单是否**首次**落账（`true` ⇒ 印「匠人订单达成」，复达印「匠人徽记」）。 */
  clearArtisanOrderFirst: boolean;
  /** 结算发豆（§3.14 v1.81）：本次到手豆数 / 是否被日上限降档（原因句已随 T-509 精简退场）。 */
  clearCoins: number;
  clearCoinsCapped: boolean;
  /** `[WXG-T-1191]` 结算 2× 领豆钮可点态（单源派生见 spec §3.3.1；false ⇒ 不画不可点）。 */
  clearDoubleAvailable: boolean;
  /** `[WXG-T-1191]` 本局结算是否已翻倍（翻倍后钮隐藏、`clearCoins` 已含额外腿）。 */
  clearDoubled: boolean;
  /** 末关 ⇒ 主钮文案「查看结果」（点后进 FINISH）。 */
  clearLastLevel: boolean;
  /** `[WXG-T-1360]` 结算学徒晋升 / 毕业 / 新章文案行（`''` = 不画；仅 progressive 开启时壳层写入）。 */
  clearApprenticeUnlockLine: string;
  /** `[WXG-T-1360]` 结算下关预告文案行（`''` = 不画；L01–L08 才可能非空）。 */
  clearNextTeaserLine: string;
  /** `[WXG-T-1360]` 结算「去装扮」快捷钮显隐。 */
  clearSkinsShortcutVisible: boolean;
  /** `[WXG-T-1360]` 结算「寄明信片」分享钮显隐。 */
  clearPostcardShareVisible: boolean;

  /** S7 通关画面（FINISH，`ux-spec §3.6`）：可见性 + 入/出进度 + 是否接受点击。 */
  finishPanelVisible: boolean;
  finishPanelProgress: number;
  finishPanelInteractive: boolean;
  /** `[WXG-T-1222]` 包 3：通关画面开合相位（模版动效单源投影；默认 `'closed'`）。 */
  finishPanelModalState: ModalPhase;
  /**
   * 每关**历史最好**星级（长度 = 关卡数，`0` = 未通关）—— 通关画面的「星级总览」。
   * 取值口径 = 每关 max；**权威在存档**（S8 §2.2 `stars`，WXG-T-071 起跨重启保持）。
   */
  finishStars: number[];
  /**
   * `[WXG-T-1320]` 每关**历史最好得分**（与 `finishStars` 同序同长；`0` = 无记录）——
   * 通关画面总览行得分列。真源 = 存档 `settleBestByUid`（经 `settleBestForLevel` 投影，
   * ⛔ 零存档变更）。
   */
  finishScores: number[];
  /** 已入场的总览**关数**（`0..finishStars.length`，逐关 150ms）。 */
  finishRowsShown: number;
  /** `[WXG-T-923]` 总览首行关号（1-based）：章末 = 本章首关；全部通关 = 1。 */
  finishFirstLevel: number;
  /** `[WXG-T-923]` 本次 FINISH 是否 = 全部开放内容通关（标题「全部通关 / 本章通关」分档）。 */
  finishAllClear: boolean;
  /** `[WXG-T-1321]` 下一章门票是否已开（真源 = `canAdvanceAcrossArc` 同一闸门）⇒ FINISH 主钮「进入下一章」/「去选关」分流。 */
  finishNextArcOpen: boolean;
  /** 最新入场那一行的弹跳缩放（0→1.2→1；稳定 = 1）。 */
  finishRowPopScale: number;
  /**
   * S7 作品陈列条的关卡本体（与 `finishStars` 同序同长；**只读引用**，game 侧关表）。
   * 视图据 `finishStars[i] > 0` 画珠拼缩略、否则虚线空槽（EP12-S7，screens.md S5）。
   */
  finishLevels: readonly BeadsLevelRaw[];
  /**
   * **按下态**（EP12-S4 续办）：手指按住处的当前相位面板钮 id（无 ⇒ `null`）。
   * 视图按 screens.md 控件矩阵「按下」列换面 + 下沉 2px（`reduceMotion` ⇒ 只换面不位移）。
   */
  pressedButton: string | null;

  /** S7 冲刺结算面板（`ux-spec §3.5` 左列，GAME_OVER · 冲刺态）：可见性 + 入/出进度。 */
  sprintSettleVisible: boolean;
  sprintSettleProgress: number;
  sprintSettleInteractive: boolean;
  /** `[WXG-T-1222]` 包 3：冲刺结算面板开合相位（模版动效单源投影；默认 `'closed'`）。 */
  sprintSettleModalState: ModalPhase;
  /**
   * 本局**最远梯位**（0-based；面板显示 `+1`）与**最高连击**（`ux-spec §3.5` 第 2/3 行）。
   * 与 `sprintBestScore`（**历史最佳**，跨局）区分：这两个是**本局**的。
   */
  sprintRunBestStage: number;
  sprintRunBestStreak: number;

  /**
   * S7 连击特效（`score-combo §2.5`）：当前档位的**形态**与播放进度；`''` = 无特效。
   * ⚠️ Lv2（`pseudoShake`）的「整屏 scale」需要**全局变换通道**，当前渲染管线没有 ⇒
   * 该档只把值算对（见 `view/combo-vfx.ts` 的平台缺口说明），视图不为它假造替代画面。
   */
  comboVfxKind: '' | 'particles' | 'pseudoShake' | 'burst';
  comboVfxProgress: number;
  /** 特效锚点：Lv1 粒子的落子格心（无特效 = -1）。 */
  comboVfxRow: number;
  comboVfxCol: number;

  /**
   * GAP-04/03/10 反馈态相位（WXG-T-087）。均为**单调表现时钟**驱动，
   * 与面板/连击特效同判例 —— PAUSED 冻结玩法不冻结表现。毫秒真源 ux-spec §5。
   */
  /** 单调表现时钟（ms）：循环脉冲（告急 α、hint 呼吸、满槽）的相位基准。 */
  pulseClock: number;
  /** GAP-04 `wrong` 态：被拒格心（无动画 = -1）与播放进度 0..1。 */
  wrongRow: number;
  wrongCol: number;
  wrongProgress: number;
  /**
   * G1 `vfx_fill_pop` 落座回弹（WXG-T-128 / `assets-spec §1.6.1`）：刚填入的**网格**格
   * 与播放进度 0..1（无动画 = -1 / 0）。与 `wrong*` 同构 = **单调标量**，包络曲线由
   * view 侧纯函数推导（L5：渲染不持有游戏状态）；`reduceMotion` 的退化也在 view 侧。
   */
  placeRow: number;
  placeCol: number;
  placeProgress: number;
  /**
   * §5 选中抬起斜坡的**进格量**（0→1，未缓动）。快照只报事实，
   * ease-out 曲线与 D1（`reduceMotion` ⇒ 直接归 1）由 view 侧施。
   * 板锚组与托盘 `selected` 共用本值（同一时钟，避免错拍）。
   */
  liftProgress: number;
  /**
   * [WXG-T-1146 TODO-FLOW-01] Focus Dim 非目标格暖化退让的**进格量**（0→1，未缓动，
   * `FOCUS_DIM_MS` 斜坡）：与抬起斜坡同触发点（`resetLift`，新锚建起）⇒ DEC-2 软切换齐步。
   * 混色比例与 D1 退化由 view 侧施（L5）。
   */
  focusDimProgress: number;
  /**
   * G2′ `vfx_solver_restore` 解环器归位（WXG-T-150 / `assets-spec §1.6.2a`）：
   * 整条序列（相 A 预警 + 相 B 逐颗落座）的单调进度，`0` = 不播放。
   * 绝对毫秒 = `solverProgress × solverSequenceMs(solverCellCount)`（单一真源在 `tuning`，
   * game 定窗 / view 还原同用一式）。
   */
  solverProgress: number;
  /**
   * 相 A 点名格（= S6 `powerup:used.affectedCells`，行主序、≤ `SOLVER_MAX_CELLS`）。
   * 这些格在预警窗口内**仍是错位珠**（用户裁定「甲」：动手延后到相 A 之后）。
   */
  solverCellRows: number[];
  solverCellCols: number[];
  solverCellCount: number;
  /**
   * `[WXG-T-1290 · spec §3.4]` 三道具专属手作演出（包 C）轻量标量（`FeedbackFx` 计时写出 ⇒ 特效片）。
   * `powerupFxKind` = 当前演出道具种（`''` = 无）；`powerupFxProgress` = 0–1 单调进度。
   * `powerupIron*` = 烫熨（windowRestore）压框窗口锚（行/列起点 + 行列数，`-1/0` = 无锚）；
   * `powerupBrush*` = 扫豆刷（trayRestore）托盘起槽 → 盘面终点格（`-1` = 无）；
   * `solverPowerupKind` = 解环器点名道具种（`'' | 'windowRestore' | 'randomRestore'`，供筛豆微晃）。
   */
  powerupFxKind: '' | PowerupType;
  powerupFxProgress: number;
  powerupIronRow: number;
  powerupIronCol: number;
  powerupIronRows: number;
  powerupIronCols: number;
  powerupBrushFromSlot: number;
  powerupBrushToRow: number;
  powerupBrushToCol: number;
  solverPowerupKind: '' | 'windowRestore' | 'randomRestore';
  /**
   * 相 B 落座格（= 归位后**收到珠**的格；交换场景一步两格 ⇒ 共享同一 `step`）。
   * 三数组等长、`step` = 该格属于序列里的第几颗（view 侧据此算逐颗 80ms 错开的局部相位）。
   */
  solverLandRows: number[];
  solverLandCols: number[];
  solverLandSteps: number[];
  solverLandCount: number;
  /**
   * **[T-244 · 2026-10-04 用户裁定「组归位逐颗 BFS 错峰出现 + 落下抖动」]** 组批量归位
   * （board 锚直填，T-186）的**纯表现**落座队列：数据**同帧**写盘（T-186 裁定不变），
   * 只有「珠画不画/抖不抖」由本队列驱动。`step` = BFS 序号（0 = 被点格）；
   * `elapsedMs` = 队列单调时钟（view 侧换算每颗局部相位）。
   */
  groupLandRows: number[];
  groupLandCols: number[];
  groupLandSteps: number[];
  groupLandCount: number;
  groupLandElapsedMs: number;
  /** [T-244 九批] 托盘进珠动画：本批进珠的槽位数组（与 trayLandSteps 严格配对）。 */
  trayLandSlots: number[];
  /** 各颗的落珠序号（0 起，非递减 ⟹ 末项即最大）。 */
  trayLandSteps: number[];
  /** 有效颗数。 */
  trayLandCount: number;
  /** 已播毫秒。 */
  trayLandElapsedMs: number;
  /**
   * [WXG-T-1149 · TODO-FLOW-04] 非阻塞飞行池（定长 `FLIGHT_POOL_MAX`）。
   * 数据第 0 帧已提交；本组只描述表现轨迹。`kind` = 1 盘→托 / 2 托→盘 / 3 盘→盘；
   * 盘坐标缺省 -1，`slot` 在盘→托为目标槽、托→盘为来源槽、盘→盘为 -1。
   * `progress` 到达后恒 1；随后 `popProgress` 驱动既有 fillPop，直到整颗槽位回收。
   */
  flightKinds: number[];
  flightFromRows: number[];
  flightFromCols: number[];
  flightToRows: number[];
  flightToCols: number[];
  flightSlots: number[];
  flightColors: number[];
  flightProgress: number[];
  flightPopProgress: number[];
  flightCount: number;
  /**
   * G3 `vfx_powerup_sweep` 道具生效扫光（WXG-T-146 / `assets-spec §1.6.3`）：斜带覆盖整个玩法区
   * ⇒ **无空间坐标**，只需一个单调标量（0 = 不绘制）；几何与缓动全在 view 侧推导。
   */
  sweepProgress: number;
  /**
   * G6 `vfx_confetti` 结算彩带（WXG-T-153 / `assets-spec §1.6.6`）：44 枚全由 idx 派生
   * ⇒ 同 sweep 同构，一个单调标量（0 = 不绘制/未激活）；分布/逐帧几何全在 view 侧纯函数推导（L5）。
   */
  confettiProgress: number;
  /**
   * G4 `vfx_complete_wave` 过关庆祝波浪（WXG-T-146 / `assets-spec §1.6.4`）：
   * 全场逐列弹跳 ⇒ **无逐珠坐标**（列号 = 网格 `j`，窗口时长由 `snap.gridCols` 推导）。
   * 0 = 不播放；1 = 走完。同时 = 结算面板的**延迟门**（裁定 1）。
   * [WXG-T-1164] 过关窗改挂 3 段式烫熨演出：分母 = `IRON_FINALE_MS`（D1 = `IRON_REDUCE_MOTION_MS`），
   * 视图侧由 `scene-vfx::ironFinaleEnvelope` 消费（旧逐列弹跳不再作过关表现）。
   */
  waveProgress: number;
  /**
   * [WXG-T-1164] 烫熨**融合定型**位：段2 扫完（`IRON_STAGE2_END_MS`）或快进命中即置真，
   * 保持到离开 `level-clear`。真 ⇒ 全盘已 `holeless` + 闭缝（`fuseP` 恒 1），
   * 木牌打开后盘面仍按定型态绘制（`waveProgress` 已归零，两者并用作门）。
   */
  ironFused: boolean;
  /**
   * [T-244 十六批] **单色齐备提示**的进度（用户令「某色全部对齐 ⇒ 该色珠子从左到右跳一次」）：
   * 与 `waveProgress` **同一条曲线**（`scene-vfx::waveEnvelope`），只把参与集从「全场」
   * 换成「`colorWaveColorIdx` 这一色的珠」，时长/错峰/跳高走 `COLOR_WAVE_*`（十七批与 G4 分家）。
   * 0 = 不播放；1 = `COLOR_WAVE_MS` 走完。列号仍 = 网格 `j` ⇒ 「从左到右」由 view 侧推导（L5）。
   * ⛔ **让位门**（十八批）：`jump` 档要等落位三通道（`_placeFx`/`_groupLandFx`/`_solverFx`）全空才起播
   *   ⇒ 本标量在让位期恒为 0，不是「丢了」。（`pulse`/`lock` 不占位移通道 ⇒ 不等。）
   */
  colorWaveProgress: number;
  /** 本条单色提示的主角色（`colorIdx`，0 = 无）。 */
  colorWaveColorIdx: number;
  /** [T-244 十八批] 当前表达档（`setColorCueMode` 写，view 只读）。 */
  colorCueMode: ColorCueMode;
  /**
   * [T-244 十八批] **已齐备色**位图（bit `colorIdx` 置 1 = 该色全部归位，保留到本关结束）。
   * 判据与触发同在 game 侧（`_maybeColorCue`），view 只查位 ⇒ 合 L5；`colorIdx` ≤ 30（关卡色板上界）。
   */
  colorLockedMask: number;
  /**
   * G7 `vfx_denied_press` 不可填格轻压（WXG-T-152 / `assets-spec §1.6.7`）：
   * **多格并存**（同格 250ms 门，不同格可同时在播）⇒ 定长槽数组
   * （容量 `DENIED_MAX_CELLS` = 工程选择，非规格值），`row = -1` = 空槽，
   * `deniedProgress[k]` 0..1 = 该槽单调进度（包络曲线 view 侧纯函数推导，L5 同 `place*` 判例）。
   * 预分配一次 ⇒ 逐帧只写值，热路径零分配。
   */
  deniedRows: number[];
  deniedCols: number[];
  deniedProgress: number[];
  deniedCount: number;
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
  /**
   * 一次性「轻提示」（ux-spec §5 WXG-T-097；BD-16 无选中点格 / BD-15 扩展位占位共用）。
   * `''` = 无；`tapHintRow/Col` = 锚点格。L5：只读相位，不持状态。
   */
  tapHintText: string;
  tapHintRow: number;
  tapHintCol: number;
  /**
   * 轻提示锚点（§5）：`'cell'` = 落在被点的可落空格格心（BD-16）；
   * `'expand'` = 落在 `btn_expand` 正下方的空白带隙（BD-15，`AD_HINT_TEXT_Y`）。
   */
  tapHintAnchor: 'cell' | 'expand';
  /**
   * `[WXG-T-1151 · TODO-FLOW-05 DEC-1 2C]` 满槽呼吸告警进度（0..1；非告警期恒 `0`，
   * 真源 = `FeedbackFx` 计时 ⇒ FX 分片）。`play-page.drawTray` 仅在本值 `> 0` 时叠加
   * 面板告警描边包络（`0` 时零新增图元 ⇒ 静态默认帧零漂移）。
   */
  trayFullAlertProgress: number;
  /**
   * `[WXG-T-1205 · beads-flow-hint-core]` 单次定位收拢脉冲（spec §3.7，真源 = `FeedbackFx`
   * 计时 ⇒ FX 分片）。非激活期 `row/col = -1`、`progress = 0`（静态默认帧零图元零漂移）；
   * `0 < progress ≤ 1` = `elapsedMs / LOCATE_PULSE_MS`，到点自动归位。
   */
  locatePulseRow: number;
  locatePulseCol: number;
  locatePulseColorIdx: number;
  locatePulseProgress: number;
  /**
   * `[WXG-T-1349 · spec §3.4]` 寻珠脉冲三源分级（`0=none | 1=active | 2=idle | 3=smart`）
   * 与目标种类（`0=none | 1=empty | 2=blocking | 3=misplaced`）；收拢段后的 `1.2s` 驻留
   * 进度（`0..1`，任意有效操作清零）归 `locateHoldProgress`（`FeedbackFx` 计时 ⇒ FX 片）。
   */
  locatePulseSource: number;
  locatePulseKind: number;
  locateHoldProgress: number;
  /**
   * `[WXG-T-1359 · spec §2.1/§2.2]` 主动寻珠独立三拍时间轴已过毫秒（`source === 1` 且
   * 激活期有效；非主动期恒 `0`）与飞萤起点（设计坐标，非主动期恒 `0`）。真源 =
   * `FeedbackFx` 计时 ⇒ FX 分片。
   */
  locateActiveElapsedMs: number;
  locateFireflyOriginX: number;
  locateFireflyOriginY: number;
  /**
   * `[WXG-T-1359 · spec §2.2]` 学徒阶开局 1.5s 轻飘暖木小标（进度 0..1 / 文案；非激活期
   * 恒 `0` / `''`）。真源 = `FeedbackFx.armOpeningTag` ⇒ FX 分片。
   */
  openingTagProgress: number;
  openingTagText: string;
  /**
   * `[WXG-T-1349]` 单色齐备深红烫环单槽（`COLOR_COMPLETE_RING_MS` 单峰，真源 =
   * `FeedbackFx.armColorCompleteRing` ⇒ FX 片）；非激活期 `row/col = -1`、`colorIdx = 0`、
   * `progress = 0`（静态默认帧零图元零漂移）。
   */
  colorCompleteRingRow: number;
  colorCompleteRingCol: number;
  colorCompleteRingColorIdx: number;
  colorCompleteRingProgress: number;
  /**
   * [WXG-T-1285 · beads-phase2 spec §3.4] 冲击环定长池（`IMPACT_POOL_MAX` = 16 槽，
   * 真源 = `FeedbackFx` 计时 ⇒ FX 分片）。落子飞行触底帧登记（含池满即时落座退化路径），
   * `row/col = -1` = 空槽、`progress` 0..1 单调、`tier` 0/1/2 分档（0 小批 / 1 中批 /
   * 2 大批 ⇒ 渲染层画 4/6 枚黄金角微星屑）。静态默认帧 `impactCount = 0` ⇒ 零图元零漂移。
   */
  impactCount: number;
  impactRows: number[];
  impactCols: number[];
  impactColors: number[];
  impactProgress: number[];
  impactTiers: number[];
  /**
   * [WXG-T-1285 · spec §3.4] 整盘**零位移**轻缩脉冲（§3.8：仅 scale、无 dx/dy）。
   * `progress` 0..1（`>= 4` 颗批末珠触底起播；高档覆盖低档不降档）、`tier` 0/1/2。
   * 静态默认帧 `progress = 0` ⇒ 渲染层 `batchPulseScale` 恒 1 ⇒ 命令流零漂移。
   */
  batchPulseProgress: number;
  batchPulseTier: number;
  /**
   * [WXG-T-1285 · spec §3.4] 邻珠 1 圈涟漪中心（`>= 9` 颗批末珠触底；`-1` = 非激活）。
   * `elapsedMs` 自触底起算（渲染侧走 `neighborRippleScale` 单峰窗）；非激活期恒 `-1`
   * ⇒ 静态默认帧零漂移。
   */
  rippleCenterRow: number;
  rippleCenterCol: number;
  rippleElapsedMs: number;
  /**
   * [WXG-T-1286 · beads-phase2-combo-audio-sync spec §3.4] 短瞬工艺飘字定长池
   * （`COMBO_TOAST_POOL_MAX` = 4 槽，真源 = `FeedbackFx` 计时 ⇒ FX 分片）。
   * 槽序 = 池内活跃序（`comboToastCount` 个活跃槽连续前置）；`progress` 0..1、
   * 播完自清；`streak/tier` 供文案取数（`comboToastText`，D6：零分数/零倍率）。
   * 静态默认帧 `comboToastCount = 0` ⇒ 零图元零漂移。
   */
  comboToastCount: number;
  comboToastStreaks: number[];
  comboToastTiers: number[];
  comboToastRows: number[];
  comboToastCols: number[];
  comboToastProgress: number[];
  /**
   * `[WXG-T-1291 · v2.27 · spec §3.4]` 飘字本拍心流跳分（与 `comboToast*` 并列，定长
   * `COMBO_TOAST_POOL_MAX`，尾槽归 0 ⇒ 静态默认帧零漂移；真源 = `FeedbackFx`）。
   */
  comboToastPoints: number[];
  /**
   * [WXG-T-1286 · spec §3.4] 高档续连微脉冲单槽（Lv2/Lv3 续连轻量光环，200ms）。
   * `-1` = 非激活；静态默认帧 `progress = 0` ⇒ 零图元零漂移。
   */
  comboPulseProgress: number;
  comboPulseTier: number;
  comboPulseRow: number;
  comboPulseCol: number;
  /**
   * `[WXG-T-1291 · v2.27 · spec §3.4]` 通用 `+Xs` 飞钟定长池（`TIME_FLY_POOL_MAX = 4`，
   * 真源 = `FeedbackFx` ⇒ FX 分片）。活跃槽紧凑前置，尾槽 `seconds = 0 / reason = 0 /
   * rows = -1 / cols = -1 / progress = 0`（静态默认帧零图元零漂移）。
   * `reason`：0 = 清色奖秒、1 = 心流连击加时（view 依此叠外环区分）。
   */
  timeFlyCount: number;
  timeFlySeconds: number[];
  timeFlyReason: number[];
  timeFlyRows: number[];
  timeFlyCols: number[];
  timeFlyProgress: number[];
  /**
   * `[WXG-T-1291 · v2.27 · spec §3.4]` 倒计时胶囊弹跳进度（`0..1`，0 = 未弹跳；
   * 飞钟到点触发，`TIMER_BOUNCE_MS` 到点归零；view 侧 `timerBounceScale` 单峰缩放）。
   */
  timerBounceProgress: number;
  /**
   * `[WXG-T-1294 · spec §3.3]` 进关亚麻卷帘进度（`0..1`，0 = 未播 / 已结束；真源 =
   * `FeedbackFx` ⇒ FX 分片）。静态默认帧 0 ⇒ 零图元零漂移。
   */
  curtainProgress: number;
  /**
   * `[WXG-T-1294 · spec §3.3]` 取消选中缓落（单槽）：`deselectDropKind` 0 = none / 1 = board /
   * 2 = tray；行列与槽位默认 `-1`，抬起比默认 `0`。真源 = `FeedbackFx` ⇒ FX 分片。
   */
  deselectDropKind: number;
  deselectDropRow: number;
  deselectDropCol: number;
  deselectDropSlot: number;
  deselectDropLift: number;
  /**
   * `[WXG-T-1294 · spec §3.3]` 托盘扩容抽屉展开进度（`0..1`，0 = 未播 / 已结束）与展开前旧行数
   * （默认 0；真源 = `FeedbackFx` ⇒ FX 分片）。静态默认帧 0 ⇒ 零图元零漂移。
   */
  trayExpandProgress: number;
  trayExpandFromRows: number;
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

  /**
   * 好友榜面板只读视图（ADR-0035 §5.2 S-3）。**可选** ⇒ 既有测试字面量零改动；
   * 缺省按关档处理（无 shell / 合成快照）。
   */
  rankPanel?: RankPanelView;

  tuning: BeadsTuning;
}
// #endregion

// #region snapshot-prealloc 快照预分配入口
/**
 * 逐片预分配（WXG-T-420 T8）：`createSnapshot` = 五片初始值的合并，**运行形状仍是那一份扁平
 * 对象**（消费面零改动 ⇒ 渲染指令逐字节一致）。返回类型取 `snapshot-shards.ts` 的分片面
 * ⇒ 某片漏了字段的初始值 = 编译错误（与「投影只写本片」同一道门）。
 * 稳定缓冲（`cells` / `traySlots` / `boardGroup*` / `solver*` / `groupLand*` / `denied*`）
 * 由所属片一次造好 ⇒ 逐帧只写值，热路径零分配。
 */

/** Build the mutable snapshot object (created once, updated in place). */
export function createSnapshot(tuning: BeadsTuning): BeadsSnapshot {
  return {
    ...createPlayShard(tuning),
    ...createPanelShard(),
    ...createMenuShard(),
    ...createDebugShard(),
    ...createFxShard(),
  };
}
// #endregion

// #region play-shard 对局分片初值
/** 片一 · 对局（HUD / 棋盘 / 托盘 / 选择 / 相机 / 道具体 / 首屏引导）。 */
function createPlayShard(tuning: BeadsTuning): SnapshotPlay {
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
    tuning,
  };
}
// #endregion

// #region panel-shard 面板分片初值
/** 片二 · 面板族（暂停 / 购买确认 / 结算 / 通关 / 冲刺结算 / 失败横幅）。 */
function createPanelShard(): SnapshotPanel {
  return {
    panelVisible: false,
    panelProgress: 0,
    panelInteractive: false,
    // `[WXG-T-1222]` 包 3：模版动效相位/进度投影（`'closed'` / `0` = 全隐安全默认）。
    panelModalState: 'closed',
    buyConfirmPrice: 0,
    buyConfirmBalance: 0,
    buyConfirmAdUsable: true,
    buyConfirmModalState: 'closed',
    buyConfirmProgress: 0,
    clearPanelVisible: false,
    clearPanelModalState: 'closed',
    clearPanelProgress: 0,
    clearStars: 0,
    clearStarsShown: 0,
    clearStarPopScale: 1,
    clearElapsed: 0,
    // `[WXG-T-1291]` 结算关卡分 / 新纪录 / 难度倍率 / 面板年龄（默认帧全中性，零图元）。
    clearScore: 0,
    clearIsNewBest: false,
    clearDifficultyMul: 1,
    clearPanelAgeMs: 0,
    clearMaxCombo: 0, // [WXG-T-1230] 连击小字数据源初值 0（< 4 ⇒ 零命令，默认态零漂移）。
    clearComboBonusSec: 0, // [WXG-T-1315] 连击加时汇总初值 0（默认态零命令，零漂移）。
    clearArtisanOrderTitle: '', // [WXG-T-1231] 匠人订单行数据源初值 ''（零命令，默认态零漂移）。
    clearArtisanOrderFirst: false,
    clearCoins: 0,
    clearCoinsCapped: false,
    clearDoubleAvailable: false,
    clearDoubled: false,
    clearLastLevel: false,
    // `[WXG-T-1360]` 渐进结算扩展默认全中性（零命令 / 零漂移）。
    clearApprenticeUnlockLine: '',
    clearNextTeaserLine: '',
    clearSkinsShortcutVisible: false,
    clearPostcardShareVisible: false,
    finishPanelVisible: false,
    finishPanelProgress: 0,
    finishPanelInteractive: false,
    finishPanelModalState: 'closed',
    finishStars: [],
    finishScores: [],
    finishRowsShown: 0,
    finishFirstLevel: 1,
    finishAllClear: false,
    finishNextArcOpen: false,
    finishRowPopScale: 1,
    finishLevels: [],
    pressedButton: null,
    sprintSettleVisible: false,
    sprintSettleProgress: 0,
    sprintSettleInteractive: false,
    sprintSettleModalState: 'closed',
    sprintRunBestStage: 0,
    sprintRunBestStreak: 0,
    banner: '',
    subBanner: '',
    bootError: '',
    reviveAvailable: false,
    calmOfferAvailable: false, // [WXG-T-1270] 从容一局资格门初值 false（默认态零漂移）。
    revived: false,
    watchingAd: false,
    assistAdsLeft: ASSIST_AD_DAILY_LIMIT,
    assistAdUsable: true,
    failHint: '',
    failConfirming: false,
    failOverlayActive: false,
    failModalState: 'closed',
    failProgress: 0,
    // `[WXG-T-432]` 好友榜只读视图 = 面板侧数据 ⇒ 关档初值随本片预分配。
    rankPanel: CLOSED_RANK_VIEW,
  };
}
// #endregion

// #region menu-shard 菜单分片初值
/** 片三 · 菜单 / 设置回显（真源 = `GameSettings` + meta 存档）。 */
function createMenuShard(): SnapshotMenu {
  return {
    bgmMuted: false,
    sfxMuted: false,
    reduceMotion: false,
    largeText: false,
    vibrate: VIBRATE_DEFAULT,
    ghostSymbol: false,
    // 默认档与存档层同一真源（`FACET4_STYLE_ID` = `registry.DEFAULT_BEAD_STYLE_ID` 的 tuning 定义），
    // ⛔ 不得在 view/game 任一侧另写字面量。
    beadStyle: FACET4_STYLE_ID,
    beadSize: BEAD_SIZE_DEFAULT,
    // 默认肤与存档层同一真源（`registry.DEFAULT_SKIN_ID`），⛔ 不得另写字面量。
    skinId: DEFAULT_SKIN_ID,
    vfxThemeId: DEFAULT_VFX_THEME_ID,
    starsTotal: 0,
  };
}
// #endregion

// #region debug-shard 调试分片初值
/** 片四 · 调试与度量（开关 + 逐机安全区深度，view 只读回显）。 */
function createDebugShard(): SnapshotDebug {
  return {
    debugOutlines: false,
    debugInfo: false,
    debugGuides: false,
    debugPlaytest: false,
    perfFrameMs: 0,
    safeTop: 0,
    capsuleBottom: 0,
    safeBottom: 0,
    // `[WXG-T-1119]` 归因位掩码初值：真源 = `BeadsGame._debugFlags`（覆层关时源侧恒 0）。
    debugFlags: 0,
  };
}
// #endregion

// #region fx-shard 特效分片初值
/** 片五 · 特效与反馈时序（单调进度 + 定长槽；曲线在 view 侧推导，L5）。 */
function createFxShard(): SnapshotFx {
  return {
    comboVfxKind: '',
    comboVfxProgress: 0,
    comboVfxRow: -1,
    comboVfxCol: -1,
    pulseClock: 0,
    wrongRow: -1,
    wrongCol: -1,
    wrongProgress: 0,
    placeRow: -1,
    placeCol: -1,
    placeProgress: 0,
    liftProgress: 0,
    // [WXG-T-1146] Focus Dim 斜坡：0 = 不退让（静态默认帧零漂移）。
    focusDimProgress: 0,
    // G2′（WXG-T-150）：预分配容量 ⇒ 逐帧只写值、不新建（热路径零分配）。
    // 上界 = `SOLVER_MAX_CELLS`（点名）与其 2 倍（交换一步两格）。
    solverProgress: 0,
    solverCellRows: new Array<number>(SOLVER_MAX_CELLS).fill(-1),
    solverCellCols: new Array<number>(SOLVER_MAX_CELLS).fill(-1),
    solverCellCount: 0,
    // `[WXG-T-1290 · spec §3.4]` 三道具演出静态默认帧零变动：标量全 `'' / 0 / -1`。
    powerupFxKind: '',
    powerupFxProgress: 0,
    powerupIronRow: -1,
    powerupIronCol: -1,
    powerupIronRows: 0,
    powerupIronCols: 0,
    powerupBrushFromSlot: -1,
    powerupBrushToRow: -1,
    powerupBrushToCol: -1,
    solverPowerupKind: '',
    solverLandRows: new Array<number>(SOLVER_MAX_CELLS * 2).fill(-1),
    solverLandCols: new Array<number>(SOLVER_MAX_CELLS * 2).fill(-1),
    solverLandSteps: new Array<number>(SOLVER_MAX_CELLS * 2).fill(-1),
    solverLandCount: 0,
    // [T-244 五批] 与 game 侧队列**同一常量**（⛔ 曾误用 `SOLVER_MAX_CELLS`=3 ⟹ 只暴露 3 颗）。
    groupLandRows: new Array<number>(GROUP_LAND_MAX).fill(-1),
    groupLandCols: new Array<number>(GROUP_LAND_MAX).fill(-1),
    groupLandSteps: new Array<number>(GROUP_LAND_MAX).fill(-1),
    groupLandCount: 0,
    groupLandElapsedMs: 0,
    trayLandSlots: [],
    trayLandSteps: [],
    trayLandCount: 0,
    trayLandElapsedMs: 0,
    flightKinds: new Array<number>(FLIGHT_POOL_MAX).fill(0),
    flightFromRows: new Array<number>(FLIGHT_POOL_MAX).fill(-1),
    flightFromCols: new Array<number>(FLIGHT_POOL_MAX).fill(-1),
    flightToRows: new Array<number>(FLIGHT_POOL_MAX).fill(-1),
    flightToCols: new Array<number>(FLIGHT_POOL_MAX).fill(-1),
    flightSlots: new Array<number>(FLIGHT_POOL_MAX).fill(-1),
    flightColors: new Array<number>(FLIGHT_POOL_MAX).fill(0),
    flightProgress: new Array<number>(FLIGHT_POOL_MAX).fill(0),
    flightPopProgress: new Array<number>(FLIGHT_POOL_MAX).fill(0),
    flightCount: 0,
    sweepProgress: 0,
    confettiProgress: 0,
    waveProgress: 0,
    ironFused: false,
    colorWaveProgress: 0,
    colorWaveColorIdx: 0,
    colorCueMode: 'pulse',
    colorLockedMask: 0,
    // G7（WXG-T-152）：与 solver 数组同判例，预分配 ⇒ 逐帧只写值。
    deniedRows: new Array<number>(DENIED_MAX_CELLS).fill(-1),
    deniedCols: new Array<number>(DENIED_MAX_CELLS).fill(-1),
    deniedProgress: new Array<number>(DENIED_MAX_CELLS).fill(0),
    deniedCount: 0,
    tapHintText: '',
    tapHintRow: -1,
    tapHintCol: -1,
    tapHintAnchor: 'cell',
    // [WXG-T-1151 · TODO-FLOW-05 DEC-1] 满槽告警初值 0（非告警期 ⇒ 默认帧零图元）。
    trayFullAlertProgress: 0,
    // [WXG-T-1205] 定位脉冲初值（非激活期 ⇒ 默认帧零图元零漂移，spec §3.7）。
    locatePulseRow: -1,
    locatePulseCol: -1,
    locatePulseColorIdx: 0,
    locatePulseProgress: 0,
    // `[WXG-T-1349]` 三源/种类/驻留 + 单色齐备烫环初值（非激活 ⇒ 默认帧零图元零漂移）。
    locatePulseSource: 0,
    locatePulseKind: 0,
    locateHoldProgress: 0,
    // `[WXG-T-1359]` 主动寻珠独立时间轴 + 飞萤起点 + 开局轻飘小标初值（非激活 ⇒ 默认帧零图元）。
    locateActiveElapsedMs: 0,
    locateFireflyOriginX: 0,
    locateFireflyOriginY: 0,
    openingTagProgress: 0,
    openingTagText: '',
    colorCompleteRingRow: -1,
    colorCompleteRingCol: -1,
    colorCompleteRingColorIdx: 0,
    colorCompleteRingProgress: 0,
    // [WXG-T-1285 · beads-phase2 spec §3.4] 冲击环池 + 批量脉冲 + 邻珠涟漪：
    // 构造期一次性预分配（16 槽定长数组）⇒ 逐帧只写值零分配；标量初值全为 0 / -1
    // ⇒ 静态默认帧零图元零漂移。
    impactCount: 0,
    impactRows: new Array<number>(IMPACT_POOL_MAX).fill(-1),
    impactCols: new Array<number>(IMPACT_POOL_MAX).fill(-1),
    impactColors: new Array<number>(IMPACT_POOL_MAX).fill(0),
    impactProgress: new Array<number>(IMPACT_POOL_MAX).fill(0),
    impactTiers: new Array<number>(IMPACT_POOL_MAX).fill(0),
    batchPulseProgress: 0,
    batchPulseTier: 0,
    rippleCenterRow: -1,
    rippleCenterCol: -1,
    rippleElapsedMs: -1,
    // [WXG-T-1286 · spec §3.4] 工艺飘字池（定长 4 槽预分配）+ 续连微脉冲单槽（初始全空）。
    comboToastCount: 0,
    comboToastStreaks: new Array<number>(COMBO_TOAST_POOL_MAX).fill(0),
    comboToastTiers: new Array<number>(COMBO_TOAST_POOL_MAX).fill(0),
    comboToastRows: new Array<number>(COMBO_TOAST_POOL_MAX).fill(-1),
    comboToastCols: new Array<number>(COMBO_TOAST_POOL_MAX).fill(-1),
    comboToastProgress: new Array<number>(COMBO_TOAST_POOL_MAX).fill(0),
    comboToastPoints: new Array<number>(COMBO_TOAST_POOL_MAX).fill(0),
    comboPulseProgress: 0,
    comboPulseTier: 0,
    comboPulseRow: -1,
    comboPulseCol: -1,
    // `[WXG-T-1291]` 通用 +Xs 飞钟池（定长 4 槽预分配）+ 胶囊弹跳（初始全空）。
    timeFlyCount: 0,
    timeFlySeconds: new Array<number>(TIME_FLY_POOL_MAX).fill(0),
    timeFlyReason: new Array<number>(TIME_FLY_POOL_MAX).fill(0),
    timeFlyRows: new Array<number>(TIME_FLY_POOL_MAX).fill(-1),
    timeFlyCols: new Array<number>(TIME_FLY_POOL_MAX).fill(-1),
    timeFlyProgress: new Array<number>(TIME_FLY_POOL_MAX).fill(0),
    timerBounceProgress: 0,
    // `[WXG-T-1294 · spec §3.3]` 包 D2 进关卷帘 / 取消选中缓落 / 托盘抽屉展开（初始中性）。
    curtainProgress: 0,
    deselectDropKind: 0,
    deselectDropRow: -1,
    deselectDropCol: -1,
    deselectDropSlot: -1,
    deselectDropLift: 0,
    trayExpandProgress: 0,
    trayExpandFromRows: 0,
  };
}
// #endregion

// #region banner-helper 横幅文案辅助
/** Human-readable banner copy per phase (kept out of the renderer). */
export function bannerFor(phase: BeadsPhase, isLastLevel: boolean): { banner: string; sub: string } {
  switch (phase) {
    case 'boot':
      return { banner: '', sub: '' };
    case 'playing':
      return { banner: '', sub: '' };
    case 'paused':
      return { banner: '已暂停', sub: '' };
    case 'level-clear':
      return { banner: '过关！', sub: isLastLevel ? '全部完成！' : '下一关来了…' };
    case 'game-over':
      return { banner: '时间到', sub: '' };
    case 'finish':
      return { banner: '全部通关！', sub: '' };
    default:
      return { banner: '', sub: '' };
  }
}
// #endregion
