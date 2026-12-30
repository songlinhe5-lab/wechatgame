/**
 * BeadsShellViewData — 壳层菜单视图数据单实例（`[WXG-T-1409]` Wave F5b 剥离自 beads-shell.ts
 * 原 L304–484 `_viewData` 字面量）。构造期一次分配的可变单实例（⛔ 每帧重建）：
 * `buildRenderModel` 热路径只就地覆写字段、零新增分配。字段初值、注释与单实例语义与原宿主逐字一致。
 * 本模块 ⛔ 反引宿主、⛔ 同级 runtime 互引（仅 `import type`）。
 */

import type { ModalPhase } from '@wxgame/framework';
import { FACET4_STYLE_ID, BEAD_SIZE_DEFAULT } from '../../config/tuning/bead-style.js';
import type { MenuAnchors } from '../../config/tuning/menu-wall.js';
import type { AllPowerupType, PowerupLoadout } from '../../config/tuning/gameplay-powerups.js';
import type { BeadsLevelRaw } from '../../config/data-contract.js';
import type { AnnouncementEntry } from '../../config/announcements.js';
import { DEFAULT_SKIN_ID } from '../../config/skins/registry.js';
import { DEFAULT_MAT_VARIANT, type TableMatVariant } from '../../config/skins/mat-variants.js';
import { DEFAULT_VFX_THEME_ID } from '../../config/vfx-themes.js';
import type { PowerupInventory } from '../../systems/powerup-inventory.js';
import type { PowerupLevels } from '../../systems/powerup-upgrade.js';
import type {
    ApprenticeStudyView,
    DetailArtisanOrderView,
    GalleryModalTab,
    MetaBossState,
    MetaButton,
    MetaNoticeBubbleView,
    MetaOverlay,
    MetaViewData,
    SigninModalTab,
    SkinConfirmMode,
    SkinsTabKind,
} from '../../view/meta-types.js';
import type { RankPanelView } from '../../systems/rank-panel.js';
import type { GalleryRightTab, ProgressiveUnlockState } from '../../systems/progressive-unlock.js';

/** 壳层 `_viewData` 单实例结构类型（= 原宿主字面量的推断类型，逐字等价）。 */
export type BeadsShellViewData = ReturnType<typeof createBeadsShellViewData>;

/** 原宿主 `_viewData` 字面量的工厂：每次调用返回一个新的可变单实例（宿主构造期只调一次）。 */
export function createBeadsShellViewData() {
    return {
        stamina: 0,
        staminaMax: 0,
        heartAdsLeft: 0,
        heartAdUsable: true,
        staminaNextRegenSec: 0,
        coins: 0,
        overlay: 'none' as MetaOverlay,
        signinDay: 0,
        /** `[WXG-T-280]` 逐机菜单锚：init 算定一次全程不改；绘制/命中双腿共读同一引用；未 init ⇒ 兜底锚定档（⛔ 无第二套几何）。 */
        anchors: undefined as MenuAnchors | undefined,
        canClaim: false,
        bgmMuted: false,
        debugInfo: false,
        debugGuides: false,
        debugPlaytest: false,
        debugAllowed: true,
        // `[WXG-T-445]` Debug 触点探针（缺省无 ⇒ 渲染层零指令）。
        tapTrace: undefined as { x: number; y: number; label: string } | undefined,
        ghostSymbol: false,
        // [WXG-T-1151 DEC-2] 智能续选回显（默认开；运行期由 _metaViewData 从 getter 刷）。
        smartAutoSelect: true,
        sfxMuted: false,
        // `[WXG-T-470/471/472]` 批 1 派生投影字段（初始化占位，_metaViewData 运行期赋值）。
        totalStars: 0,
        clearedCount: 0,
        reduceMotion: false,
        largeText: false,
        vibrate: true,
        // EP11-S5 行4 两钮（初值 = 默认档，真实值每帧从 play getter 覆盖）。
        beadStyle: FACET4_STYLE_ID,
        beadSize: BEAD_SIZE_DEFAULT,
        // EP12-S8 行4 第三钮（初值 = 默认肤，真实值每帧从 play getter 覆盖）。
        skinId: DEFAULT_SKIN_ID,
        matVariant: DEFAULT_MAT_VARIANT as TableMatVariant,
        /** `[WXG-T-1357]` 光效托盘主题与 S12 良工 9 折券余额投影（每帧从 play / meta 覆写）。 */
        vfxThemeId: DEFAULT_VFX_THEME_ID as string,
        stampDiscountTickets: 0,
        /** `[WXG-T-314]` 选关页转场不透明度（`[WXG-T-1220]` 退役：恒 undefined，动效改走 `modalState`/`modalProgress`）。 */
        pageFade: undefined as number | undefined,
        /** `[WXG-T-1220]` 菜单弹窗 Q 弹相位/进度投影（每帧由 `_metaViewData` 覆写；无弹窗 = undefined）。 */
        modalState: undefined as ModalPhase | undefined,
        modalProgress: undefined as number | undefined,
        /** `[WXG-T-340]` 选关页空带大关名（每帧由 `_metaViewData` 按 `ARCS[页].title` 覆写）。 */
        chapterTitle: undefined as string | undefined,
        resumeLevelName: undefined as string | undefined,
        resumeRemainingSec: undefined as number | undefined,
        resumeIsSprint: false,
        levelCount: 0,
        currentLevelIndex: 0,
        maxUnlockedLevel: 1,
        starsByLevel: [] as readonly number[],
        // 陈列序映射（每帧只读引用；表由 _wallSlotsFor() 一次性缓存）。
        wallSlots: [] as readonly number[],
        // 槽位 → 关卡引用（T-2B 缩略聚合的 pattern 入口；与 wallSlots 同批缓存，每帧只读）。
        wallLevels: [] as readonly (BeadsLevelRaw | undefined)[],
        // `[WXG-T-1179]` 槽位 → 难/超难角标（与 wallSlots 同批缓存，每帧只读）。
        wallTierBadges: [] as readonly (string | undefined)[],
        // `[WXG-T-345]` S-4 只读告知件（由 `_refreshArcGate` 在非帧事件里写；⛔ 每帧算）。
        // 默认 = 首章口径（无阻断 ⇒ 章开、不建进度件）；⛔ 造 `0/0`。
        arcTicketOpen: true,
        // C 拍定「不创建」= `undefined`（⛔ 存 0/0）：门槛有值才表示该页有进度件。
        arcStarGot: undefined as number | undefined,
        arcStarNeed: undefined as number | undefined,
        // 走马灯 = 大关页（EP13-S4）：代表关 = 该大关解锁内第一个 0 星关（`[WXG-T-913]`，全通回落 boss），
        // 图 = `ARCS[页].textureId`；木牌关名 = 大关名（`carouselTitle`）。
        carouselLevel: undefined as BeadsLevelRaw | undefined,
        carouselTitle: undefined as string | undefined,
        carouselSeqLabel: undefined as string | undefined,
        carouselState: undefined as MetaBossState | undefined,
        // `[2026-11-20]` 橱窗展品 = 本大关 boss 关珠面缩略（纹理腿退场；空页 = undefined）。
        carouselArtLevel: undefined as BeadsLevelRaw | undefined,
        carouselPeerArtLevel: undefined as BeadsLevelRaw | undefined,
        // `[WXG-T-1006]` 展品上色进度（0..1，已通关小关 / 总小关；视图自下而上置灰）。
        carouselProgress: 0,
        carouselPeerProgress: 0,
        carouselDx: 0,
        carouselT: 0,
        carouselPeer: undefined as BeadsLevelRaw | undefined,
        carouselPeerTitle: undefined as string | undefined,
        carouselPeerSeqLabel: undefined as string | undefined,
        carouselPeerState: undefined as MetaBossState | undefined,
        carouselPeerSign: undefined as (-1 | 1) | undefined,
        carouselComingSoon: false,
        carouselPeerComingSoon: false,
        // [BD-62] 边界可见性（每帧由 `_metaViewData` 覆盖）。
        carouselFirst: false,
        carouselLast: false,
        // `[WXG-T-490]` 起点页口径（每帧由 `_metaViewData` 覆盖）：初值 = 起点页 ⇒ 主钮文案逐字不变。
        carouselOnStartPage: true,
        startLevelSeq: 0,
        studioEnabled: false,
        /** 按下态：`hitTestMeta` 返回的缓存钮引用（每帧由 `_readMenuInput` 覆盖，零分配）。 */
        pressed: null as MetaButton | null,
        /** `[WXG-T-935]` 设置可视窗滚动量（每帧由 `_metaViewData` 从同名字段投影）。 */
        settingsScroll: 0,
        /** `[WXG-T-432]` 好友榜面板视图（每帧由 `_metaViewData` 覆盖；关档 = undefined）。 */
        rank: undefined as RankPanelView | undefined,
        // `[WXG-T-601]` 关卡详情弹窗（选关卡卡 → 详情 → 开始）：详情目标关（-1 = 未开，
        // `pick-level` 置位 / `back`·`start-detail` 清零；level 引用每次置位时从
        // `_wallBaseLevels` 解析 —— 视图 ⛔ 自查关表）。
        detailLevelIndex: -1,
        detailLevel: undefined as BeadsLevelRaw | undefined,
        /** `[WXG-T-602]` 详情副标题用大关名（`pick-level` 时按 `ARCS[levelsArc].title` 投影）。 */
        detailChapterTitle: undefined as string | undefined,
        /** `[WXG-T-1135]` 详情双标签的难度文案（`difficultyOf().label`，色数口径）。 */
        detailTierLabel: undefined as string | undefined,
        /** `[WXG-T-1179]` 详情橱窗说明行的精确色数/总豆数（`difficultyOf().c/.n`，同批投影）。 */
        detailColorCount: undefined as number | undefined,
        detailBeadCount: undefined as number | undefined,
        /** `[WXG-T-1343]` 演示选关态（`pick-level` 时按 `_levelsPurpose` 投影；视图据此把 CTA 改「看演示」）。 */
        detailDemo: false,
        // `[WXG-T-1231]` 详情木牌匠人订单胶囊（仅该关已 3★ 且非演示入口时投影；零热区只读）。
        detailArtisanOrder: undefined as DetailArtisanOrderView | undefined,
        // `[WXG-T-1344]` 详情最底行随机教学提示（每次 `pick-level` 用 services.rng 抽一行投影）。
        detailTip: undefined as string | undefined,
        /** `[ux v1.57]` 装扮馆二次确认弹窗目标下标与模式。 */
        skinConfirmIndex: -1,
        skinConfirmMode: undefined as SkinConfirmMode | undefined,
        /** `[WXG-T-1331]` 装扮馆当前页签 / 页码（纯 UI 瞬态投影，缺省 `'bead-style'` / 0）。 */
        skinsTab: 'bead-style' as SkinsTabKind,
        skinsPage: 0,
        // `[WXG-T-1362]` 道具升级兼容门投影槽（缺省 `false` ⇒ 旧 3 页签零漂移）。
        powerupUpgradeEnabled: false,
        powerupLevels: undefined as PowerupLevels | undefined,
        powerupInventory: undefined as PowerupInventory | undefined,
        activePowerupSlots: undefined as PowerupLoadout | undefined,
        powerupSwapPendingSlot: null as 0 | 1 | 2 | null,
        powerupSwapPendingType: null as AllPowerupType | null,
        powerupConfirmType: null as AllPowerupType | null,
        // `[WXG-T-1191]` 材质试用钮投影槽（`_metaViewData` 每帧就地覆写，零分配）。
        materialTrialAdsLeft: 0,
        trialBeadStyle: null as string | null,
        galleryArcIndex: 0,
        galleryArcCount: 0,
        galleryArcTitle: undefined as string | undefined,
        galleryArcCleared: 0,
        galleryArcTotal: 0,
        galleryTotalCleared: 0,
        galleryTotalLevels: 0,
        galleryTotalStars: 0,
        galleryMaxStars: 0,
        gallerySlots: [] as readonly number[],
        galleryLevels: [] as readonly (BeadsLevelRaw | undefined)[],
        galleryCardLevelIndex: -1,
        galleryCardLevel: undefined as BeadsLevelRaw | undefined,
        galleryCardChapterTitle: undefined as string | undefined,
        galleryCardSeq: 0,
        galleryCardTierLabel: undefined as string | undefined,
        galleryCardColorCount: 0,
        galleryCardBeadCount: 0,
        galleryCardBestStars: 0,
        galleryCardBestSettle: 0,
        galleryCardFirstClear: undefined as MetaViewData['galleryCardFirstClear'],
        galleryPreviewStyle: FACET4_STYLE_ID,
        galleryOwnedStyles: [] as readonly boolean[],
        galleryLockedHint: '',
        galleryShareHint: '',
        // `[WXG-T-1190]` 每日投影（初值 `null` = 无 meta；`_refreshDaily` 就地覆写缓存对象引用）。
        daily: null as MetaViewData['daily'],
        // `[WXG-T-1265]` 公告投影（`_cachedVisibleAnnouncements` 引用，每帧只读赋值，零分配）。
        announcements: [] as readonly AnnouncementEntry[],
        announcementsVisible: false,
        // `[WXG-T-1265]` 玩家昵称（每帧从 `meta.nickname` 投影；无 meta ⇒ 空串）。
        nickname: '',
        // `[WXG-T-1265]` 通用提示弹窗（reject 时一次性写入，视图只读）。
        noticeAlertTitle: '' as string,
        noticeAlertMessage: '' as string,
        // `[WXG-T-1335 · P3-C4]` 阶段 3 终装投影槽（`_metaViewData` 每帧就地覆写，零分配）。
        shopCat: undefined as MetaViewData['shopCat'],
        shopCatTimeSec: 0,
        catStyleSet: undefined as MetaViewData['catStyleSet'],
        signinTab: 'calendar' as SigninModalTab | undefined,
        dailyPrep: undefined as MetaViewData['dailyPrep'],
        galleryTab: 'wall' as GalleryModalTab,
        stamps: undefined as MetaViewData['stamps'],
        stampsPage: 0,
        // `[WXG-T-1360 · spec §2.3]` 渐进 UI 只读投影槽（缺省与旧版逐指令一致）。
        progressiveUnlock: false,
        unlockFlags: undefined as ProgressiveUnlockState | undefined,
        activeMetaNotice: null as MetaNoticeBubbleView | null,
        galleryRightTab: 'stamps' as GalleryRightTab,
        apprenticeStudy: null as ApprenticeStudyView | null,
        showL09StampsTransitionBubble: false,
        apprenticeSummaryBadge: '',
    };
}
