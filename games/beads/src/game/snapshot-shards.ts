/**
 * 快照分片契约（WXG-T-420 T8）。
 *
 * 立单出处 = `docs/architecture/beads-arch-review-2026-10-26.md` §5-2 / §6 T8：
 * `BeadsSnapshot` 144 个字段（T8 立项时 143，`[WXG-T-432]` 又加了 `rankPanel`）把**对局 + 面板 + 菜单 + 调试 + 特效**混在一处 ⇒
 * 「只读」守住了（L5），「最小可见」没守住，且加一个字段要横跨四层找位置。
 *
 * **分片落在三面，⛔ 不改运行形状**（判据「渲染指令逐字节一致」+ §6「明确不做：
 * 不重写渲染层」）：
 *  ① 契约面 —— 本文件把字段按归属登记成五张清单，`BeadsSnapshot` 仍是那一份扁平对象；
 *  ② 写出面 —— `snapshot-projection.ts` 按片拆成五个投影函数，形参取本文件的
 *     `Pick` 分片类型 ⇒ 越片写字段是**编译错误**（结构性「加一个字段只动一层」）；
 *  ③ 预分配面 —— `state.ts::createSnapshot` 按片建初始值，稳定缓冲（cells /
 *     traySlots / solver / groupLand / denied 数组）归属所在片自己预分配，逐帧只写值。
 *
 * 读侧（view）可选窄化：`SnapshotPlay` 等分片类型即视图的「最小可见面」——
 * `BeadsSnapshot` 结构上可赋给任一分片（interface 字段全集 ⊇ 分片），故消费方
 * 按需收 `SnapshotFx & SnapshotDebug` 这类交集即可只看见自己要读的字段。
 *
 * 归属口径 = **真源在哪**，不是谁在读：`beadStyle`/`beadSize` 同时供对局页渲染，
 * 但真源是设置档 ⇒ 归 `menu`；`debugGuides` 供菜单画标定线，但真源是调试开关 ⇒ 归 `debug`。
 *
 * 记账纪律：新增字段必须登记进**恰好一片**，否则 `tests/snapshot-shards.test.ts`
 * 的覆盖体检当场红（漏登记 = missing、双登记 = duplicated、清单写了不存在的字段 = unknown）。
 */

import type { BeadsSnapshot } from './state.js';

// ─────────────────────────────────────────── 片一 · 对局（play-page HUD / 棋盘 / 托盘）
export const PLAY_SHARD_FIELDS = [
    'phase', 'phaseElapsed', 'mode',
    // `[WXG-T-1270]` 从容一局标记（真源 = `BeadsGame._calmMode` ⇒ play 片：关标后缀与结算画「从容一局 · 封顶1★」）。
    'calmMode',
    'assist',
    'clearReplayAvailable',
    'levelIndex', 'levelId', 'levelName', 'levelCount',
    // `[WXG-T-1254]` 大关归属三件（真源 = `ARCS.levelRefs`，投影侧归约 ⇒ play 片）。
    'arcSeq', 'arcTitle', 'levelInArc',
    'remaining', 'timeTotal', 'urgent',
    'gridCols', 'gridRows', 'cells',
    'gridLeft', 'gridTop', 'gridPitch', 'gridCell',
    'beadLodLayers', 'zoomSliderT', 'camZoom', 'showZoomControl', 'hudDy',
    // `[WXG-T-1148 S3]` 全景/返回胶囊与屏外箭头：真源 = 相机控制器 ⇒ play 片。
    'panoramaMode', 'offscreenArrowVisible', 'offscreenArrowX', 'offscreenArrowY',
    'offscreenArrowAngle', 'offscreenArrowColorIdx',
    'traySlots', 'trayExpanded', 'trayCanExpand', 'trayExpandFree', 'traySelected',
    'boardSelectedRow', 'boardSelectedCol', 'boardGroupRows', 'boardGroupCols', 'boardGroupCount',
    // `[WXG-T-1146]` TODO-FLOW-01 双向视觉桥：选中主角色 + 可落/可直清颜色位图（选锚区同源 ⇒ play 片）。
    'activeColorIdx', 'emptyColorMask', 'trayActionableMask',
    // `[WXG-T-1206 · beads-flow-hint-ui]` 免费「寻珠指路」冷却进度（真源 = `BeadsGame._locateCooldownMs` ⇒ play 片）。
    'locateHintCooldown',
    // `[WXG-T-1206]` 寻珠钮可见门（投影布尔：仅 playing；守则 §20-3 相位判断收在投影 ⇒ play 片）。
    'showLocateHint',
    // `[WXG-T-1349 · spec §3.4]` 告急视觉段（`+2s` 迟滞）/ 残局统一口径 / 提示强度档
    //（真源 = `BeadsGame` ⇒ play 片；视图消费归 Wave 1-B）。
    'urgentVisual', 'urgentSprint', 'remainingUnplaced', 'fillableTotal', 'hintStyleTier',
    // `[WXG-T-1351]` 学徒阶 / 局内引导位 / 道具栏可见门（真源 = `BeadsGame` / `InRunGuideGate` ⇒ play 片；视图消费归 Wave 2-B）。
    'apprenticeRank', 'activeInRunGuideId', 'powerupBarVisible',
    // `[WXG-T-1356]` 沙漏冻结态 / 库存槽位门 / 演出短冻结（真源 = `BeadsGame` ⇒ play 片；中性默认 ⇒ 金样零漂移）。
    'hourglassFreezeRemainingSec', 'hourglassFreezeTotalSec', 'hourglassUsedThisLevel',
    'hourglassSlotEnabled', 'castFreezeActive', 'activePowerupSlots',
    // `[WXG-T-1358 · spec §2.4]` 轨道二【灵光心流 A′】只读投影（真源 = `BeadsGame` ⇒ play 片；默认 false ⇒ 金样零漂移）。
    'flowAuraActive', 'flowAuraGraduated',
    // `[WXG-T-1173]` 闲置选珠提示（选锚区同源 ⇒ play 片）。
    'idleHintCount', 'idleHintRows', 'idleHintCols', 'idleHintSlots', 'selectedIdleFired',
    'powerupFreeUses', 'powerupInventory', 'powerupInventoryMode',
    // `[WXG-T-1362]` 四型道具 Lv1–Lv3 等级只读投影（真源 = `BeadsGame._powerupLevels` ⇒ play 片；默认全 1 ⇒ 金样零漂移）。
    'powerupLevels',
    'powerupAdUsable', 'powerupHint',
    'score', 'multiplier', 'streak', 'stageIndex', 'sprintBestScore', 'isNewBest',
    // `[WXG-T-1291 · spec §3.4]` 普通关心流四阶连击只读投影（真源 = `BeadsGame` ⇒ play 片）。
    'flowComboStreak', 'flowComboTier', 'flowComboMultiplier', 'flowComboWindowRatio',
    'onboarding', 'onboardingStep', 'hintRow', 'hintCol', 'guideSlot',
    // `[WXG-T-1428 · spec §3.1]` Layer A 强引导（真源 = FeedbackFx.tutorial 导演单实例 ⇒ play 片）。
    'tutorialScene', 'tutorialStep', 'tutorialHoleX', 'tutorialHoleY', 'tutorialHoleW', 'tutorialHoleH', 'tutorialPulse',
    'tutorialAutoProgress', 'tutorialFireflyElapsedMs',
    // 契约内嵌的只读 tuning 引用（各片共用，投影 ⛔ 不重写，仅构造期注入）。
    'tuning',
] as const;

// ─────────────────────────────────────────── 片二 · 面板族（暂停 / 结算 / 通关 / 冲刺结算 / 失败）
export const PANEL_SHARD_FIELDS = [
    'panelVisible', 'panelProgress', 'panelInteractive',
    // `[WXG-T-1222]` 包 3：模版动效相位/进度投影（真源 = 各面板 ModalLifecycle ⇒ 面板片）。
    'panelModalState', 'clearPanelModalState', 'clearPanelProgress',
    'finishPanelModalState', 'sprintSettleModalState',
    'failModalState', 'failProgress',
    'buyConfirmModalState', 'buyConfirmProgress',
    'buyConfirmPrice', 'buyConfirmType', 'buyConfirmBalance', 'buyConfirmAdUsable',
    'clearPanelVisible',
    'clearStars', 'clearStarsShown', 'clearStarPopScale',
    'clearElapsed',
    // `[WXG-T-1291 · spec §3.4]` 结算关卡分 / 新纪录 / 难度倍率 / 面板年龄（真源 = `BeadsGame` ⇒ panel 片）。
    'clearScore', 'clearIsNewBest', 'clearDifficultyMul', 'clearPanelAgeMs',
    // `[WXG-T-1230]` 结算连击小字数据源（紧接 clearElapsed 登记；⛔ 不进 play 片 ⇒ 局内 HUD 拿不到，守 D6）。
    'clearMaxCombo',
    // `[WXG-T-1315]` 结算连击奖励总加时（实际到账秒数；⛔ 不进 play 片 ⇒ 局内 HUD 拿不到，守 D6）。
    'clearComboBonusSec',
    // `[WXG-T-1231]` 结算匠人订单行数据源（真源 = `BeadsGame._clearArtisanOrder*` ⇒ 面板片；
    // ⛔ 不进 play 片 ⇒ 局内 HUD 拿不到，守 D6）。
    'clearArtisanOrderTitle', 'clearArtisanOrderFirst',
    'clearCoins', 'clearCoinsCapped', 'clearLastLevel',
    // `[WXG-T-1191]` 结算 2× 领豆投影（真源 = `BeadsGame` 结算态 ⇒ panel 片）。
    'clearDoubleAvailable', 'clearDoubled',
    // `[WXG-T-1360]` 渐进结算两行文案 + 两枚快捷钮显隐（真源 = `BeadsGame._clearProgressive*` ⇒ panel 片）。
    'clearApprenticeUnlockLine', 'clearNextTeaserLine',
    'clearSkinsShortcutVisible', 'clearPostcardShareVisible',
    'finishPanelVisible', 'finishPanelProgress', 'finishPanelInteractive',
    'finishStars', 'finishScores', 'finishRowsShown', 'finishFirstLevel', 'finishAllClear', 'finishNextArcOpen', 'finishRowPopScale', 'finishLevels',
    'pressedButton',
    'sprintSettleVisible', 'sprintSettleProgress', 'sprintSettleInteractive',
    'sprintRunBestStage', 'sprintRunBestStreak',
    'banner', 'subBanner', 'bootError',
    'reviveAvailable', 'revived', 'watchingAd', 'failHint', 'failConfirming', 'failOverlayActive',
    // `[WXG-T-1270]` 失败面板「从容一局」钮可见门（真源 = `BeadsGame.calmOfferAvailable` ⇒ 面板片）。
    'calmOfferAvailable',
    // `[WXG-T-1248]` 托管激励日限余量（真源 = `BeadsGame.assistAdsLeft` ⇒ 面板片：暂停钮副文案消费）。
    'assistAdsLeft', 'assistAdUsable',
    // `[WXG-T-432]` S-3 好友榜面板只读视图（真源 = `RankPanel.view()`）⇒ 面板侧。
    'rankPanel',
] as const;

// ─────────────────────────────────────────── 片三 · 菜单 / 设置回显（真源 = GameSettings + meta 存档）
export const MENU_SHARD_FIELDS = [
    'bgmMuted', 'sfxMuted', 'reduceMotion', 'largeText', 'vibrate',
    // `[WXG-T-434]` E4 幽灵符号开关同属设置档 ⇒ 归本片（虽供对局页渲染，口径同 `beadStyle`）。
    'ghostSymbol',
    'beadStyle', 'beadSize', 'skinId', 'matVariant',
    // `[WXG-T-1357]` 光效主题 id 同属设置档（白名单扩单 +1 行，经用户授权）。
    'vfxThemeId',
    'starsTotal',
] as const;

// ─────────────────────────────────────────── 片四 · 调试与度量
export const DEBUG_SHARD_FIELDS = [
    'debugOutlines', 'debugInfo', 'debugGuides', 'debugPlaytest', 'perfFrameMs',
    'safeTop', 'capsuleBottom', 'safeBottom',
    // `[WXG-T-1119]` 性能归因位掩码（只让视图少画；`debugInfo` 关时恒 0）。
    'debugFlags',
] as const;

// ─────────────────────────────────────────── 片五 · 特效与反馈时序（单调进度 / 定长槽）
export const FX_SHARD_FIELDS = [
    'comboVfxKind', 'comboVfxProgress', 'comboVfxRow', 'comboVfxCol',
    'pulseClock',
    'wrongRow', 'wrongCol', 'wrongProgress',
    'placeRow', 'placeCol', 'placeProgress', 'liftProgress',
    // `[WXG-T-1146]` Focus Dim 退让斜坡（与抬起同时钟触发点 ⇒ 特效片，`FeedbackFx` 写出）。
    'focusDimProgress',
    'solverProgress', 'solverCellRows', 'solverCellCols', 'solverCellCount',
    'solverLandRows', 'solverLandCols', 'solverLandSteps', 'solverLandOldColors', 'solverLandCount',
    'groupLandRows', 'groupLandCols', 'groupLandSteps', 'groupLandCount', 'groupLandElapsedMs',
    'trayLandSlots', 'trayLandSteps', 'trayLandCount', 'trayLandElapsedMs',
    // [WXG-T-1149 · TODO-FLOW-04] 三路径独立飞行池 + 到达后 fillPop。
    'flightKinds', 'flightFromRows', 'flightFromCols', 'flightToRows', 'flightToCols',
    'flightSlots', 'flightColors', 'flightProgress', 'flightPopProgress', 'flightCount',
    'sweepProgress', 'confettiProgress', 'waveProgress',
    // [WXG-T-1164 / WXG-T-1482] 烫熨融合定型位 + 首次 3★ 尊享档标志（`FeedbackFx` 计时写出 ⇒ 特效片）。
    'ironFused', 'ironFinaleGrand',
    'colorWaveProgress', 'colorWaveColorIdx', 'colorCueMode', 'colorLockedMask',
    'deniedRows', 'deniedCols', 'deniedProgress', 'deniedCount',
    // `[WXG-T-1151 · TODO-FLOW-05 DEC-1]` 满槽呼吸告警进度（`FeedbackFx` 计时写出 ⇒ 特效片）。
    'trayFullAlertProgress',
    // `[WXG-T-1205 · beads-flow-hint-core]` 单次定位收拢脉冲（`FeedbackFx` 计时写出 ⇒ 特效片）。
    'locatePulseRow', 'locatePulseCol', 'locatePulseColorIdx', 'locatePulseProgress',
    // `[WXG-T-1349 · spec §3.4]` 寻珠三源/种类/驻留与单色齐备烫环（`FeedbackFx` ⇒ 特效片）。
    'locatePulseSource', 'locatePulseKind', 'locateHoldProgress',
    // `[WXG-T-1359 · spec §2.2]` 主动寻珠独立三拍时间轴/飞萤起点与学徒阶开局小标（`FeedbackFx` ⇒ 特效片）。
    'locateActiveElapsedMs', 'locateFireflyOriginX', 'locateFireflyOriginY',
    'openingTagProgress', 'openingTagText',
    'colorCompleteRingRow', 'colorCompleteRingCol', 'colorCompleteRingColorIdx', 'colorCompleteRingProgress',
    // `[WXG-T-1285 · beads-phase2-impact-and-flight-feel spec §3.4]` 冲击环池（16 槽）、
    // 整盘零位移轻缩脉冲与邻珠 1 圈涟漪（`FeedbackFx` 计时写出 ⇒ 特效片）。
    'impactCount', 'impactRows', 'impactCols', 'impactColors', 'impactProgress', 'impactTiers',
    'batchPulseProgress', 'batchPulseTier',
    'rippleCenterRow', 'rippleCenterCol', 'rippleElapsedMs', 'rippleTier',
    // `[WXG-T-1286 · beads-phase2-combo-audio-sync spec §3.4]` 短瞬工艺飘字池（4 槽）与
    // 高档续连微脉冲单槽（`FeedbackFx` 计时写出 ⇒ 特效片）。
    'comboToastCount', 'comboToastStreaks', 'comboToastTiers', 'comboToastRows',
    'comboToastCols', 'comboToastProgress',
    // `[WXG-T-1291 · spec §3.4]` 飘字跳分 + 通用 +Xs 飞钟池 + 计时胶囊弹跳（`FeedbackFx` ⇒ fx 片）。
    'comboToastPoints',
    'timeFlyCount', 'timeFlySeconds', 'timeFlyReason', 'timeFlyRows', 'timeFlyCols', 'timeFlyProgress',
    'timerBounceProgress',
    // `[WXG-T-1428 · spec §3.2]` Scene 5 落钟强化（`FeedbackFx` 计时写出 ⇒ 特效片；默认 0 零漂移）。
    'timerBonusKind', 'timerBonusSeconds', 'timerBonusProgress', 'timerFlashProgress',
    'comboPulseProgress', 'comboPulseTier', 'comboPulseRow', 'comboPulseCol',
    // `[WXG-T-1424 · #18]` 心流连击胶囊暴击弹跳 + 粒子进度（`FeedbackFx` 计时写出 ⇒ 特效片）。
    'flowComboCritProgress',
    // `[WXG-T-1290 · spec §3.4]` 三道具专属演出轻量标量（`FeedbackFx` 计时写出 ⇒ 特效片）：
    // 演出种类/进度 + 烫熨窗口锚 + 扫豆刷起终点 + 解环器点名道具种（防串档）。
    'powerupFxKind', 'powerupFxProgress',
    'powerupIronRow', 'powerupIronCol', 'powerupIronRows', 'powerupIronCols',
    'powerupBrushFromSlot', 'powerupBrushToRow', 'powerupBrushToCol',
    'aimingPowerup', 'aimingRow', 'aimingCol', 'aimingCount', 'aimingFragCount',
    'aimingColorIdx', 'aimingTotalForColor', 'aimingCanFinishColor', 'aimingColorCount', 'aimingColors', 'aimingColorFinishMask',
    'aimingTrayMaskLo', 'aimingTrayMaskHi', 'aimingTrayCap', 'aimingTrayHolding',
    'sieveRasterElapsedMs', 'sieveRasterColorIdx', 'sieveRasterCount', 'sieveRasterCells', 'sieveRasterMinDiag', 'sieveRasterSpanDiag',
    'sieveFunnelElapsedMs', 'sieveFunnelTotalMs', 'sieveFunnelGatherMs', 'sieveFunnelChurnEndMs',
    'sieveFunnelHubRow', 'sieveFunnelHubCol', 'sieveFunnelColorIdx', 'sieveFunnelCount',
    'sieveFunnelSrcKind', 'sieveFunnelSrcA', 'sieveFunnelSrcB',
    'hourglassFxProgress',
    'powerupPlaqueText', 'powerupPlaqueProgress', 'powerupPlaqueKind',
    'powerupSieveRow', 'powerupSieveCol', 'powerupSieveRadius',
    'swapArcCount', 'swapArcData',
    'solverPowerupKind',
    // `[WXG-T-1294 · spec §3.3]` 包 D2 进关卷帘 / 取消选中缓落 / 托盘抽屉展开（`FeedbackFx` ⇒ fx 片）。
    'curtainProgress',
    'deselectDropKind', 'deselectDropRow', 'deselectDropCol', 'deselectDropSlot', 'deselectDropLift',
    'trayExpandProgress', 'trayExpandFromRows',
    'trayShiftActive', 'trayShiftFrom', 'trayShiftProgress',
] as const;

/** 五片清单登记处（覆盖体检与投影拆分的唯一索引）。 */
export const SNAPSHOT_SHARDS = {
    play: PLAY_SHARD_FIELDS,
    panel: PANEL_SHARD_FIELDS,
    menu: MENU_SHARD_FIELDS,
    debug: DEBUG_SHARD_FIELDS,
    fx: FX_SHARD_FIELDS,
} as const;

export type SnapshotShardName = keyof typeof SNAPSHOT_SHARDS;

/** 分片读/写面：`Pick` 自 `BeadsSnapshot` ⇒ 字段名写错当场编译红（清单 ⊆ 契约）。 */
export type SnapshotPlay = Pick<BeadsSnapshot, (typeof PLAY_SHARD_FIELDS)[number]>;
export type SnapshotPanel = Pick<BeadsSnapshot, (typeof PANEL_SHARD_FIELDS)[number]>;
export type SnapshotMenu = Pick<BeadsSnapshot, (typeof MENU_SHARD_FIELDS)[number]>;
export type SnapshotDebug = Pick<BeadsSnapshot, (typeof DEBUG_SHARD_FIELDS)[number]>;
export type SnapshotFx = Pick<BeadsSnapshot, (typeof FX_SHARD_FIELDS)[number]>;

/** 覆盖体检报告（⛔ 不进热路径：只在测试 / 工具里调用，内部用集合去重）。 */
export interface ShardCoverageReport {
    /** 契约里有、任何片都没登记的字段（= 加字段忘了登记）。 */
    readonly missing: readonly string[];
    /** 被两片及以上同时登记的字段（= 归属未定，投影会互相越片）。 */
    readonly duplicated: readonly string[];
    /** 清单里登记了、契约却不存在的字段（= 改名/删字段留下的陈旧项）。 */
    readonly unknown: readonly string[];
    readonly ok: boolean;
}

/**
 * 用契约的实际键集对拍分片清单：三态皆空 ⇒ 分片与契约同构（每字段恰好属于一片）。
 * 入参是 `readonly string[]` + 可选登记表（默认用 `SNAPSHOT_SHARDS`），故同一条腿可拿
 * **合成键集 / 合成清单**做阳性对照（K-144：只测「真的通过」不足以证明体检有效）。
 */
export function inspectShardCoverage(
    contractKeys: readonly string[],
    shards: Readonly<Record<string, readonly string[]>> = SNAPSHOT_SHARDS,
): ShardCoverageReport {
    const seen = new Set<string>();
    const duplicated = new Set<string>();
    for (const fields of Object.values(shards)) {
        for (const field of fields) {
            if (seen.has(field)) duplicated.add(field);
            else seen.add(field);
        }
    }
    const contract = new Set(contractKeys);
    const missing: string[] = [];
    for (const key of contractKeys) if (!seen.has(key)) missing.push(key);
    const unknown: string[] = [];
    for (const field of seen) if (!contract.has(field)) unknown.push(field);
    return { missing, duplicated: Array.from(duplicated), unknown, ok: missing.length === 0 && duplicated.size === 0 && unknown.length === 0 };
}
