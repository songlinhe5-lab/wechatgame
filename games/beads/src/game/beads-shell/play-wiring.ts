/**
 * PlayWiring — 对局侧构造装配（`[WXG-T-1409]` Wave F5b 剥离自 beads-shell.ts 构造区）：
 * 拥有态 resolver 装配 + `BeadsGame` 选项对象（原 L557–680）+ `MenuProjection` / `UiRoot`
 * 构造配置与道具免费额度注入（原 L681–712）。装配器只返回对象 / 执行注入，
 * `this.play = new BeadsGame(...)` 等字段赋值留宿主（spec §3.3.3）。
 * 本模块 ⛔ 反引宿主、⛔ 同级 runtime 互引（仅 `import type`）。pure-refactor：零行为变化。
 */

import type { GameServices } from '@wxgame/framework';
import { STAMINA_START_COST } from '../../config/tuning/menu-meta.js';
import { POWERUP_BUY_PRICE_HOURGLASS, type AllPowerupType, type PowerupType } from '../../config/tuning/gameplay-powerups.js';
import { arcIndexOfLevel, type MenuProjection, type MenuProjectionOptions } from '../beads-game/menu-projection.js';
import type { InterstitialPacer } from '../beads-game/effects-dispatch.js';
import type { BeadsGame, BeadsGameOptions } from '../beads-game.js';
import { setSkinOwnedResolver, setTableMatOwnedResolver, setVfxThemeOwnedResolver } from '../../ui/meta-binding.js';
import { replayEntryState } from '../../replay/view-model.js';
import type { ReplayRecorder } from '../../replay/recorder.js';
import type { ReplayCoordinator } from './replay-coordinator.js';
import type { GalleryDailyCoordinator } from './gallery-daily-coordinator.js';
import { type MetaState, type ShopCatController } from '../meta-state.js';
import type { BeadsCloudSyncController } from '../cloud-sync.js';
import type { BeadsLevelRaw } from '../../config/data-contract.js';
import { defaultPowerupInventory } from '../../systems/powerup-inventory.js';
import { NO_TUTORIAL_FLAGS } from '../../systems/tutorial-director.js';
import type { BeadsPalette } from '../../view/palette.js';
import type { UiHost, UiDebugState, UiToastState } from '../../ui/ui-host.js';
import type { ShellPerfProbe } from '../../diagnostics/shell-perf-probe.js';
import type { PhaseRouteBinder } from '../../ui/phase-route-binder.js';
import type { BeadsShellViewData } from './view-data.js';

/** `[WXG-T-1361 · T-Fix-02]` 模块级冻结空库存兜底（热路径零分配）。 */
const EMPTY_POWERUP_INVENTORY = Object.freeze(defaultPowerupInventory());

/** 宿主壳成员的最小窄接口（`BeadsShell` 经单点擦除结构实现，spec §3.3.1）。 */
export interface PlayWiringTarget {
    play: BeadsGame; meta?: MetaState; _services?: GameServices;
    _replay: ReplayRecorder; _replayCoord: ReplayCoordinator; _galleryDaily: GalleryDailyCoordinator;
    _proj: MenuProjection; _clock: () => number; _wallBaseLevels: readonly BeadsLevelRaw[];
    _progressiveUnlock: boolean; _hourglassSlotEnabled: boolean; _viewData: BeadsShellViewData;
    readonly _pacer: InterstitialPacer; readonly _debugInfiniteStamina: boolean; readonly _debugUnlockAll: boolean;
    _cloudSync: BeadsCloudSyncController | null; _catCtrl: ShopCatController | null;
    _uiDebug: UiDebugState; _perfProbe: ShellPerfProbe | null; _phase: PhaseRouteBinder;
    showMenu(): void; _readToastState(): UiToastState; _shareClearPostcard(): void; _evaluateAndUnlockStamps(): void;
    _shouldChargeStartStamina(levelIndex: number): boolean; _tryApprenticeTeaBreak(levelIndex: number): void;
    _maybeTriggerNaturalBreakInterstitial(trigger: string): void; _buyPowerup(type: PowerupType): boolean;
}

/** 装配需要的宿主注入选项（结构 = `BeadsShellOptions` 的 play 相关子集）。 */
export interface PlayShellOptions { readonly palette?: BeadsPalette; readonly play?: BeadsGameOptions; }

/** 原构造 L557–680：拥有态 resolver 装配 + `BeadsGame` 选项对象（宿主侧 `new BeadsGame(...)`）。 */
export function buildPlayGameOptions(w: PlayWiringTarget, options: PlayShellOptions): BeadsGameOptions {
    // `[WXG-T-363]` 拥有态单源（惰性读 `w.meta`，`init()` 前 / 无 meta 的宿主 ⇒ 不设门）：
    // 卡面标签与穿/循两道门读**同一条腿** ⇒ ⛔ 出现「显示解锁价、点击却白穿」的不一致。
    const ownsSkin = (skinId: string): boolean => w.meta?.ownsSkin(skinId) ?? true;
    const ownsBeadStyle = (styleId: string): boolean => w.meta?.ownsBeadStyle(styleId) ?? true;
    const ownsVfxTheme = (vfxThemeId: string): boolean => w.meta?.ownsVfxTheme(vfxThemeId) ?? true;
    setSkinOwnedResolver(ownsBeadStyle);
    setTableMatOwnedResolver(ownsSkin);
    setVfxThemeOwnedResolver(ownsVfxTheme);
    return {
        // EP12-S8：shell 级 palette 选项真正下传 play（此前只作用于菜单侧的独立副本，
        // 与 play 各持一份；收编单源后默认肤 tokens = DEFAULT_PALETTE，缺省行为不变）。
        ...(options.palette !== undefined ? { palette: options.palette } : {}),
        ...(options.play ?? {}),
        clock: w._clock,
        // EP15-S3：公开命令成功后入录（录制器自驱相位起止，见 `_replay.tick`）。
        // [WXG-T-1189] 禅意局命令零入录（不覆盖普通关 lastRecording，spec §3.1）。
        // [WXG-T-1190] 每日局同早退（spec §3.4：零回放污染，判例同 zen）。
        onCommandApplied: (type, args, elapsedMs) => {
            if (w.play.mode === 'zen' || w.play.mode === 'daily') return;
            w._replay.record(elapsedMs, type, args);
        },
        // EP15-S4：结算面板「回放」钮 —— 显隐与点击都归壳（游戏侧零录像真源）。
        isReplayAvailable: () => {
            const rec = w._replay.lastRecording;
            return rec !== null && replayEntryState(rec, w._wallBaseLevels).available;
        },
        onReplayRequest: () => w._replayCoord.enter('own-last'),
        // 暂停面板「回主菜单」次钮 → 切到菜单（真机反馈裁定：弃本局棋盘——下次「开始游戏」= 全新开当前关）。
        onMenuRequest: () => w.showMenu(),
        // [WXG-T-1187] 通关页「炫耀」→ 动态海报导出管线（越界回退 fireShare 在壳内裁决）。
        onShareRequest: () => w._galleryDaily.shareFinishPoster(),
        // 新局开局体力闸门（§3.14）：retry/restart 前扣 1 心；0 心返回 false（play 转广告加心位）。
        // `[2026-12-25]` 用户令取消 L01–L03 免扣 ⇒ 所有关开局恒扣 1 心；A00 低体力一次性茶歇保留。
        canStartRun: () => {
            if (w._debugInfiniteStamina) return true;
            const m = w.meta;
            if (!m) return true;
            const lv = w.play.levelIndex;
            if (!w._shouldChargeStartStamina(lv)) return true;
            w._tryApprenticeTeaBreak(lv);
            return m.spendStamina(STAMINA_START_COST);
        },
        // 广告加心发奖（§3.11 第二 live 位；§3.14 v1.99 固定 HEART_AD_GAIN，可突破上限）。
        onStaminaRefill: () => w.meta?.grantAdHearts(),
        // §3.14 v1.99 闸门 = 仅日限（满心也可看）：不可加心时不拉广告。
        canWatchStaminaAd: () => w.meta?.canWatchHeartAd ?? false,
        // `[WXG-T-1191 · TODO-MT-05]` 结算 2× 领豆（spec §3.3）：日限闸门 + 发豆腿（走
        // `grantDoubleClearCoins`，⛔ 不计复刷日上限）。无 meta ⇒ 闸门关死（无假入口）。
        canWatchDoubleCoinAd: () => w.meta?.canWatchDoubleCoinAd ?? false,
        onDoubleClearCoins: (extra) => w.meta?.grantDoubleClearCoins(extra) ?? false,
        // 任意激励看完发奖 ⇒ 重置插屏冷却（§3.11 v2.16 协同注；play 侧四腿统一回调）。
        onAdRewardedAny: () => {
            w._pacer.recordRewardedAd();
        },
        // 结算推进腿（下一关/通关）后的自然断点评估（非阻断，§3.5.3）。
        onAfterClearAdvance: () => {
            w._maybeTriggerNaturalBreakInterstitial('after-clear');
        },
        // §3.6 v1.80 唯一豆子出口：道具超限购买的扣款腿（限额由 play 侧 PowerupSystem 判）。
        onPowerupPurchase: (type) => w._buyPowerup(type),
        // `[WXG-T-1262]` 余额读数腿（powerups-v2 §2.6：面板须显示单价与余额）。
        getPowerupBalance: () => w.meta?.coins ?? 0,
        ...(w._hourglassSlotEnabled
            ? {
                hourglassSlotEnabled: true,
                powerupAimingEnabled: true,
                activePowerupSlots: w.meta?.activePowerupSlots,
                onConsumePowerupInventory: (type) => w.meta?.consumePowerup(type) ?? false,
                onHourglassPurchase: () => w.meta?.spendCoins(POWERUP_BUY_PRICE_HOURGLASS) ?? false,
                getPowerupInventory: () =>
                    (w.meta?.saveManager.data.powerupInventory as Readonly<Record<AllPowerupType, number>> | undefined)
                    ?? EMPTY_POWERUP_INVENTORY,
            }
            : {}),
        // §3.6 v1.95：免费腿用掉即落档（账号级永久每型 1 次；载荷 = 全量耗尽标 志）。
        onPowerupFreeSpent: (depleted) =>
            w.meta?.setPowerupFreeUsed({
                window: depleted.windowRestore,
                random: depleted.randomRestore,
                tray: depleted.trayRestore,
            }),
        // `[WXG-T-1428 · spec §3.1]` Layer A 强引导 4 布尔读写（shell 存档上档；缺 meta ⇒ 缺省全 false）。
        getTutorialFlags: () => w.meta?.tutorialFlags ?? NO_TUTORIAL_FLAGS,
        onTutorialFlag: (flag, value) => {
            w.meta?.setTutorialFlag(flag, value);
        },
        // `[WXG-T-345]` S-4：跨章推进闸门（门票只在章界那一刻参与解锁位推进；I7 棘轮）。
        canAdvanceAcrossArc: (fromIndex, toIndex) => w._proj.canAdvanceAcrossArc(fromIndex, toIndex),
        // `[WXG-T-363]` 买断门：暂停面板换肤循环与装扮馆 `wearSkin` 共用此腿（§3.7 v1.83）。
        ownsSkin,
        ownsVfxTheme,
        // §3.14 v1.81 结算按星发豆（用户 2026-10-26 拍板）：首通按星级一次性（普通 20/30/40、
        // Boss 40/60/80）；复刷普通 5 / Boss 10，跨日上限 45 后降 1 / 2（⛔ 不清零）。
        // 返回的原因整句直接上结算面板「星级下方一行」——⛔ 面板侧不另行拼文案。
        onClearCoins: (stars, isBoss, prevStars) =>
            w.meta?.grantClearCoins(
                stars,
                isBoss,
                prevStars,
                w._progressiveUnlock ? arcIndexOfLevel(w.play.levelIndex) : undefined,
            ),
        // `[WXG-T-1360 · spec §2.6-8]` 结算直达装扮 / 明信片轻分享回调（缺省无操作不抛错）。
        onOpenSkinsFromClear: () => w._galleryDaily.openSkinsFromClear(),
        onShareClearPostcard: () => w._shareClearPostcard(),
        // `[WXG-T-1231]` 匠人徽记落账（D-5：只记 `artisanOrderUids`，⛔ 零发豆零道具）；
        // 返回 true = 首次达成（结算木牌「匠人订单达成」vs「匠人徽记」文案分档）。
        onArtisanOrderComplete: (levelId) => w.meta?.recordArtisanOrder(levelId) ?? false,
        // `[WXG-T-1190 · TODO-MT-04]` 每日通关落账（spec §3.5）：`recordDailyClear` 写档 +
        // 发豆；当日新高才单键上报 `daily` 好友榜（ADR-0035 Q4=A，取法同 play 侧
        // `capabilities.social.submitRankScore` 调用点）；同日复刷 `0` 豆 ⇒ 返 `null` 不上奖励行。
        onDailyClear: (dateKeyStr, score, _stars) => {
            const outcome = w.meta?.recordDailyClear(dateKeyStr, score);
            if (outcome === undefined) return null;
            // `[WXG-T-1335 · P3-C4]` 每日通关 ⇒ 备料单 `daily_clear` + 咪豆新机传闻 + 印章评估。
            w.meta?.recordDailyPrepEvent('daily_clear', 1);
            w._catCtrl?.notifyEvent('new-work');
            w._evaluateAndUnlockStamps();
            if (outcome.isNewBest) {
                void w._services?.capabilities?.social?.submitRankScore?.('daily', dateKeyStr, score);
            }
            const drop = outcome.powerupGrant;
            const reason = drop
                ? (drop.outcome.blockedByBudget ? '每日挑战奖励'
                    : drop.outcome.convertedCoins > 0 ? `每日挑战奖励（道具已满折+${drop.outcome.convertedCoins}豆）`
                    : `每日挑战奖励（附赠${drop.type === 'hourglass' ? '沙漏' : drop.type === 'trayRestore' ? '扫豆刷' : '道具'}）`)
                : '每日挑战奖励';
            return outcome.totalCoins > 0
                ? { coins: outcome.totalCoins, reason, capped: false }
                : null;
        },
        // `[WXG-T-1335 · P3-C4]` 禅意完工 ⇒ 备料单 `zen_clear` + 印章评估（零发豆零写档，spec §3.4）。
        onZenClear: () => {
            w.meta?.recordDailyPrepEvent('zen_clear', 1);
            w._evaluateAndUnlockStamps();
        },
        onSaveWritten: () => w._cloudSync?.markProgressDirty(),
    };
}

/** 原构造 L681–688：`MenuProjection` 构造配置（服务对象实例化留宿主）。 */
export function buildProjectionConfig(w: PlayWiringTarget): MenuProjectionOptions {
    // `[WXG-T-1193]` 菜单投影服务对象（墙表/门票/走马灯三组缓存下沉；`view` = `_viewData`
    // 的门票三 primitive，写入时序与旧壳内私有方法一致）。
    return {
        baseLevels: w._wallBaseLevels,
        play: w.play,
        view: w._viewData,
        isDebugUnlockAll: () => w._debugUnlockAll,
    };
}

/** 原构造 L689–698：§3.6 v1.95 meta 载档后三布尔注入 PowerupSystem（启动一次，非装配对象）。 */
export function applyPowerupFreeUsed(w: PlayWiringTarget): void {
    // 无 meta 的宿主（部分测试 harness）⇒ 缺省全 false = 额度未用，行为不变。
    const freeUsed = w.meta?.powerupFreeUsed;
    if (freeUsed) {
        w.play.setPowerupFreeDepleted({
            windowRestore: freeUsed.window,
            randomRestore: freeUsed.random,
            trayRestore: freeUsed.tray,
        });
    }
}

/** 原构造 L699–712：`UiRoot` 构造配置（组合根实例化留宿主；UI-25 宿主只提供调试投影 L5）。 */
export function buildUiRootConfig(w: PlayWiringTarget): UiHost {
    return {
        debugState: () => {
            w.play.debugState(w._uiDebug, w._phase.screen !== 'play');
            if (w._perfProbe) {
                w._perfProbe.applyToDebugState(w._uiDebug, w.play.debugInfo);
            } else {
                w._uiDebug.heapUsedBytes = 0;
                w._uiDebug.heapTotalBytes = 0;
            }
            return w._uiDebug;
        },
        toastState: () => w._readToastState(),
    };
}
