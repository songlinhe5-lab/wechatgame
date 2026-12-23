/**
 * F5c(WXG-T-1413) · 运行态容器 · RunStateSession——`beads-game.ts` 字段袋拆出的会话/覆层/调试态，
 * 纯状态数据（⛔ 方法 / ⛔ 反引宿主 / ⛔ 袋间 runtime 互引）；宿主持袋并编排，
 * 协调器与 wiring 经窄接口（`t._session.字段`）读写。
 */
import type { PowerupType } from '../../config/tuning/gameplay-powerups.js';
import type { OpenDataProvider } from '@wxgame/framework';
import type { ClearCoinGrant } from '../meta-state.js';
import type { BeadsPhase } from '../state.js';

export class RunStateSession {
  /** 在飞广告种类：区分续时（revive）/ 广告加心（staminaRefill）/ 托盘扩容（trayExpand）/ 2× 领豆（double-coins）/ `[WXG-T-1248]` 托管启动（bot-assist）/ 道具补充（powerup）的发奖路由。 */
  _adKind: 'revive' | 'staminaRefill' | 'trayExpand' | 'double-coins' | 'bot-assist' | 'powerup' | null = null;

  /** BOOT validation errors — non-empty means the game refuses PLAYING. */
  _bootErrors: string[] = [];

  /** `[WXG-T-1360]` 渐进结算扩展（壳层 `setClearProgressiveMeta` 写入；`_setupLevel` / `_setupSprintRun` 复位）。 */
  _clearApprenticeUnlockLine = '';

  /** `[WXG-T-1231]` 本局匠人订单是否**首次**落账（`true` ⇒ 结算印「匠人订单达成」，复达印「匠人徽记」）。 */
  _clearArtisanOrderFirst = false;

  /**
   * `[WXG-T-1231]` 本局（普通关）匠人订单结算态：达成时为订单标题，否则 `''`
   * （快照 `clearArtisanOrderTitle` 的真源；`_setupLevel` / `_setupSprintRun` 复位）。
   */
  _clearArtisanOrderTitle = '';

  /** 本局结算发豆结果（§3.14 v1.81）；`null` ⇒ 面板不画该行。每局 `level-clear` 重算。 */
  _clearCoins: ClearCoinGrant | null = null;

  /** `[WXG-T-1291 · spec §3.4]` 本局「难度 × 选档」综合倍率（结算副行展示）。 */
  _clearDifficultyMul = 1;

  /** `[WXG-T-1291 · spec §3.4]` 本次结算是否刷新本关纪录（首通有分亦标新纪录）。 */
  _clearIsNewBest = false;

  _clearNextTeaserLine = '';

  /** `[WXG-T-1291 · spec §3.4]` 结算面板打开后经过 ms（滚动 / 星屑驱动；换关清零）。 */
  _clearPanelAgeMs = 0;

  /** 庆祝放完后待开的结算面板（避免离场后残留门在别的相位把面板掀开）。 */
  _clearPanelPending = false;

  _clearPostcardShareVisible = false;

  /** `[WXG-T-1291 · spec §3.4]` 结算对比前本关最高分快照（诊断/测试读）。 */
  _clearScorePrevBest = 0;

  _clearSkinsShortcutVisible = false;

  /** 已触发过入场音效的星数（每星一次，ux-spec §5）。 */
  _clearStarsAnnounced = 0;

  /** 退出确认态确定后执行的动作：回主菜单 或 暂停重玩本关。 */
  _confirmAction: 'menu' | 'restart' = 'menu';

  _dbgProbed = false;

  /** `[WXG-T-1116]` 上一帧 `debugState` 投影的分段 / 探针行在场标记（tap 命中矩形同源用）。 */
  _dbgSegmented = false;

  /** `[WXG-T-1116]` 性能面板展开态（运行时内存态，⛔ 不入 settings 存档）： */
  _debugExpanded = false;

  /** `[WXG-T-1119]` 性能归因开关位掩码（`config/debug-flags.ts`；⛔ 不入存档）。 */
  _debugFlags = 0;

  /** DEBUG 虚线轮廓开关（不持久化；仅 dev/harness 与 Console 临时开，走 snapshot 暴露给 view）。 */
  _debugOutlines = false;

  /** 试玩全开开关（全关卡解锁 + 5× 宽时间 + 无限体力 + 扩展底槽直通；仅运行时，不写存档）。 */
  _debugPlaytest = false;

  /** 退出确认态（失败放弃 / 暂停·结算·通关回主菜单共用确认对话框；离相位必清）。 */
  _failConfirming = false;

  /** Fail-panel hint (Noop / rejected show). Cleared on the next overlay action. */
  _failHint = '';

  /** DEBUG：帧耗时 EMA（ms，α=0.1）；覆层关闭不更新、恒 0，view 派生 fps。 */
  _frameMs = 0;

  _lastReportedRankTotal = 0;

  _openDataProvider: OpenDataProvider | null = null;

  /** `[WXG-T-440 / ADR-0033 边界②]` 面板命中委托（壳在 `init` 后注入 = `UiRoot` 栈顶 presenter）。 */
  _panelHit: ((phase: BeadsPhase, x: number, y: number) => boolean) | null = null;

  /** 在飞道具激励视频对应的道具类型（`powerups-v2 §2.6` 双通道）。 */
  _pendingAdPowerup: PowerupType | null = null;

  /** 手指按住处的面板钮 id（无 ⇒ null）；每帧由 {@link _pressedButtonNow} 刷新。 */
  _pressedButton: string | null = null;

  /** `[WXG-T-1120]` 覆层数值降频投影的帧计数（见 `debugState` 与 `PERF_UI_REFRESH_FRAMES`）。 */
  _uiTick = 0;

  readonly _unsubs: (() => void)[] = [];

  /** True while `rewardedAd.show()` for fail-continue is in flight. */
  _watchingAd = false;}
