/**
 * F5c(WXG-T-1413) · 运行态容器 · RunStatePlay——`beads-game.ts` 字段袋拆出的局内交互/心流/道具演出态，
 * 纯状态数据（⛔ 方法 / ⛔ 反引宿主 / ⛔ 袋间 runtime 互引）；宿主持袋并编排，
 * 协调器与 wiring 经窄接口（`t._play.字段`）读写。
 */
import { gridLayoutFor, type GridLayout } from '../../config/tuning/board-camera.js';
import { normalizePowerupLoadout, type AllPowerupType } from '../../config/tuning/gameplay-powerups.js';
import { IDLE_HINT_DELAY_MS } from '../../config/tuning/motion-hint.js';
import { Tray } from '../../entities/tray.js';
import { defaultPowerupLevels, type PowerupLevels } from '../../systems/powerup-upgrade.js';
import { Spawner } from '../../systems/spawner.js';
import { SprintTracker } from '../../systems/sprint.js';
import type { RunFlowModifiers } from '../../systems/flow-modifiers.js';
import type { ApprenticeRank } from '../../systems/apprentice-track.js';
import type { BoardAnchor } from './board-tap-router.js';
import type { BeadsGameOptions } from '../beads-game-types.js';
import type { GameMode } from '../state.js';
import type { ToastTone } from '../../view/toast-view.js';

export class RunStatePlay {
  _actionsPlaying = 0;

  _apprenticeFlowHandedOff = false;

  _apprenticeFlowSeal = false;

  /** `[WXG-T-1351]` 当前学徒阶位（`0..4`；由壳层经 `applyApprenticeFlowModifiers` 注入）。 */
  _apprenticeRank: ApprenticeRank = 0;

  /**
   * zoom 自适应 LOD 当前态（true = 珠屏幕径低于阈值 ⇒ 走降层集）。
   * 状态住 game 侧而非视图：滞回要有上一帧，而 L5 视图不持状态（工程铁律 L5）。
   */
  _beadLod = false;

  /** `[WXG-T-1349 · spec §3.6]` 无选中态连续盲点计数（连 `ERROR_HINT_BLIND_STREAK` 次 ⇒ 轻亮 1 颗可动错位珠）。 */
  _blindStreak = 0;

  /** 统一选择锚 · board 侧（input-control §2.1 v2.0，Epic T-133 E2）。`null` = 无 */
  /** board 锚：起点 + 错位珠组的**消费序**缓存（拾取时一次算好）。 */
  _boardSelected: BoardAnchor | null = null;

  /** `[WXG-T-1291 · spec §3.4]` Lv4 里程碑加时已发次数（每关上限 6）。 */
  _comboBonusMilestoneCount = 0;

  /** `[WXG-T-1315]` 本局连击奖励实际到账总加时秒数（`after − before` 累计；换关/重试清零；结算只读）。 */
  _comboBonusSec = 0;

  /** `[WXG-T-1291 · spec §3.4]` 高阶加时防重位图（bit0 = Lv3 首达 / bit1 = Lv4 首达）。 */
  _comboBonusTimeGivenMask = 0;

  /** True when the last `InputRouter.handleTap` route consumed the tap without a phase change. */
  _consumedTap = false;

  _failStreakCount = 0;

  /** §3.5/§3.7 v2.23（从容一局，WXG-T-1270）连败记账 + 本局从容标记（**纯内存**， */
  _failStreakLevelKey = '';

  /** `[WXG-T-1358 · spec §2.4]` 轨道二【灵光心流 A′】本局待激活标记（仅 `normal` 生效；默认 `false`）。 */
  _flowAuraArmed = false;

  /** `[WXG-T-1349]` 注入的个人原始档（换关按当前模式重解析；未注入 = 默认基线）。 */
  _flowRaw: Partial<RunFlowModifiers> = {};

  /** 帧序号（`update()` 每次 ++）。归位连击用它做**同帧只响一次**的守卫： */
  _frameSeq = 0;

  /** `[WXG-T-1356 · spec §2.4-2]` 定格沙漏 / 演出短冻结 5 私有态（真源在本类，快照只抄 ⇒ L5； */
  _freezeRemainingSec = 0;

  /** `[WXG-T-1356 · I-3]` 解冻预警闩锁（余 `≤HOURGLASS_THAW_WARN_S` 恰发 1 次；每次激活复位）。 */
  _freezeThawWarned = false;

  /** `[WXG-T-1358 · spec §2.4]` 学徒心流注入态记忆（A′ 刷新修饰器时复用原三参）。 */
  _hasApprenticeFlow = false;

  _hintElapsedMs = 0;

  _hintTone: ToastTone = 'info';

  _hintTotalMs = 0;

  _hintTtlMs = 0;

  /** `[WXG-T-1359 · spec §2.4]` 沙漏库存（默认 `0`；供 `WXG-T-1356` 注入）。 */
  _hourglassInventoryCount = 0;

  /** `[WXG-T-1356 · A3=A]` 沙漏槽位兼容门（默认 `false` 保 3 槽金样零漂移；视图消费归 Wave 3-B）。 */
  _hourglassSlotEnabled = false;
  /** `[2026-12-30 用户拍板 A]` 局内 4 选 3 携带槽（真源 = shell `MetaState.activePowerupSlots`）。 */
  _activePowerupSlots: [AllPowerupType, AllPowerupType, AllPowerupType] = normalizePowerupLoadout(undefined);
  /** 道具两步瞄准引导开关（默认 `false` 保旧单测兼容；壳层随 4 槽开启）。 */
  _powerupAimingEnabled = false;

  /** `[WXG-T-1173]` 本轮点掉后的避开颜色位图（选中 / 离开 playing 清零；不进存档）。 */
  _idleAvoidMask = 0;

  /** `[WXG-T-1173]` 锁存组在场数（0 = 无环；锁存期间不再累加）。 */
  _idleHintCount = 0;

  /** `[WXG-T-1173]` 闲置选珠提示（spec §3.2）：累加器 ms。飞行 / 扫光 / 烫熨 / 首关引导 */
  _idleMs = 0;

  /** `[WXG-T-1173]` 下一轮阈值 ms：[WXG-T-1349] 废 20s 退避 ⇒ 永远等于本局 `modifiers.idleDelayMs`
   *（字段保留作默认档/残局档判据与调试读数）。 */
  _idleNeedMs = IDLE_HINT_DELAY_MS;

  /** `[WXG-T-1359 · spec §2.4]` 局内 6 类首次引导总开关（默认 `false`；`WXG-T-1360` 开启）。 */
  _inRunGuidesEnabled = false;

  /** `[WXG-T-1351]` 最近一次任意提示发射时刻（主动寻珠/兜底/错点/盲点/开局；运行钟 ms）。 */
  _lastAnyHintMs = Number.NEGATIVE_INFINITY;

  /** `[WXG-T-1359 · spec §2.1]` 上一次布局倍率（手势缩放起步判别；聚焦缓动不改 zoom 不误触）。 */
  _lastLayoutZoom = 1;

  _lastSelectedKey = 0;

  /** `[WXG-T-1351]` 最近一次有效选中/落子/取回/直填时刻（运行钟 ms）。 */
  _lastValidActionMs = 0;

  _layout: GridLayout = gridLayoutFor(6, 5);

  _levelIndex = 0;

  /** `[WXG-T-1206 · beads-flow-hint-ui §3.2]` 寻珠钮冷却剩余 ms（0 = 可点；离开 playing / 换关 / 重试归零）。 */
  _locateCooldownMs = 0;

  /** **[WXG-T-1230] 本局（普通关）最高归位连击峰值** — 结算木牌连击小字与 `level:cleared` */
  _maxPlaceCombo = 0;

  _mode: GameMode = 'normal';

  /** `[WXG-T-1349 · spec §3.6]` S12 `定心印` 开局提示倒计时 ms（`-1` = 未启用/已撤；首次有效点击即撤）。 */
  _openingHintMs = -1;

  /** 归位连击当前档位（0 = 无）；只在**升档**那一颗触发特效（与冲刺 `tierUp` 同门）。 */
  _placeTier = 0;

  /** 上一次真正发出 `combo:up` 的帧序号（-1 = 从未）。 */
  _placeUpFrame = -1;

  /** `[WXG-T-1291 · spec §3.4]` 当前档满窗（心流胶囊进度条分母；断连/换关归零）。 */
  _placeWindowMax = 0;

  /** 有效对局毫秒（不含暂停；本轮 = 录像 `step` 的唯一时间轴）。 */
  _playingMs = 0;

  /** `[WXG-T-1351]` 道具栏可见门（默认 `true`；Wave 2-B 壳层按渐进开启注入）。 */
  _powerupBarVisible = true;

  /** 轻提示通道（`§2.6` 占位 / EP15 §8-10 托管接管・停机同通道）：成功使用 / 换关即清。 */
  _powerupHint = '';

  /** `[WXG-T-1358 · spec §2.2]` 四型道具等级（账号级；默认全 `1` 保存量单测与金样零漂移）。 */
  _powerupLevels: PowerupLevels = defaultPowerupLevels();

  /** `[WXG-T-1291 · spec §3.4]` 本轮落子间隙是否已续过 1 次窗（有效落子复位 false）。 */
  _retrieveExtendedSincePlace = false;

  /** `[WXG-T-1351 · spec §2.5 Delta-1]` 确定性运行钟 ms（随 `update(dt)` 累加；新局归零；⛔ 不读挂钟）。 */
  _runClockMs = 0;

  /** `[WXG-T-1291 · spec §3.4]` 局内动作拍落珠分累计（换关/重试清零）。 */
  _runFlowScore = 0;

  /** 底部安全区深度（设计 px，距屏底）；仅小游戏宿主取值。 */
  _safeBottom = 0;

  /** `[WXG-T-295 续]` 顶部安全区深度（设计 px，距屏顶）；仅小游戏宿主取值，其余 0。 */
  _safeTop = 0;

  _selectedIdleFired = false;

  /** `[WXG-T-1205 · spec §3.6]` 选中态防卡壳时钟（零分配标量）：累计 ms、单次触发旗、 */
  _selectedIdleMs = 0;

  /** 路径 B 的露洞底色 `C_hole`（-1 = 无）；路径 A 不用。 */
  _smartColor = -1;

  /** 路径 B 的本次取回**新露空格底色位图**（bit = colorIdx；spec §3.4 黄金连招入参）。 */
  _smartMask = 0;

  /** `[WXG-T-1151 · TODO-FLOW-05 DEC-2]` 智能续选软切入剩余毫秒（0 = 无在途）。 */
  _smartMs = 0;

  /** 软切入路径：0 = 无；1 = 路径 A（落子清空锚）；2 = 路径 B（取回收齐，黄金连招优先）。 */
  _smartPath = 0;

  _smartRefCol = -1;

  /** 刚落子坐标（决策树②「多色取距刚落子最近空格」的参照点）。 */
  _smartRefRow = -1;

  /** ⛔ 供料死路径（v2.0 定时供料关停，WXG-T-136）：主循环不再 tick 供料（错位珠是 */
  readonly _spawner = new Spawner(4.0);

  readonly _sprint = new SprintTracker();

  readonly _tray = new Tray();

  /** 载体④（ux-spec v1.30 · `forensics/wxg-t-182-g3-derangement-deadlock.md` §3 Q1）： */
  _trayFullRejected = false;

  /** `[WXG-T-1349 · spec §3.4]` 告急视觉闩锁（`+2s` 迟滞防抖：进入 `remaining <= T_vis`、 */
  _urgentVisual = false;

  /** `[WXG-T-1349 · spec §3.6]` 选中态连续错色拒填计数（连 `ERROR_HINT_WRONG_STREAK` 次 ⇒ 当场轻环；有效动作清零）。 */
  _wrongStreak = 0;
  constructor(options: BeadsGameOptions = {}) {
    this._hourglassSlotEnabled = options.hourglassSlotEnabled === true;
    this._powerupAimingEnabled = options.powerupAimingEnabled === true;
    this._activePowerupSlots = normalizePowerupLoadout(options.activePowerupSlots);
  }
}
