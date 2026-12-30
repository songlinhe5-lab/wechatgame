/**
 * ShellInitCoordinator — 初始化装配域（Wave C4-R2b 剥离自 beads-shell.ts `init(services)` 装配体 +
 * `_debugResetSave` / `_localResetKeys`）。纯逻辑、引擎无关；宿主经 {@link ShellInitCoordinatorHost}
 * 单向注入服务/存档/订阅面与跨域回调；本模块⛔不引宿主或同级协调器（保 `cycles = 0`、零
 * `R-1-child-to-host`、零同级互引）。pure-refactor：零行为/视觉/存档变更。
 */
import { LOW_MEMORY_BAKE_BUDGET_BYTES, type FeatureRegistry, type GameServices } from '@wxgame/framework';
import { AUDIO_CLIP_BGM } from '../../config/tuning/audio.js';
import { AD_UNAVAILABLE_HINT, AD_UNAVAILABLE_HINT_MS, STAR_MAX } from '../../config/tuning/gameplay-scoring.js';
import { setLiveDesignHeight } from '../../config/tuning/layout.js';
import { STAMINA_START_COST } from '../../config/tuning/menu-meta.js';
import { isBossLevelId, menuAnchors } from '../../config/tuning/menu-wall.js';

import { BEADS_AD_PLACEMENTS } from '../../config/ad-placements.js';
import { emitIaaFunnel, type InterstitialPacer } from '../beads-game/effects-dispatch.js';
import { arcIndexOfLevel, type MenuProjection } from '../beads-game/menu-projection.js';
import { MetaState, ShopCatController } from '../meta-state.js';
import { BeadsCloudSyncController, resolveEffectiveAnnouncements, visibleAnnouncements } from '../cloud-sync.js';
import { createBeadsFeatures, type BeadsFeatureContext } from '../../features/index.js';
import { ShellPerfProbe, TimingSampleRing, formatStressLine, type StressSummary } from '../../diagnostics/shell-perf-probe.js';
import { shrinkBeadBakeCache } from '../../ui/meta-binding.js';
import type { AnnouncementEntry } from '../../config/announcements.js';
import type { BeadsLevelRaw } from '../../config/data-contract.js';
import type { ToastTone } from '../../view/toast-view.js';
import type { MetaViewData } from '../../view/meta-types.js';
import type { PhaseRouteBinder } from '../../ui/phase-route-binder.js';
import type { BeadsGame } from '../beads-game.js';
import { computeLocalResetKeys, runUserReset } from '../user-reset.js';

type MutableMetaViewData = { -readonly [K in keyof MetaViewData]: MetaViewData[K] };
/** 结构兼容 `beads-shell.ts` 的 `Ux04Handle` / `Lv04Handle` / `ResetSaveHandle`（⛔ 不反向引宿主类型）。 */
type Ux04Like = { start(tag?: string): void; stop(): StressSummary | null; report(): StressSummary | null; line(): string };
type Lv04Like = { rows(): string; count(): number; clear(): void };
type ResetLike = () => Promise<ResetResult>;
export interface ResetResult { readonly ok: boolean; readonly cloud: boolean; readonly cleared: readonly string[] }

/** 最小单向宿主接口（`BeadsShell` 结构实现）：只读注入 + 写口 + 跨域回调，⛔ 不反向依赖宿主类型。 */
export interface ShellInitCoordinatorHost {
    services: GameServices | undefined; disposed: boolean;
    readonly play: BeadsGame; meta: MetaState | undefined;
    readonly phase: PhaseRouteBinder; readonly proj: MenuProjection;
    readonly menu: { seek(page: number): void }; readonly viewData: MutableMetaViewData;
    readonly clock: () => number; readonly saveKey: string | undefined; readonly metaKey: string | undefined;
    readonly progressiveUnlock: boolean; readonly hourglassSlotEnabled: boolean; readonly powerupUpgradeEnabled: boolean;
    readonly debugAllowed: boolean; readonly announcementsEnabled: boolean; readonly wallBaseLevels: readonly BeadsLevelRaw[];
    readonly features: FeatureRegistry<BeadsFeatureContext>;
    readonly adOffs: Array<() => void>; readonly eventOffs: Array<() => void>;
    cloudSync: BeadsCloudSyncController | null; serverClockOffsetMs: number;
    remoteAnnouncements: readonly AnnouncementEntry[]; remoteConfig: Readonly<Record<string, unknown>>;
    cachedVisibleAnnouncements: readonly AnnouncementEntry[]; maxComboTierReached: number;
    catCtrl: ShopCatController | null; perfProbe: ShellPerfProbe | null;
    ux04: Ux04Like | null; lv04: Lv04Like | null; resetSave: ResetLike | null;
    readonly pacer: InterstitialPacer; readonly materialTrialPending: boolean; readonly debugInfiniteStamina: boolean;
    ux04MoveCount(): number; showShellToast(text: string, ttlMs: number, tone: ToastTone): void;
    readonly restartApp?: () => void;
    finishMaterialTrialRewarded(): void; finishMaterialTrialDismissed(): void; finishMaterialTrialError(): void;
    refillPending(): boolean; setRefillPending(v: boolean): void; prepSwapActive(): boolean;
    finishPrepSwapRewarded(): void; finishPrepSwapDismissed(): void; finishPrepSwapError(): void;
    evaluateAndUnlockStamps(): void; emitOverlay(open: boolean): void;
    markProgressiveDirty(): void; refreshProgressive(): void; applyApprenticeFlow(): void;
    pumpMetaNotice(): void; onProgressiveClear(): void;
    shouldChargeStartStamina(levelIndex: number): boolean; tryApprenticeTeaBreak(levelIndex: number): void;
    setFailedInArc0Opening(v: boolean): void; bumpUsedPowerupCount(): void;
}

export class ShellInitCoordinator {
    private readonly _host: ShellInitCoordinatorHost;
    private _resetInFlight = false;
    private _resetPending = false;
    constructor(host: ShellInitCoordinatorHost) { this._host = host; }
    /** 重置待重启门（清档后为真 ⇒ 宿主 update 冻结，防旧内存态写回）。 */
    get resetPending(): boolean { return this._resetPending; }

    /** Game 契约 `init(services)` 装配体（原 `beads-shell.ts` L1271–1666 逐行等价）。 */
    init(services: GameServices): void {
        const host = this._host;
        host.disposed = false;
        host.services = services;
        // `[WXG-T-280/281]` 菜单链锚：接口值算定一次（顶栏避让 `bt` 已在链内）；非小游戏宿主（浏览器
        // harness / node）无硬件刘海/Home 条 ⇒ **真值 0**（null 兜底档仅留「未知宿主」直调）。
        const plat = services.platform;
        // `[WXG-T-323]` 对话框居中基准与菜单链锚同源一次算定；必须早于 `play.init` ⇒ 面板几何首次构造前就位。
        setLiveDesignHeight(services.viewport.designHeight);
        host.viewData.anchors = menuAnchors({
            safeTopDp: plat.isMiniGame ? plat.safeAreaTop : 0,
            capsuleBottomDp: plat.capsuleBottomDp,
            safeBottomDp: plat.isMiniGame ? plat.safeAreaBottom : 0,
            windowWidthDp: services.viewport.fit.screenWidth,
            designHeight: services.viewport.designHeight,
        });
        host.play.init(services);
        // `[WXG-T-1191]` 插屏频控器按 spec §3.5.1「实例化」口径启动预建：此刻星账已随 `play.init`
        // 载入且**不含本局** ⇒ ⛔ 留到首个 `level:cleared` 懒建（同一关双计，新手门槛少 1 关）。
        void host.pacer;
        // `[WXG-T-490]` 橱窗启动定位（甲，`menu-architecture §5.4` 条 4）：载档后无动画落到起点页
        // ⇒ 开机「看到的」与「开始游戏要打的」同主题（旧行为 = 恒停第 1 页，T-334 真机报障残留）。
        host.menu.seek(host.proj.startArcPage());
        // 菜单侧广告加心发奖（EP13-S3）：**广播**订阅，只认自己的在途标 ⇒ 不误接续时/加心腿。
        const ad = services.rewardedAd;
        const events = services.events;
        host.adOffs.push(
            // `[WXG-T-1191 · T-Fix-02]` 广播腿 = `!isMiniGame` 宿主（Web harness / Node）唯一收口：
            // 先认备料单换单腿，再认材质试用腿（与 handlers 腿共用 `finishMaterialTrial*` 单飞），
            // 最后认加心腿；小游戏腿走 handlers，互不双计。
            ad.onRewarded(() => {
                if (host.prepSwapActive()) { host.finishPrepSwapRewarded(); return; }
                if (host.materialTrialPending) { host.finishMaterialTrialRewarded(); return; }
                if (!host.refillPending()) return;
                host.setRefillPending(false);
                host.meta?.grantAdHearts(); // §3.14 v1.99：固定 +HEART_AD_GAIN（可突破上限、满心也计次）
                host.pacer.recordRewardedAd(); // [WXG-T-1191] 广播腿发奖同样重置插屏冷却
                emitIaaFunnel(events, 'rewarded', { placement: BEADS_AD_PLACEMENTS.staminaRefill });
            }),
            ad.onClose(() => {
                if (host.prepSwapActive()) { host.finishPrepSwapDismissed(); return; }
                if (host.materialTrialPending) { host.finishMaterialTrialDismissed(); return; }
                if (!host.refillPending()) return;
                host.setRefillPending(false);
                emitIaaFunnel(events, 'dismissed', { placement: BEADS_AD_PLACEMENTS.staminaRefill });
            }),
            ad.onError(() => {
                if (host.prepSwapActive()) { host.finishPrepSwapError(); return; }
                if (host.materialTrialPending) { host.finishMaterialTrialError(); return; }
                if (!host.refillPending()) return;
                host.setRefillPending(false);
                emitIaaFunnel(events, 'error', { placement: BEADS_AD_PLACEMENTS.staminaRefill });
                host.showShellToast(AD_UNAVAILABLE_HINT, AD_UNAVAILABLE_HINT_MS, 'warning');
            }),
        );
        // WXG-T-403 触觉反馈：订阅 game 衍生的 haptic:trigger 意图，gated by vibrateOn setting。
        const haptic = services.haptic;
        host.eventOffs.push(
            // `[WXG-T-1191]` 普通过关记账（插屏频控 `totalClears`/`clearsSinceLast`，§3.5.1）：
            // zen/daily/sprint 不发 `level:cleared`（spec 独占腿），仍加 mode 门双保险。
            events.on('level:cleared' as string, (payload: unknown) => {
                if (host.play.mode !== 'normal') return;
                host.pacer.recordNormalClear();
                // `[WXG-T-1335 · P3-C4]` 普通过关备料单/印章腿（spec §3.6）：同 payload 取数，
                // 达标才写对应事件；顺带推进会话最高 Combo 档与咪豆庆祝气泡。
                const p = payload as { stars?: number; maxComboTier?: number; artisanOrderKind?: string; firstClear?: boolean } | undefined;
                const meta = host.meta;
                if (!meta) return;
                meta.recordDailyPrepEvent('clear_level', 1);
                if ((p?.stars ?? 0) >= STAR_MAX) meta.recordDailyPrepEvent('clear_3star', 1);
                const tier = p?.maxComboTier ?? 0;
                if (tier >= 2) meta.recordDailyPrepEvent('combo_lv2', 1);
                if (tier > host.maxComboTierReached) host.maxComboTierReached = tier;
                if (p?.artisanOrderKind) meta.recordDailyPrepEvent('artisan_order', 1);
                // `[WXG-T-1361 · B3=A]` 里程碑首赠与 A03+ Boss 首通 Soft Cap（幂等防重发）。
                if (host.hourglassSlotEnabled) {
                    const levelNum = host.play.levelIndex + 1;
                    if (levelNum >= 4) meta.claimMilestonePowerupGift(1 << 0, 'trayRestore');
                    if (levelNum >= 9) meta.claimMilestonePowerupGift(1 << 1, 'randomRestore');
                    if (levelNum >= 18) meta.claimMilestonePowerupGift(1 << 2, 'windowRestore');
                    if (levelNum >= 27) meta.claimMilestonePowerupGift(1 << 3, 'hourglass');
                    if (isBossLevelId(levelNum) && p?.firstClear === true && levelNum > 27) {
                        meta.grantPowerup('hourglass', 1, 'boss_first_clear');
                    }
                }
                // `[WXG-T-1362 · spec §2.4]` 普通关灵光心流结算：同步待激活态 + 赏豆/充满轻 Toast。
                if (host.powerupUpgradeEnabled) {
                    const outcome = meta.settleFlowAuraOnClear({
                        mode: host.play.mode, maxComboTier: p?.maxComboTier ?? 0,
                        wasAuraActive: host.play.flowAuraActive, isGraduated: host.play.apprenticeRank >= 4,
                        today: meta.todayDateKey,
                    });
                    host.play.setFlowAuraActive(outcome.state.armed);
                    if (outcome.bonusCoins > 0) host.showShellToast(`灵光心流 +${outcome.bonusCoins} 豆`, 2000, 'success');
                    if (outcome.armedNow === true) host.showShellToast('灵光充能满 · 下局生效', 2000, 'info');
                }
                host.catCtrl?.notifyEvent('celebrate');
                host.onProgressiveClear();
                host.evaluateAndUnlockStamps();
            }),
            // `[WXG-T-1360 · spec §2.6-4]` 局内首次引导已见位掩码回写存档。
            events.on('in_run_guide' as string, () => {
                const m = host.meta;
                if (m) m.setSeenGuideMask(host.play.seenGuideMask);
            }),
            // `[WXG-T-1360]` 渐进事实：A00 开局失败 ⇒ 提前开看演示；道具使用计数 ⇒ 道具栏常显。
            events.on('level:failed' as string, () => {
                if (!host.progressiveUnlock || host.play.mode !== 'normal') return;
                const lv = host.play.levelIndex;
                if (arcIndexOfLevel(lv) === 0 && lv < 4) {
                    host.setFailedInArc0Opening(true);
                    host.markProgressiveDirty();
                }
            }),
            events.on('powerup:used' as string, () => {
                if (!host.progressiveUnlock) return;
                host.bumpUsedPowerupCount();
                host.markProgressiveDirty();
            }),
            // `[WXG-T-1335 · P3-C4]` 落豆计数（仅回放展示屏不计入；回放沙箱在 play 内部不发事件）。
            events.on('bead:placed' as string, () => {
                if (host.phase.screen === 'replay') return;
                host.meta?.recordDailyPrepEvent('place_beads', 1);
            }),
            events.on('haptic:trigger' as string, (payload: unknown) => {
                const p = payload as { kind?: string };
                if (!p?.kind || !host.play.vibrateOn) return;
                // `[WXG-T-1163]` 压测会话内只观测计数，⛔ 不改任何震动派发与节流逻辑。
                if (host.play.debugInfo && host.perfProbe?.stressActive) host.perfProbe.recordHaptic(host.clock());
                haptic?.(p.kind as never);
            }),
        );
        // 可拔插运行时特性（A3）：遥测转发、OTA 热更提示、低内存 LRU 收缩、性能快照采样。
        if (host.features.size === 0) {
            const features = createBeadsFeatures();
            for (let i = 0; i < features.length; i += 1) host.features.register(features[i]!);
        }
        host.features.initAll({ services, shrinkBakeCache: () => shrinkBeadBakeCache(LOW_MEMORY_BAKE_BUDGET_BYTES) });
        const meta = new MetaState({
            storage: services.storage,
            clock: () => host.clock() + host.serverClockOffsetMs,
            emit: (type, payload) => services.events.emit(type, payload),
            metaKey: host.metaKey,
            onSaveWritten: () => host.cloudSync?.markMetaDirty(),
        });
        host.meta = meta;
        // §3.7 v1.83 grandfather（提案 §4.3）：改判前「皮肤免费循环」时代选中的肤计入已拥有，
        // ⛔ 不补扣、⛔ 不降级。幂等且只在此一处调（`play.skinId` 已由存档层降级保证已注册）。
        meta.ensureSkinOwnership(host.play.skinId);
        meta.ensureBeadStyleOwnership(host.play.beadStyle);
        meta.ensureVfxThemeOwnership(host.play.vfxThemeId);
        meta.ensureCraftsmanDiscountTicket(); // `[WXG-T-1357]` S12 良工 9 折券：老档 ≥8 枚印章幂等补发。
        if (host.hourglassSlotEnabled) {
            meta.migrateLegacyPowerupFreeOnce(); // `[WXG-T-1361 · B3=A]`
            host.play.setActivePowerupSlots(meta.activePowerupSlots);
        }
        // `[WXG-T-1362 · spec §2.4]` 门开：冷启注入道具等级与灵光激活态（门关零影响）。
        if (host.powerupUpgradeEnabled) {
            host.play.setPowerupLevels(meta.powerupLevels);
            host.play.setFlowAuraActive(meta.flowAuraState.armed);
        }
        // `[WXG-T-1360 · spec §2.6]` 渐进总装：学徒流 / 道具栏 / 局内引导 / 已见掩码。
        host.markProgressiveDirty();
        host.refreshProgressive();
        host.applyApprenticeFlow();
        // `[WXG-T-1335 · P3-C4]` 咪豆 FSM（spec §3.6）：rng 注入 `services.rng`（L4 零随机裸调）；
        // 冷启离线时数 = 存档唯一持久壁钟戳 `staminaAnchorMs` 与当前壁钟差推导（⛔ 无戳 ⇒ 0）。
        const catAnchorMs = meta.saveManager.data.staminaAnchorMs ?? 0;
        const catNowMs = host.clock() + host.serverClockOffsetMs;
        host.catCtrl = new ShopCatController({
            rng: () => services.rng.next(),
            offlineHours: catAnchorMs > 0 ? Math.max(0, (catNowMs - catAnchorMs) / 3_600_000) : 0,
        });
        // `[WXG-T-1248]` 托管激励日限句柄：MetaState 日计数桥接进 play。⛔ 必须在 meta 载入**之后**
        // 注入；无 meta 宿主 ⇒ null = play 侧免费开关兼容腿（lambda 惰性读 ⇒ 跨日/云合并即时生效）。
        host.play.setAssistAdHandlers(meta
            ? { getAdsLeft: () => host.meta?.assistAdsLeft ?? 0, consumeAd: () => host.meta?.consumeAssistAd() ?? false }
            : null);
        // Optional cloud sync + server clock calibration (zero overhead when offline / NullCloudPort).
        const cloud = services.capabilities?.cloud;
        const progressSave = host.play.saveManager;
        if (cloud && cloud.isAvailable() && progressSave) {
            const cloudSync = new BeadsCloudSyncController({
                cloud, storage: services.storage, clock: host.clock, progressSave,
                progressKey: host.saveKey, levelKeys: host.play.levelKeys,
                metaSave: meta.saveManager, metaKey: host.metaKey,
                onProgressApplied: (merged) => {
                    if (host.disposed) return;
                    host.play.applyMergedSave(merged);
                    // `[WXG-T-1364]` 渐进事实的 `clearedCount` / `bestCombo` 唯一真源是**进度文档**，
                    // 两腿到达顺序不定且各自独立 ⇒ 进度腿必须自刷，⛔ 不搭 meta 腿的重算便车。
                    host.markProgressiveDirty();
                    if (host.progressiveUnlock) {
                        host.refreshProgressive();
                        host.applyApprenticeFlow(); // 阶位/道具栏可见性等随真实进度复位（幂等写，⛔ 不弹窗）。
                    }
                },
                onMetaApplied: (merged) => {
                    if (host.disposed) return;
                    host.meta?.applyMergedMeta(merged);
                    host.markProgressiveDirty();
                    // `[WXG-T-1360 · T-Fix-05]` 云合并同步的 apprenticeRank / seenGuideMask 即刻生效。
                    if (host.progressiveUnlock) {
                        host.refreshProgressive();
                        host.applyApprenticeFlow();
                    }
                    if (host.hourglassSlotEnabled) {
                        host.meta?.migrateLegacyPowerupFreeOnce();
                        if (host.meta) host.play.setActivePowerupSlots(host.meta.activePowerupSlots);
                    }
                    if (host.powerupUpgradeEnabled && host.meta) {
                        host.play.setPowerupLevels(host.meta.powerupLevels);
                        host.play.setFlowAuraActive(host.meta.flowAuraState.armed);
                    }
                    const updatedFree = host.meta?.powerupFreeUsed;
                    if (updatedFree) {
                        host.play.setPowerupFreeDepleted({ windowRestore: updatedFree.window, randomRestore: updatedFree.random, trayRestore: updatedFree.tray });
                    }
                    host.meta?.ensureCraftsmanDiscountTicket(); // `[WXG-T-1357]` 云合并后 ≥8 印章幂等补发。
                },
                // [WXG-T-1202] 远端公告/开关消费口（TODO-CLD-04/05）：dispose 后到达的回调丢弃。
                onAnnouncementsUpdated: (list) => {
                    if (host.disposed) return;
                    host.remoteAnnouncements = list;
                    // `[WXG-T-1265]` 公告快照到达 ⇒ 就地刷新裁剪缓存（⛔ 每帧重算）。
                    host.cachedVisibleAnnouncements = visibleAnnouncements(resolveEffectiveAnnouncements(list));
                },
                onRemoteConfigUpdated: (cfg) => {
                    if (host.disposed) return;
                    host.remoteConfig = cfg;
                    // `[WXG-T-1265]` 开关热切为关 ⇒ 公告弹窗正打开则自动关闭（spec §3.3）。
                    if (!host.announcementsEnabled && host.phase.overlay === 'announcements') {
                        host.phase.close();
                        host.emitOverlay(false);
                    }
                },
                // `[WXG-T-1267]` 单会话配额护栏触发（每会话至多 1 次）⇒ 埋点上报。
                onQuotaGuardTriggered: (info) => {
                    if (host.disposed) return;
                    host.services?.capabilities?.analytics?.track('cloud_quota_guard_hit', { calls: info.sessionCalls, limit: info.limit, mode: info.mode });
                },
            });
            host.cloudSync = cloudSync;
            void cloudSync.syncOnBoot().then(() => {
                if (host.disposed || !host.cloudSync) return;
                host.serverClockOffsetMs = host.cloudSync.clockOffsetMs;
                host.meta?.refresh();
            });
        }
        // `[WXG-T-1265]` init 初刷公告裁剪缓存（离线态 = 本地随包表；远端到达后由回调覆写）。
        host.cachedVisibleAnnouncements = visibleAnnouncements(resolveEffectiveAnnouncements(host.remoteAnnouncements));
        // 启动路由（ux-spec v1.7 §6.3：直进玩法；0 心老玩家落菜单——体力系统生效，非违约）。
        if (host.phase.screen === 'play' && !host.debugInfiniteStamina) {
            const startIdx = host.play.levelIndex;
            host.tryApprenticeTeaBreak(startIdx);
            if (host.shouldChargeStartStamina(startIdx)) {
                if (meta.stamina < STAMINA_START_COST) {
                    host.phase.resetTo('menu');
                    host.play.switchBgmClip(AUDIO_CLIP_BGM); // [WXG-T-1201 · v2.20] 落菜单 ⇒ 曲1
                } else {
                    meta.spendStamina(STAMINA_START_COST); // 首局开局扣心（§3.14）
                }
            }
        }
        // `[2026-12-15]` 杀进程/掉线冷启残局承接：停留在主菜单时若检测到有效崩溃快照，
        // 弹出 B 类确认窗「继续上一局 / 放弃」（不重复扣心；放弃则清档不退体力）。
        if (host.phase.screen === 'menu') {
            const pendingCrash = host.play.peekCrashSnapshot();
            if (pendingCrash !== null) {
                const v = host.viewData;
                v.resumeIsSprint = pendingCrash.mode === 'sprint';
                v.resumeRemainingSec = pendingCrash.remaining;
                const lv = host.wallBaseLevels[pendingCrash.levelIndex];
                v.resumeLevelName = lv?.name ?? `第 ${pendingCrash.levelIndex + 1} 关`;
                host.phase.openModal('resume-confirm');
                host.emitOverlay(true);
            }
        }
        // `[WXG-T-1163]` 真机压测抄录柄：仅调试许可环境挂载，线上包（debugAllowed=false）零挂载。
        if (host.debugAllowed) {
            const handle: Ux04Like = {
                start: (tag?: string): void => {
                    host.play.setDebugInfo(true);
                    let probe = host.perfProbe;
                    if (!probe) { probe = new ShellPerfProbe(); host.perfProbe = probe; }
                    probe.startStress(tag ?? 'default', host.ux04MoveCount());
                },
                stop: (): StressSummary | null => host.perfProbe?.stopStress() ?? null,
                report: (): StressSummary | null => host.perfProbe?.lastStressSummary() ?? null,
                line: (): string => { const s = host.perfProbe?.lastStressSummary() ?? null; return s ? formatStressLine(s) : ''; },
            };
            host.ux04 = handle;
            (globalThis as Record<string, unknown>).__ux04 = handle;
            // `[WXG-T-1180]` LV-04 样本环 + 抄录柄：ring 住此闭包（release 零创建零订阅）；
            // push 仅过关/失败事件驱动，非热路径。旧形状 payload（无新字段）经兜底不崩。
            const ring = new TimingSampleRing();
            const pushSample = (outcome: 'cleared' | 'failed') => (payload: unknown): void => {
                const p = (payload ?? {}) as { levelId?: string; elapsedMs?: number; taps?: number; actions?: number; timeTotal?: number; firstClear?: boolean };
                ring.push({ uid: p.levelId ?? '', outcome, elapsedMs: p.elapsedMs ?? 0, taps: p.taps ?? 0, actions: p.actions ?? 0, timeTotal: p.timeTotal ?? 0, firstClear: p.firstClear ?? false, ts: host.clock() });
            };
            host.eventOffs.push(events.on('level:cleared', pushSample('cleared')), events.on('level:failed', pushSample('failed')));
            const lv04: Lv04Like = { rows: (): string => ring.rows(), count: (): number => ring.count(), clear: (): void => ring.clear() };
            host.lv04 = lv04;
            (globalThis as Record<string, unknown>).__lv04 = lv04;
            // `[WXG-T-1365]` 真机清档 debug 腿：release 包（debugAllowed=false）零挂载。
            const resetSave: ResetLike = () => this.debugResetSave();
            host.resetSave = resetSave;
            (globalThis as Record<string, unknown>).__resetSave = resetSave;
        }
        // `[WXG-T-1360]` 首屏若在主菜单 ⇒ 入队并弹出首条未读通知（单槽最多 1 条）。
        if (host.phase.screen === 'menu') {
            host.refreshProgressive();
            host.pumpMetaNotice();
        }
    }

    /**
     * `[WXG-T-1365/1366]` 真机清档 debug 腿（仅 `debugAllowed` 调用）：优先网关 `doc.erase`
     * （env flag 门）；未开/老网关回退 `doc.batchSave` 写回默认空档。成功后停云同步并清本地
     * 存档键（含 sync 标记 / 崩溃快照），下次冷启即 L01 清档首启帧。云端失败/超时 ⇒ 不清本地。
     */
    async debugResetSave(): Promise<ResetResult> {
        const host = this._host;
        if (!host.debugAllowed) return { ok: false, cloud: false, cleared: [] };
        const cloud = host.cloudSync;
        let cloudWrote = false;
        if (cloud) {
            const ok = await cloud.debugResetCloudSaves();
            if (!ok) return { ok: false, cloud: true, cleared: [] };
            cloudWrote = true;
        }
        // 旧内存档不得在重启前被再次写回（tick / onPause / dispose 均不再触云）。
        host.cloudSync = null;
        const cleared = this.localResetKeys();
        const storage = host.services?.storage;
        if (storage) {
            for (let i = 0; i < cleared.length; i += 1) storage.remove(cleared[i]!);
        }
        return { ok: true, cloud: cloudWrote, cleared };
    }

    /** 玩家「重置游戏」（设置弹窗确认后调用，release 可用）：实现见 `../user-reset.ts`；防重入 + 置待重启门。 */
    async resetGame(): Promise<ResetResult> {
        if (this._resetInFlight) return { ok: false, cloud: false, cleared: [] };
        this._resetInFlight = true;
        try {
            return await runUserReset(this._host, () => { this._resetPending = true; });
        } finally {
            this._resetInFlight = false;
        }
    }

    /** 清档需删的本地键：进度/元数据/备份/崩溃快照 + 两个同步标记（`SyncedSaveStore._metaKey`）。 */
    localResetKeys(): string[] {
        return computeLocalResetKeys(this._host.saveKey, this._host.metaKey);
    }
}
