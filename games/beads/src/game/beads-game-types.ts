/**
 * BeadsGame 公共契约类型 —— 事件表 + 构造选项。
 *
 * 从 `beads-game.ts` 抽出：这两个是**对外契约**——`BeadsEvents` 是框架总线的事件表
 * （systems-index §4），`BeadsGameOptions` 是构造选项（`beads-shell.ts` / 测试消费）。
 * 与编排实现分文件，让只依赖类型的消费方不必拉整个游戏类。
 *
 * ⚠️ 内部实现类型（如解环器归位队列 `SolverFxQueue`）**不**在此——它们与留在
 * `beads-game.ts` 的玩法方法（`_armSolverFx` / `_stepSolverFx` / `_solveMisplaced`）
 * 同处，拆开反而割裂内聚（且 `SolverFxQueue` 是 knowledge/lessons/criteria.md 的判例锚点）。
 */

import type { AllPowerupType, PowerupLevel, PowerupLoadout, PowerupType } from '../config/tuning/gameplay-powerups.js';
import type { BeadsTuning, StageParams } from '../config/tuning/gameplay-scoring.js';

import type { BeadsLevelRaw } from '../config/levels.js';
import type { GameMode } from './state.js';
import type { ClearCoinGrant } from './meta-state.js';
import type { ArtisanOrderKind } from '../systems/clear-panel.js';
import type { TutorialFlagKey, TutorialFlags } from '../systems/tutorial-director.js';
import type { BeadsPalette } from '../view/palette.js';
import type { HapticKind } from '@wxgame/framework';

/**
 * 可录制的公开玩法命令（`bot-replay §2.3.1` 的 `BotCommand['type']`）。
 * 与 `src/bot/types.ts` 的同名联合**逐字一致**；分开声明是为了让 `BeadsGame`
 * 不 import `bot/**`（ADR-0038 DEC-1），由 S5 的字面量单测锁死两处同步。
 */
export type ReplayCommandType =
    | 'selectBoardBead'
    | 'retrieveSelectedGroup'
    | 'selectTraySlot'
    | 'tapGridCell'
    | 'usePowerup'
    | 'expandTray';

export type ReplayCommandArgs = Readonly<Record<string, number | string>>;

/** Events emitted on the framework bus — systems-index §4 (v1.22 event table). */
export interface BeadsEvents extends Record<string, unknown> {
    'tray:spawned': { slot: number; colorIdx: number };
    /**
     * v1.27 payload 变更（WXG-T-158 用户裁定②）：同色全组选中——`slot` = 被点槽、
     * `count` = 组珠数（与 `board:selected.count` 对称）；整组取消零事件。
     */
    'tray:selected': { slot: number; colorIdx: number; count: number };
    /** v1.22 新增：错位珠选中（选择锚置 `board`，与 `tray:selected` 互斥对称）。 */
    'board:selected': { row: number; col: number; colorIdx: number; count: number;
      /** [WXG-T-1188] 已抬起组内换锚（`stillRaised`）⇒ true，选音不重播（整组只发一次）。 */
      reanchor?: boolean };
    /** v1.22 新增：取回入槽（S3/S4 同帧原子，不计分不断连）。 */
    'tray:stored': { slot: number; colorIdx: number; fromRow: number; fromCol: number };
    /** v1.22 payload 变更：`slot` 改可选（托盘路径必带；解环器路径不带，E4）。 */
    'bead:placed': { row: number; col: number; colorIdx: number; slot?: number };
    'bead:rejected': { row: number; col: number; colorIdx: number };
    'tray:full': Record<string, never>;
    'tray:expanded': Record<string, never>;
    /** v1.95（WXG-T-431）：`trayRestore` 附带被清空的托盘槽号（S4 执行托盘写入的表现信号）。 */
    'powerup:used': {
      type: string;
      affectedCells: readonly { row: number; col: number }[];
      traySlots?: readonly number[];
      /** `[WXG-T-1358 · spec §2.3]` 本次施放实际等级（仅显式传等级或玩家等级 > 1 时携带；旧形状兼容）。 */
      effectiveLevel?: PowerupLevel;
    };
    /**
     * `[WXG-T-1356 · spec §2.4-1]` 定格沙漏生效（I-3）：`durationSec` = 本段冻结总时长
     * （`hourglassFreezeSeconds(level.time)`），`remainingSec` = 生效当刻剩余，
     * `source` = 库存消耗腿 / 豆子购买腿。
     */
    'hourglass:activated': { durationSec: number; remainingSec: number; source: 'inventory' | 'purchase' };
    /** `[WXG-T-1356]` 解冻预警（冻结进入 ≤`HOURGLASS_THAW_WARN_S` 当段只发一次）。 */
    'hourglass:thaw-warn': { remainingSec: number };
    /** `[WXG-T-1356]` 库存化道具生效埋点（analytics-feature 透传 `powerup_inventory_used`）。 */
    'powerup_inventory_used': { type: AllPowerupType; levelId: string; mode: GameMode; source: 'inventory' | 'purchase' };
    'timer:tick': { remaining: number };
    'timer:urgent': { remaining: number };
    /** Boss 关单色全部归位奖励加时（P2 · T8）。 */
    'timer:bonus': { seconds: number; reason: 'color-clear' | 'combo-bonus'; colorIdx: number; remaining: number };
    /**
     * `[WXG-T-1291 · spec §3.5-7]` 通用 `+Xs` 飞钟到达闹钟帧（清色奖秒 / 心流连击加时共用）：
     * 真采样 `sfx_time_bonus` + `light` 触觉同帧派发；`timer:bonus` 仍在到账帧广播（时序不变）。
     */
    'timer:bonus-arrived': Record<string, never>;
    /**
     * `[WXG-T-1291 · spec §3.5-7]` 结算面板揭晓且刷新本关最高分（`clearIsNewBest === true`）：
     * 真采样 `sfx_new_best` + `success` 触觉同帧派发。
     */
    'clear:new-best': Record<string, never>;
    /**
     * `[WXG-T-1180 / TODO-LV-04]` 只增不改既有键：后五字段 = t_act 校准样本通道
     *（`elapsedMs` = 有效对局毫秒不含暂停/后台；`firstClear` = 写星前 `prevStars === 0`）。
     * `[WXG-T-1230]` 末尾增量追加只读钩子两键：`maxCombo` = 本局最高归位连击峰值、
     * `maxComboTier` = `flowComboTierForStreak(maxCombo)`（心流四阶，与结算连击小字同源；
     * `[WXG-T-1317]` 逐颗计数改阈值后与冲刺 `tierForStreak` 脱钩，阶段 3 印章册 / 备料单订阅契约不变）。
     */
    'level:cleared': {
        levelId: string; remaining: number; ratio: number; stars: number;
        elapsedMs: number; taps: number; actions: number; timeTotal: number; firstClear: boolean;
        maxCombo: number; maxComboTier: number;
        /**
         * `[WXG-T-1231]` 只增不改既有键的只读钩子（阶段 3 印章册 `WXG-T-1236` 订阅契约）：
         * 仅当本次普通关通关**达成**匠人订单时携带（首通/复达都带 `artisanOrderKind`，
         * `artisanOrderFirstComplete` = 是否首次落账）；未达成 / 非普通关恒 `undefined`。
         */
        artisanOrderKind?: ArtisanOrderKind;
        artisanOrderFirstComplete?: boolean;
    };
    /** `[WXG-T-1180]` 失败 = 截尾样本（无 firstClear），四字段同 cleared 口径。 */
    'level:failed': { levelId: string; elapsedMs: number; taps: number; actions: number; timeTotal: number };
    'game:paused': Record<string, never>;
    'game:resumed': Record<string, never>;
    'combo:up': { streak: number; multiplier: number; tier: number };
    'combo:break': { reason: 'wrong' | 'timeout' };
    'sprint:stage': { stageIndex: number; nextParams: StageParams };
    'sprint:ended': { score: number; bestStage: number; settleScore: number };
    /** §4 meta 事件（systems-index v1.28）：震动开关切换（局外不带 levelId）。 */
    'settings:vibrate': { on: boolean };
    /**
     * 触觉反馈请求（WXG-T-403）：game 侧**纯意图上报**，由 shell 订阅 gated by
     * `vibrateOn` setting 再调 `services.haptic?.()`。kind 映射：
     * light=放珠、medium=连击、heavy=碰撞、success=过关、warning=失败。
     */
    'haptic:trigger': { kind: HapticKind };
}

/** `[WXG-T-1360]` 结算渐进扩展只读载荷（壳层在 `level-clear` 投影，游戏侧只抄）。 */
export interface ClearProgressiveMeta {
    readonly apprenticeUnlockLine: string;
    readonly nextTeaserLine: string;
    readonly skinsShortcutVisible: boolean;
    readonly postcardShareVisible: boolean;
}

export interface BeadsGameOptions {
    /** [WXG-T-1186] 可注入墙钟（首通纪念时间戳）；缺省 Date.now。 */
    readonly clock?: () => number;
    /**
     * **回放影子沙箱**（EP15-S3 / ADR-0038 DEC-2，缺省 false）：开启后
     * 存档 / 钱包 / 体力 / 发豆 / 崩溃快照不产生外部副作用，道具走「已授权」通道
     * （`PowerupSystem.requestAuthorized`），RNG 由调用方注入 `createRngFromState`。
     */
    readonly replaySandbox?: boolean;
    /**
     * 公开玩法命令**成功后**的录制钩子（EP15-S3 / `bot-replay §2.3.2`）：
     * 载荷 = 命令类型 + 参数 + 有效对局毫秒（不含暂停）。`BeadsGame` 只上报，
     * ⛔ 不依赖 `replay/**`；`expandTray` / `usePowerup` 同样上报。
     */
    readonly onCommandApplied?: (type: ReplayCommandType, args: ReplayCommandArgs, elapsedMs: number) => void;
    /**
     * EP15-S4：结算面板「回放」钮是否出现 —— 由壳层判定（录像存在且防呆通过）。
     * 缺省 = 不显示；⛔ `BeadsGame` 不持录像真源。
     */
    readonly isReplayAvailable?: () => boolean;
    /** EP15-S4：结算面板「回放」钮被点击（壳层负责进回放页；缺省 = 零事件）。 */
    readonly onReplayRequest?: () => void;
    /** Gameplay tuning. Defaults to {@link DEFAULT_TUNING}. */
    readonly tuning?: BeadsTuning;
    /** Colour palette. Defaults to {@link DEFAULT_PALETTE}. */
    readonly palette?: BeadsPalette;
    /** Level table. Defaults to the shipped 8 levels. */
    readonly levels?: readonly BeadsLevelRaw[];
    /** Save key; overridable so tests get isolated storage. */
    readonly saveKey?: string;
    /**
     * Sprint run length override (C1): legal [90, 120], anything else is
     * rejected at BOOT and falls back to `SPRINT_TIME_DEFAULT`.
     */
    readonly sprintTime?: number;
    /**
     * **测试专用**：跳过 BOOT 期错位装配（levels-spec v1.2 §2.1）。生产路径恒装配；
     * 单测用空盘夹具自由构造场景时置 true。场景需要错位珠时用 grid.setBead /
     * applyMisplacedToGrid 显式装配。
     */
    readonly noBootAssembly?: boolean;
    /**
     * `[WXG-T-1081]` **测试专用**：把计时起跑闸预置为开（缺省 false = 生产语义）。
     *
     * 生产口径 = 进关后要等玩家第一次有效选中才开始走秒；但绝大多数测试靠推进帧去等超时 / 等结算，
     * 闸门关着会让 `while (phase === 'playing')` 永不结束。夹具据此默认打开，闸门测试显式关掉。
     */
    readonly armClockOnStart?: boolean;
    /**
     * 暂停面板「回主菜单」次钮回调（WXG-T-164 批0，pause-settings v1.3 §8-11）：
     * 玩法层不知道 shell/菜单存在，只上报意图；缺省（无 shell）时按钮无副作用。
     */
    readonly onMenuRequest?: () => void;
    /**
     * [WXG-T-1187] 通关页「炫耀」钮回调（壳层注入 ⇒ 走动态海报导出管线）；
     * 缺省（无 shell 的独立 `BeadsGame` / 既有单测）⇒ 仍走 `fireShare` 静态分享，行为逐字不变。
     */
    readonly onShareRequest?: () => void;
    /**
     * 新局开局体力闸门（WXG-T-164，systems-index §3.14）：普通局 retry/restart 前调用，
     * 返回 true=已扣心放行、false=0 心被拒（转而触发 {@link onStaminaRefill} 广告加心再重试）。
     * 缺省（无 shell 的独立 BeadsGame）→ 不设闸门，retry/restart 恒放行（保后向兼容，既有单测不变）。
     */
    readonly canStartRun?: () => boolean;
    /**
     * 广告加心发奖回调（§3.11 第二 live 位 / §3.14 v1.80）：0 心重试被拒后看完广告调用，
     * 由 shell 执行 `meta.grantAdHearts()`（固定 +`HEART_AD_GAIN`）；缺省则不接广告（被拒即无副作用）。
     */
    readonly onStaminaRefill?: () => void;
    /**
     * 道具超限**豆子购买**闸门（§3.6 v1.80 / §3.14 唯一豆子出口）：免费次数用尽后再点该卡时调用，
     * 返回 true = 已扣豆、放行（由 shell 经 `MetaState.spendCoins` 完成）；false = 豆子不足/未接。
     * 缺省（无 shell 的独立 `BeadsGame`）⇒ 超限仍只是占位轻提示（后向兼容，既有单测不变）。
     */
    readonly onPowerupPurchase?: (type: PowerupType) => boolean;
    /**
     * `[WXG-T-1356 · spec §2.4-1]` 库存消耗腿（四型通用，含沙漏）：返回 `true` =
     * 已扣一件（shell 经 `MetaState.consumePowerup`）；`false` / 未注入 ⇒ 回落购买腿。
     */
    readonly onConsumePowerupInventory?: (type: AllPowerupType) => boolean;
    /**
     * `[WXG-T-1356]` 定格沙漏豆子购买腿（100 豆，§3.6 v2.37）：不动老三件的
     * {@link BeadsGameOptions.onPowerupPurchase} 签名（既有壳零改造）。
     */
    readonly onHourglassPurchase?: () => boolean;
    /**
     * `[WXG-T-1361 · B3=A]` 4 型道具库存读数腿（壳层返回 `meta.powerupInventory`；
     * 注入后快照 `powerupInventoryMode = true`）。
     */
    readonly getPowerupInventory?: () => Readonly<Record<AllPowerupType, number>>;
    /**
     * `[WXG-T-1361 · B3=A]` 4 槽沙漏开关（默认 `false` 保 3 槽金样零漂移）。
     */
    readonly hourglassSlotEnabled?: boolean;
    /** 道具两步瞄准引导开关（默认 `false` 保旧单测兼容；壳层随 4 槽开启）。 */
    readonly powerupAimingEnabled?: boolean;
    /** `[2026-12-30 用户拍板 A]` 局内 4 选 3 携带槽初始值（缺省老三件）。 */
    readonly activePowerupSlots?: PowerupLoadout;
    /**
     * `[WXG-T-1262]` 购买确认弹窗**余额读数**腿（`powerups-v2 §2.6`「面板须显示单价与余额」）：
     * shell 返回 `MetaState.coins`；缺省（无 shell）⇒ 投影 0（面板不印余额行）。
     */
    readonly getPowerupBalance?: () => number;
    /**
     * **免费腿用掉即落档**（§3.6 v1.95「必须入档」；WXG-T-431）：`usePowerup` 走
     * 免费腿成功后调用，载荷 = 全量耗尽标志（shell 写回 `BeadsMeta` 三布尔）。
     * 缺省（无 shell 的独立 `BeadsGame` / 测试 harness）⇒ 不落档（后向兼容）。
     */
    readonly onPowerupFreeSpent?: (depleted: Readonly<Record<PowerupType, boolean>>) => void;
    /**
     * `[WXG-T-1428 · spec §3.1]` Layer A 强引导 4 布尔读面（shell 返回 `meta.tutorialFlags`；
     * 缺省 ⇒ 缺省全 `false` 且强引导整层关闭 = 无存档宿主 / 直接构游戏单测零受扰）。
     */
    readonly getTutorialFlags?: () => TutorialFlags;
    /**
     * `[WXG-T-1428 · spec §3.1]` Layer A 强引导 4 布尔写档（shell 转 `meta.setTutorialFlag`；
     * 只在整场完成后调用，步态只存内存）。与 `getTutorialFlags` 同注入才启用强引导。
     */
    readonly onTutorialFlag?: (flag: TutorialFlagKey, value: boolean) => void;
    /**
     * **结算按星发豆**（§3.14 v1.81「通关首通」获取源；用户 2026-10-26 拍板）：
     * `level-clear` 相位算定星级后调用，由 shell 转给 `MetaState.grantClearCoins`。
     *
     * - `prevStars` = **写星之前**该关历史最高星（由 `BeadsGame` 在写星的 `Math.max` 之前取）；
     *   语义 = 「首通奖励**每档各发一次**」：`stars > prevStars` ⇒ 补发差额（直接 3★ 首通 = 三档一起发）；
     * - 返回值金额直接上结算面板（`clearCoins`）；`reason` 仍随授权件产出，但面板已于 T-509 精简掉原因句；⛔ 前端不自己算；
     * - 缺省（无 shell 的独立 `BeadsGame`）⇒ 不发豆、面板不显示该行（后向兼容）。
     */
    readonly onClearCoins?: (stars: number, isBoss: boolean, prevStars: number) => ClearCoinGrant | undefined;
    /**
     * `[WXG-T-1231]` 匠人徽记落账回调（D-5：只记 `MetaState.artisanOrderUids`，⛔ 零发豆）。
     * `level-clear` 普通关分支达成订单时调用；返回 `true` = **首次**达成（结算木牌文案分档）。
     * 缺省（无 shell 的独立 `BeadsGame` / 既有单测）⇒ 恒 `false` = 展示为复达（后向兼容）。
     */
    readonly onArtisanOrderComplete?: (levelId: string, kind: ArtisanOrderKind) => boolean;
    /**
     * `[WXG-T-1190 · TODO-MT-04]` 每日挑战通关回调（spec §3.4）：`level-clear` 的
     * `daily` 独占分支调用。`dateKey` = 开局日期快照；shell 侧走
     * `MetaState.recordDailyClear` 落账 + 当日新高时 `submitRankScore('daily', ...)`。
     * 缺省（无 shell）⇒ 不发豆、面板不显示奖励行（后向兼容）。
     */
    readonly onDailyClear?: (dateKey: string, settleScore: number, stars: number) => ClearCoinGrant | null | undefined;
    /**
     * `[WXG-T-1335 P3-C4]` 禅意通关轻量回调（spec §3.4）：`level-clear` 的 `zen` 独占分支且
     * 非回放沙箱时调用（壳层据此推进 `zen_clear` 备料单事件 + 印章评估）。
     * ⛔ 不发豆 / 不写档 / 零 `level:cleared`（守 K-1189 zen 零污染）；缺省（无 shell）⇒ 不调。
     */
    readonly onZenClear?: () => void;
    /**
     * 广告加心是否还可用（§3.14 **v1.99** 闸门 = **只剩日限**；旧「满心闸门」已废 —— 加心可突破
     * 上限）：`false` ⇒ 不拉起 `stamina-refill` 位（避免「看完广告什么都没加」）。
     * 缺省 = 不设门（后向兼容）。
     */
    readonly canWatchStaminaAd?: () => boolean;
    /**
     * `[WXG-T-1191 · TODO-MT-05]` 过关 2× 领豆日限门（§3.11 v2.16，真源 =
     * `MetaState.canWatchDoubleCoinAd`）：`false` ⇒ 结算面板不露 2× 钮。缺省 = 不设门。
     */
    readonly canWatchDoubleCoinAd?: () => boolean;
    /**
     * `[WXG-T-1191]` 2× 领豆发奖腿：看完激励视频后由 shell 执行
     * `MetaState.grantDoubleClearCoins(extra)`（扣次 + 加豆 + 落盘，⛔ 不计复刷账）。
     * 返回 true = 已发豆；false = 日限竞态被拒 ⇒ 面板不置翻倍态。
     */
    readonly onDoubleClearCoins?: (extraCoins: number) => boolean;
    /**
     * `[WXG-T-1191]` 任意激励视频**看完发奖**通知（壳层据此重置插屏冷却
     * `InterstitialPacer.recordRewardedAd`）。缺省 = 无壳（后向兼容）。
     */
    readonly onAdRewardedAny?: () => void;
    /**
     * `[WXG-T-1191]` 普通关结算「下一关 / 通关」推进完成后的自然断点钩子（壳层在此
     * 非阻塞评估插屏，spec §3.5.3）。仅 `_advanceAfterClear` 推进腿触发。
     */
    readonly onAfterClearAdvance?: () => void;
    /**
     * **跨章推进闸门**（WXG-T-345 · S-4；ADR-0034 §6 S-4 行 / M-15）。普通局过关推进解锁位时，
     * 若下一关与当前关**不在同一大关**，本回调决定解锁位能否越过章界：
     * `false` ⇒ 解锁位停在当前关（= 本章末关），星账照写（关卡已通是事实）。
     * 缺省（无 shell 的独立 `BeadsGame`）⇒ 不设闸门，行为逐字不变（后向兼容）。
     *
     * ⚠ 两层分家（DEC-8 / `meta-ui §2.7`）：本回调只决定「推进位能否跨章界」，**不参与**门票归约
     * 本身（归约 = `systems/arc-ticket.ts` 纯函数，输入不含章 id）；门票也只在**跳章那一刻**
     * 作为放行依据（I7 棘轮：已得入口不因后续内容变更回收）。
     */
    readonly canAdvanceAcrossArc?: (fromIndex: number, toIndex: number) => boolean;
    /**
     * **皮肤买断拥有态**（WXG-T-363 · `systems-index §3.7` v1.83「外观 = 金币买断」）：
     * 真源 = `MetaState.ownsSkin`，由 shell 下传。穿肤的两条腿（暂停面板换肤循环的循环域、
     * 装扮馆 `wearSkin` 定向穿档）只在这条腿上读拥有态 ⇒ ⛔ 存在第二套拥有态真源。
     * 缺省（无 shell / 无经济层的独立 `BeadsGame`）⇒ **不设门**，行为逐字不变（后向兼容）。
     */
    readonly ownsSkin?: (skinId: string) => boolean;
    /**
     * `[WXG-T-1357]` 光效主题买断拥有态：真源 = `MetaState.ownsVfxTheme`，由 shell 下传；
     * 缺省（无经济层的独立 `BeadsGame`）⇒ **不设门**，行为逐字不变（同 `ownsSkin` 判例）。
     */
    readonly ownsVfxTheme?: (vfxThemeId: string) => boolean;
    /**
     * `[WXG-T-1360]` 结算面板「去装扮」快捷钮回调（壳层负责打开装扮馆 overlay；缺省 = 零事件）。
     */
    readonly onOpenSkinsFromClear?: () => void;
    /**
     * `[WXG-T-1360]` 结算面板「寄明信片」分享钮回调（壳层走纪念卡海报导出 + 分享；缺省 = 零事件）。
     */
    readonly onShareClearPostcard?: () => void;
    /** Optional hook invoked after player save mutations persist locally (used for cloud sync). */
    readonly onSaveWritten?: () => void;
}
