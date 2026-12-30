/**
 * 相位状态机构建（协作模块） —— 自 `beads-game.ts` `#region state-machine` 抽出。`buildBeadsStateMachine(host)` 等价迁入拆分前的 `_buildStateMachine()`（五态注册与结算/失败记账逐行一致；`settleTotalOf` 随用随拷，⛔ 反引宿主）（Wave C5-R2c · WXG-T-1393，pure-refactor）。
 * 权威状态真源一律在宿主，经 Host 接口单向注入（getter 惰性回指，⛔ 反向引宿主、
 * ⛔ 同级协调器互引，跨协调器腿一律走 Host 回调）。逐行等价搬移：事件与埋点载荷、
 * RNG 消费序、热路径零新增分配、复位时序零变化。
 */
import { ModalLifecycle, StateMachine, type GameServices } from '@wxgame/framework';
import { BEADS_AD_PLACEMENTS } from '../../config/ad-placements.js';
import { AUDIO_CLIP_TIMEUP } from '../../config/tuning/audio.js';
import { clockTierMultiplier, computeNormalLevelScore, flowComboTierForStreak, levelDifficultyMultiplier, normalSettleScore } from '../../config/tuning/gameplay-scoring.js';
import { computeClearStars } from '../../config/tuning/gameplay.js';
import { isBossLevelId } from '../../config/tuning/menu-wall.js';

import { levelIdOf, type BeadsLevelRaw } from '../../config/levels.js';
import { difficultyOf } from '../difficulty.js';
import { artisanOrderForLevel, evaluateArtisanOrder, type ArtisanOrderKind, type ClearPanel } from '../../systems/clear-panel.js';
import { PHASE_TRANSITIONS, type BeadsPhase, type GameMode } from '../state.js';
import type { BeadsEvents } from '../beads-game-types.js';
import type { ClearCoinGrant } from '../meta-state.js';
import type { TableMatVariant } from '../../config/skins/mat-variants.js';
import type { FirstClearRecord } from '../save-schema.js';
import type { BeadGrid } from '../../entities/grid.js';
import type { Tray } from '../../entities/tray.js';
import type { GameTimer } from '../../systems/timer.js';
import type { PowerupSystem } from '../../systems/powerups.js';
import type { PausePanel } from '../../systems/pause-panel.js';
import type { FinishPanel } from '../../systems/finish-panel.js';
import type { SprintSettlePanel } from '../../systems/sprint-settle.js';
import type { BoardAnchor } from './board-tap-router.js';
import type { CrashSnapshotIO } from './crash-snapshot-io.js';
import type { FeedbackFx } from './feedback-fx.js';

/** 状态机构建宿主面（回调形参 `game` 即本接口实例；成员名保留拆分前的 `_X` 前缀，逐字等价）。 */
export interface StateMachineBuilderHost {
  readonly _panel: PausePanel; readonly _clearPanel: ClearPanel; readonly _finishPanel: FinishPanel;
  readonly _sprintSettle: SprintSettlePanel; readonly _failModal: ModalLifecycle; readonly _fx: FeedbackFx;
  readonly _crashIO: CrashSnapshotIO; readonly _tray: Tray; readonly _grid: BeadGrid; readonly _timer: GameTimer;
  readonly _powerups: PowerupSystem; readonly _levels: readonly BeadsLevelRaw[]; readonly _levelIndex: number;
  readonly _mode: GameMode; readonly _levelKeys: readonly string[]; readonly _starsByLevel: number[];
  readonly _settleBestByUid: Record<string, number>; readonly _bestComboByUid: Record<string, number>;
  readonly _firstClearByUid: Record<string, FirstClearRecord>; readonly _clock: () => number;
  readonly _services: GameServices | null; readonly _replaySandbox: boolean; readonly _dailyDateKey: string;
  readonly _calmMode: boolean; readonly _tierThisLevel: number; readonly _reviveBonusSec: number;
  readonly _freezeTotalSec: number; readonly _starJudgeBonusSec: number; readonly _maxPlaceCombo: number;
  readonly _runFlowScore: number; readonly _onZenClear?: () => void;
  readonly _onDailyClear?: (dateKey: string, settleScore: number, stars: number) => ClearCoinGrant | null | undefined;
  readonly _onClearCoins?: (stars: number, isBoss: boolean, prevStars: number) => ClearCoinGrant | undefined;
  readonly _onArtisanOrderComplete?: (levelId: string, kind: ArtisanOrderKind) => boolean;
  readonly revived: boolean; readonly elapsedPlayingMs: number; readonly tapsThisLevel: number;
  readonly actionsThisLevel: number; readonly clearDoubleAvailable: boolean; readonly beadStyle: string; readonly skinId: string; readonly matVariant: TableMatVariant;
  _pauseIntent: 'manual' | 'system' | null; _lastReportedRankTotal: number; _failConfirming: boolean;
  _finishReturnToClear: boolean; _clearDoubled: boolean; _failStreakCount: number; _failStreakLevelKey: string;
  _boardSelected: BoardAnchor | null; _clearPanelPending: boolean; _clearStarsAnnounced: number;
  _clearElapsed: number; _lastStars: number; _clearCoins: ClearCoinGrant | null; _clearIsNewBest: boolean;
  _clearScorePrevBest: number; _clearDifficultyMul: number; _clearPanelAgeMs: number; _lastSettleScore: number;
  _clearArtisanOrderTitle: string; _clearArtisanOrderFirst: boolean; _finishRowsAnnounced: number;
  _emit<K extends keyof BeadsEvents>(type: K, payload: BeadsEvents[K]): void; _sfx(clipId: string): void;
  _stepPlaying(dt: number): void; _stepLevelClear(dt: number): void; _stepFinish(dt: number): void;
  _persistProgress(): void; _unplacedTotal(): number; _recordSprintEnd(): void; _openFailModal(): void;
}

/** Σ 各关历史最佳（一期总榜 KV 的唯一来源）。与宿主 `settleTotalOf` 同式（⛔ 反引宿主，逐字等价）。 */
function settleTotalOf(best: Readonly<Record<string, number>>): number {
  let total = 0;
  for (const key in best) {
    if (Object.prototype.hasOwnProperty.call(best, key)) total += best[key] ?? 0;
  }
  return total;
}

/** 等价迁入拆分前 `BeadsGame._buildStateMachine()`；回调形参 `game` = 宿主装配的 host 实例。 */
export function buildBeadsStateMachine(game: StateMachineBuilderHost): StateMachine<StateMachineBuilderHost, BeadsPhase> {
  const machine = new StateMachine<StateMachineBuilderHost, BeadsPhase>(game, 'boot', {
    transitions: PHASE_TRANSITIONS,
  });

  machine
    .addState('boot', {})
    .addState('playing', {
      onEnter: (game, from) => {
        // [WXG-T-1171 · AV-05] 「面板出」抽屉音退出播放（K-053：`sfx_panel_out` clip 表项
        // 保留不删）：恢复 / 下一关 / 重试 / 续时 / 重玩 / 去冲刺 的出场动效照常（A05-18 作废）。
        if (from === 'paused') {
          game._pauseIntent = null;
          game._panel.close();
          game._emit('game:resumed', {});
        }
        // 离开结算面板两出口（下一关 / 去冲刺）都经本状态 ⇒ 在此收起面板，
        // 淡出由 `update()` 的 `_clearPanel.update()` 跑完（与 S9 面板同判例）。
        if (from === 'level-clear') {
          game._clearPanel.close();
          // 离场即弃庆祝门与波浪（否则残留 pending 可能在别的相位掀开面板）。
          game._fx.cancelWave();
          game._clearPanelPending = false;
        }
        // `[WXG-T-1004]` 离开面板相位（retry / restore / 下一关 / 恢复等全部入口）必清退出确认态，
        // 否则确认弹窗残留到下一局（失败放弃 / 暂停·结算·通关回主菜单共用同一确认态）。
        game._failConfirming = false;
        game._failModal.reset(); // `[WXG-T-1222]` 包 3：离相位硬复位 fail Q 弹时钟
      },
      onUpdate: (game, dt) => {
        game._stepPlaying(dt);
      },
    })
    .addState('paused', {
      onEnter: (game) => {
        game._failConfirming = false;
        game._failModal.reset();
        game._panel.open();
        // [WXG-T-1171 · AV-05] 面板入场抽屉音退出播放（开关视觉与 `game:paused` 照常）。
        game._emit('game:paused', {});
      },
    })
    .addState('level-clear', {
      onEnter: (game) => {
        game._failConfirming = false;
        game._failModal.reset();
        if (game._finishReturnToClear) {
          game._finishReturnToClear = false;
          return;
        }
        // `[WXG-T-1154 · P1-6]` 末珠同帧齐色 ⇒ 作废单色让位门：`combo_t3` 和弦与
        // medium 触觉不得泄漏到通关面板期（引爆通道让位给 G4 过关波浪）。
        game._fx.clearColorWavePending();
        game._clearDoubled = false; // [WXG-T-1191] 2× 领豆防重刷标志随每次结算复位（§3.3.3，含 zen/daily 腿）
        // §3.5 v2.23（从容一局，WXG-T-1270）：过关清零连败记账（§3 冻结口径，不限模式）。
        game._failStreakCount = 0;
        game._failStreakLevelKey = '';
        // `[WXG-T-1189 · TODO-MT-03]` 禅意过关独占分支（spec §3.1 Q2/Q3=A）：完整走
        // 1400ms 烫熨演出 + 面板，但⛔ 发豆 / 写星 / 首通 / 品质分 / 解锁 / 写档 /
        // 榜单 / 清崩溃快照 / `level:cleared`（LV-04 样本与 analytics 零污染）。
        if (game._mode === 'zen') {
          game._clearElapsed = Math.max(0, game.elapsedPlayingMs / 1000);
          game._lastStars = 0;
          game._clearCoins = null;
          game._clearIsNewBest = false;
          game._clearScorePrevBest = 0;
          game._clearDifficultyMul = 1;
          game._clearPanelAgeMs = 0;
          game._tray.deselectAll();
          game._boardSelected = null;
          game._clearStarsAnnounced = 0;
          game._fx.startWave();
          game._clearPanelPending = true;
          // `[WXG-T-1335 P3-C4]` 禅意通关轻量回调（⛔ 回放沙箱不触；spec §3.4 零发豆/零写档）。
          if (!game._replaySandbox) game._onZenClear?.();
          return;
        }
        // `[WXG-T-1190 · TODO-MT-04]` 每日通关独占分支（spec §3.4 Q1=A）：tier=1 公平
        // 时钟算星与品质分 ⇒ `onDailyClear` 落账（壳层内当日新高才单键上报好友榜）；
        // 走 1400ms 烫熨 + 「每日通关」三钮面板。⛔ 主线星/首通/品质分/解锁/写档、
        // ⛔ `level:cleared`（LV-04/analytics 零污染）、不清崩溃快照。
        if (game._mode === 'daily') {
          const dLevel = game._levels[game._levelIndex]!;
          const dRemaining = game._timer.remaining;
          // `[WXG-T-1356 · T-Fix-01]` 每日榜同口径 I-3 双补偿：沙漏在每日模式放行
          //（⛔ 仅禅意禁用）⇒ 判星入参回拨 Σ占秒，elapsed 补回真实流逝（防白赚 +12..24s）。
          const dJudgeRemaining = Math.max(0, dRemaining - game._freezeTotalSec);
          game._clearElapsed = Math.max(0, game._timer.total + game._reviveBonusSec - dRemaining + game._freezeTotalSec);
          const dClear = computeClearStars(
            dJudgeRemaining,
            game._timer.total,
            dLevel.time,
            1,
            game.revived,
            dLevel.starTierK,
          );
          game._lastStars = dClear.stars;
          game._lastSettleScore = normalSettleScore(
            dClear.stars,
            dClear.ratio,
            game._powerups.usedCount,
            game._tray.expanded,
          );
          game._clearIsNewBest = false;
          game._clearScorePrevBest = 0;
          game._clearDifficultyMul = 1;
          game._clearPanelAgeMs = 0;
          game._clearCoins = game._onDailyClear?.(game._dailyDateKey, game._lastSettleScore, dClear.stars) ?? null;
          game._tray.deselectAll();
          game._boardSelected = null;
          game._clearStarsAnnounced = 0;
          game._fx.startWave();
          game._clearPanelPending = true;
          return;
        }
        const level = game._levels[game._levelIndex]!;
        const levelId = levelIdOf(level);
        const remaining = game._timer.remaining;
        // `[WXG-T-1356 · I-3]` 冻结局双补偿：主钟少走了 `_freezeTotalSec` 秒 ⇒ 判星入参
        // 回拨 `judgeRemaining = remaining - freeze`，elapsed 与 ratio 同时回到「同真实
        // 总耗时无冻结局」的等价输入（星级误差 === 0，速度奖 ratio 同源零误差）；
        // `_clearElapsed` 同式回补真实用时。
        const judgeRemaining = Math.max(0, remaining - game._freezeTotalSec);
        // `[WXG-T-945]` 实际用时 = 本局时钟 + 续时加时 − 剩余（当刻冻结）。
        // ⛔ 不用 `level.time − remaining`：2★/3★ 档的本局时钟是 `level.time × 0.85 / 0.70`，
        // 旧式会把面板「用时 / 再快N秒」一起算大（续时局还会漏掉加时）。
        // `[WXG-T-1317]` 心流 combo 加时同口径补偿（D-4：只加倒计时不动判星
        // ⇒ elapsed / 判星 total 同步加回 `_starJudgeBonusSec`，与「无加时局」恒等；
        // Boss 关同口径补偿，消除旧 Boss 不补偿导致的判星放宽）。
        // `[WXG-T-1356 · T-Fix-01]` elapsed 用**未钳位的 remaining** 补 +Σ占秒（保命态
        // `remaining < freeze` 时 `judgeRemaining` 被钳 0 ⇒ 旧式少算真实用时，污染匠人 speed-master）。
        game._clearElapsed = Math.max(0, game._timer.total + game._reviveBonusSec + game._starJudgeBonusSec - remaining + game._freezeTotalSec);
        const { ratio, stars } = computeClearStars(
          judgeRemaining,
          game._timer.total + game._starJudgeBonusSec,
          level.time,
          game._tierThisLevel,
          game.revived,
          level.starTierK, // §3.7 v1.86 单关三档系数（如 boss 关 3★ 必须开 48 槽）
          game._calmMode, // §3.7 v2.23（WXG-T-1270）：从容一局星级硬封顶 1★
        );
        // §3.14 v1.90：`prevStars` 必须在**写星之前**取（下面写星是 `Math.max`，写后就恒 ≥1）。
        const li = game._levelIndex;
        const prevStars = game._starsByLevel[li] ?? 0;
        // `[WXG-T-1231]` 匠人订单被动判定（D-5：只记徽记，⛔ 零发豆）：普通关、非回放沙箱、
        // 进场前已 3★（此刻 `prevStars` 仍为写星前历史星）才判；从容/续时准入门在
        // `evaluateArtisanOrder` 内。判定上下文为**一次性结算量**（非热路径，允许分配）。
        let artisanKind: ArtisanOrderKind | undefined;
        let artisanFirst = false;
        if (game._mode === 'normal' && !game._replaySandbox && prevStars >= 3) {
          const order = artisanOrderForLevel(levelId, level.time, level.starTierK, game._grid.fillableTotal);
          const orderMet = evaluateArtisanOrder(order, {
            mode: game._mode,
            prevStars,
            calmMode: game._calmMode,
            revived: game.revived,
            powerupsUsed: game._powerups.usedCount, // `[WXG-T-1356]` `usedCount` 已含沙漏 ⇒ no-powerup 判定覆盖四型
            trayExpanded: game._tray.expanded,
            clearElapsed: game._clearElapsed,
            maxPlaceCombo: game._maxPlaceCombo,
          });
          if (orderMet) {
            artisanKind = order.kind;
            artisanFirst = game._onArtisanOrderComplete?.(levelId, order.kind) ?? false;
            game._clearArtisanOrderTitle = order.title;
            game._clearArtisanOrderFirst = artisanFirst;
          }
        }
        game._lastStars = stars;
        // 结算发豆：首通/升星按档累进（每档各发一次）/ 复刷走日上限（经济全在 shell+meta，本类只透传）。
        game._clearCoins = game._onClearCoins?.(stars, isBossLevelId(level.id), prevStars) ?? null;
        // `[WXG-T-1191 · TODO-MT-05]` 2× 领豆曝光：钮可见当刻发 1 次 offer（漏斗分母，§3.5）。
        if (game.clearDoubleAvailable) {
          game._emit('iaa:offer', {
            placement: BEADS_AD_PLACEMENTS.clearDoubleCoins,
            levelId,
            coins: game._clearCoins?.coins ?? 0,
          });
        }
        // 通关画面总览：取**历史最好**（重玩不降级，与 `maxUnlockedLevel` 同语义）。
        game._starsByLevel[li] = Math.max(game._starsByLevel[li] ?? 0, stars);
        // `[WXG-T-1291 · v2.26]` 普通关新版 C7「关卡工坊分」：连击落珠分 + 速度奖 +
        // 技艺无瑕奖，乘难度系数 × 进场选档乘区（从容一局另有 0.5 系数）。
        const levelIsBoss = isBossLevelId(level.id);
        const levelTierValue = difficultyOf(level).tier;
        game._lastSettleScore = computeNormalLevelScore({
          runPoints: game._runFlowScore,
          stars,
          ratio,
          powerupsUsed: game._powerups.usedCount,
          expandUsed: game._tray.expanded,
          levelTier: levelTierValue,
          isBoss: levelIsBoss,
          entryTier: game._tierThisLevel,
          calmMode: game._calmMode,
        });
        game._clearDifficultyMul =
          levelDifficultyMultiplier(levelTierValue, levelIsBoss) * clockTierMultiplier(game._tierThisLevel);
        game._clearPanelAgeMs = 0;
        // 每关历史最佳（max 在过关记分处取，⛔ 在存档层；同星账 §8-2 判例）。
        // 无身份槽（`''` = dev 导入草案）不入账，⛔ 不发明 token。
        const settleKey = game._levelKeys[li] ?? '';
        const clearPrevBest = settleKey !== '' ? game._settleBestByUid[settleKey] ?? 0 : 0;
        game._clearScorePrevBest = clearPrevBest;
        game._clearIsNewBest = game._lastSettleScore > clearPrevBest;
        if (
          settleKey !== '' &&
          prevStars === 0 &&
          !game._replaySandbox &&
          game._firstClearByUid[settleKey] === undefined
        ) {
          game._firstClearByUid[settleKey] = {
            elapsedMs: Math.max(0, Math.round(game.elapsedPlayingMs)),
            stars,
            clearedAtMs: Math.max(0, Math.floor(game._clock())),
            beadStyle: game.beadStyle,
            skinId: game.skinId,
            matVariant: game.matVariant,
          };
        }
        if (settleKey !== '') {
          const prevBest = clearPrevBest;
          if (game._lastSettleScore > prevBest) {
            game._settleBestByUid[settleKey] = game._lastSettleScore;
            // 一期只上总榜（ADR-0035 §5.2，2026-12-01）：总分变化才写 1 个 KV。
            const total = settleTotalOf(game._settleBestByUid);
            if (total > 0 && total !== game._lastReportedRankTotal) {
              game._lastReportedRankTotal = total;
              void game._services?.capabilities?.social?.submitRankScore?.(
                'settle-total',
                '',
                total,
              );
            }
          }
          const prevComboBest = game._bestComboByUid[settleKey] ?? 0;
          if (game._maxPlaceCombo > prevComboBest) {
            game._bestComboByUid[settleKey] = game._maxPlaceCombo;
          }
        }
        // `[WXG-T-1180]` t_act 样本通道：只增不改既有键；`elapsedPlayingMs` 比 `T−remaining`
        // 更权威（不含暂停/后台）；`firstClear` 用写星前的 `prevStars`（§3.14 同口径）。
        const clearedPayload: BeadsEvents['level:cleared'] = {
          levelId,
          remaining,
          ratio,
          stars,
          elapsedMs: game.elapsedPlayingMs,
          taps: game.tapsThisLevel,
          actions: game.actionsThisLevel,
          timeTotal: level.time,
          firstClear: prevStars === 0,
          // `[WXG-T-1230]` 只读钩子（只增不改既有键）：峰值 + 档位（心流四阶，与结算小字同源）。
          maxCombo: game._maxPlaceCombo,
          maxComboTier: flowComboTierForStreak(game._maxPlaceCombo),
        };
        // `[WXG-T-1231]` 印章册订阅钩子（WXG-T-1236）：仅达成时携带，未达成零键（零破坏既有监听）。
        if (artisanKind !== undefined) {
          clearedPayload.artisanOrderKind = artisanKind;
          clearedPayload.artisanOrderFirstComplete = artisanFirst;
        }
        game._emit('level:cleared', clearedPayload);
        game._persistProgress();
        game._crashIO.clear(); // D-03（提案 §3）：过关即删，避免残局覆盖下次启动
        // 结算面板开：`ux-spec §4` 要求 LEVEL_CLEAR **等按钮**（下一关 / 去冲刺）。
        game._clearStarsAnnounced = 0;
        // 裁定 1（T-128）+ [WXG-T-1164]：面板**延迟 `CLEAR_PANEL_DELAY_MS`（= `IRON_FINALE_MS`）开**
        // —— 3 段式烫熨演出先行放完再落遮罩。D1 不再直开面板：走 400ms 退化窗
        //（静态暖光晕 + 均匀去缝，随时可点击跳过 ⇒ 无「空等」惩罚）。
        // 进相当帧清选区/锚 ⇒ Focus Dim 与状态环即刻消隐（段1 判据，ux-spec §5）。
        game._tray.deselectAll();
        game._boardSelected = null;
        // `[WXG-T-1482]` 结算分档：仅普通关首次达成 3★ 播完整三阶段（熨斗 + 3 组烟花）；其余走缩减版。
        game._fx.startWave(game._mode === 'normal' && stars === 3 && prevStars < 3);
        game._clearPanelPending = true;
      },
      onUpdate: (game, dt) => {
        game._stepLevelClear(dt);
      },
    })
    .addState('game-over', {
      onEnter: (game) => {
        game._failConfirming = false;
        // `[WXG-T-1190]` 每日超时独占分支（spec §3.4）：只播 `sfx_timeup` + warning 触觉，
        // ⛔ `level:failed`（LV-04 截尾样本零污染）、不清崩溃快照（普通关残局归普通关）。
        if (game._mode === 'daily') {
          game._sfx(AUDIO_CLIP_TIMEUP);
          game._emit('haptic:trigger', { kind: 'warning' });
          return;
        }
        const levelId = game._mode === 'sprint' ? 'sprint' : levelIdOf(game._levels[game._levelIndex]!);
        // §3.5 v2.23（从容一局连败记账，WXG-T-1270）：仅普通模式、非回放沙箱；同关递增、异关重置。
        // `currentKey` = `levelIdOf`（关表稳定身份，与 `_levelKeys` 镜像同源；纯内存不入存档）。
        if (game._mode === 'normal' && !game._replaySandbox) {
          if (game._failStreakLevelKey === levelId) game._failStreakCount += 1;
          else {
            game._failStreakLevelKey = levelId;
            game._failStreakCount = 1;
          }
        }
        // `[WXG-T-1180]` 失败 = 截尾样本（校准要用）；sprint 无常规关表 ⇒ timeTotal 回 0。
        game._emit('level:failed', {
          levelId,
          elapsedMs: game.elapsedPlayingMs,
          taps: game.tapsThisLevel,
          actions: game.actionsThisLevel,
          timeTotal: game._levels[game._levelIndex]?.time ?? 0,
        });
        // `[WXG-T-1349 · spec §3.5]` 失败归因埋点（与 `level:failed` 同 choke point）：
        // 现行唯一转相入口 = 计时归零 ⇒ `timeout`（弃局/回菜单腿不走本态，不入本漏斗）。
        // 字段均扁平基元，经 `AnalyticsFeature` 透传 `AnalyticsPort`。
        game._emit('level_fail_reason', {
          reason: 'timeout',
          mode: game._mode,
          levelId,
          remainingUnplaced: game._unplacedTotal(),
          trayHolding: game._tray.holdingCount,
          trayFull: game._tray.freeCount === 0,
        });
        if (game._mode === 'sprint') {
          game._recordSprintEnd(); // 先结算（NEW BEST 与写盘），再开面板（§8-11 的显示依据）
          game._sprintSettle.open();
        }
        // `[WXG-T-1222]` 包 3：普通局失败 ⇒ fail 弹窗 Q 弹时钟起跳（daily 早退无弹窗；
        // `reduceMotion` ⇒ 时长 0 直通，见 `_openFailModal`）。
        if (game._mode === 'normal') game._openFailModal();
        game._crashIO.clear(); // D-03（提案 §3）：失败即删
        // [WXG-T-1171 · AV-05] 失败面板抽屉音退出播放（面板/结算流程逐字不动）。
      },
    })
    .addState('finish', {
      onEnter: (game) => {
        game._failConfirming = false;
        game._failModal.reset();
        game._finishRowsAnnounced = 0;
        // [WXG-T-1164] 离开 `level-clear` 即弃烫熨通道（含 `ironFused` 定型位）⇒
        // 通关画面盘底回到常规态（金样 finish 帧零漂移；旧契约波浪在此早已归零）。
        game._fx.cancelWave();
        game._finishPanel.open();
        // [WXG-T-1171 · AV-05] 通关画面抽屉音退出播放（逐关星"叮"在 `_stepFinish` 照常）。
      },
      onUpdate: (game, dt) => {
        game._stepFinish(dt);
      },
    });

  return machine;
}
