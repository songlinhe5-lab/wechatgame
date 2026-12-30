/**
 * MetaView 的数据契约（WXG-T-420 T7 自 `meta-view.ts` 切出，⛔ 不改语义）。
 *
 * 视图侧唯一入参形状：{@link MetaViewData} 由 shell 每帧只读投影（L5：视图不持状态、不回写）；
 * {@link MetaButton} / {@link MetaLayout} 是「绘制与命中同一份几何」的载体（§20-4 精神）。
 * 版式在 `meta-layout.ts`，控件画法在 `meta-widgets.ts`，页面在 `meta-menu.ts` /
 * `meta-levels-page.ts`，装配门面 = `meta-view.ts`。
 */

import type { BeadSizeKind } from '../config/tuning/bead-style.js';
import type { AllPowerupType, PowerupLoadout } from '../config/tuning/gameplay-powerups.js';
import type { ShopCatStyleSet } from '../config/tuning/menu-shop-cat.js';
import type { TableMatVariant } from '../config/skins/mat-variants.js';
import type { MenuAnchors } from '../config/tuning/menu-wall.js';

import type { ModalPhase } from '@wxgame/framework';
import { type BeadsLevelRaw } from '../config/data-contract.js';
import type { RankPanelView } from '../systems/rank-panel.js';
// `[WXG-T-1265]` 公告条目形状（壳层裁剪后的只读投影，视图 ⛔ 持状态 L5）。
import type { AnnouncementEntry } from '../config/announcements.js';
// `[WXG-T-1360 · spec §2.3]` 渐进 UI 只读投影契约（类型仅引用，⛔ 视图持状态）。
import type { GalleryRightTab, MetaNoticeKind, ProgressiveUnlockState } from '../systems/progressive-unlock.js';
import type { ApprenticeRank } from '../systems/apprentice-track.js';
import type { PowerupInventory } from '../systems/powerup-inventory.js';
import type { PowerupLevels } from '../systems/powerup-upgrade.js';
/**
 * 菜单侧呈现态。`skins`（**WXG-T-363**）= 装扮馆弹窗（与 `signin` / `settings` 同一
 * {@link overlayPlate} 容器）；入口 = 顶栏中档 `open-skins`（ux-spec §3.8 · 提案 P4-甲，
 * 由 **WXG-T-365** 自设置弹窗行5 左格上提）。
 */
export type MetaOverlay =
    | 'none'
    | 'signin'
    | 'settings'
    | 'levels'
    | 'skins'
    | 'skin-confirm'
    | 'level-detail'
    | 'stamina-empty'
    | 'gallery'
    | 'gallery-card'
    /** `[WXG-T-1445]` 全屏海报预览确认弹层（点「分享海报」先全屏展示，再点「确认分享」或「返回」）。 */
    | 'poster-preview'
    /** `[WXG-T-1190 · TODO-MT-04]` 每日挑战弹窗（Q2=A，叠主菜单，木牌 = 关卡详情同款）。 */
    | 'daily'
    /** `[WXG-T-1265]` 公告弹窗（tall 模版 / 1 钮「知道了」/ 右上 ✕ / 牌外关闭）。 */
    | 'announcements'
    /** `[WXG-T-1265]` 通用提示弹窗（short 模版 / 1 钮「知道了」/ 右上 ✕，昵称违规回落腿）。 */
    | 'notice-alert'
    /** `[2026-12-15]` 残局续玩确认弹窗（medium 模版 / B 类双钮：放弃 / 继续上一局）。 */
    | 'resume-confirm'
    /** 玩家「重置游戏」二次确认弹窗（medium 模版 / B 类双钮：取消 / 确认重置）。 */
    | 'reset-confirm';

/**
 * `[WXG-T-1220 §3.2-6]` 装扮确认弹窗档位：`buy` = 三钮（取消 / 试用 / 确认购买）、
 * `equip` = 二钮（取消 / 确认穿戴）。绘制（`drawSkinConfirmPage`）与命中（`metaLayout` /
 * `hitTestMeta` 末参）**必须同读此档** ⇒ ⛔ 不留幽灵热区（§20-4）。
 */
export type SkinConfirmMode = 'buy' | 'equip' | 'buy-mat' | 'buy-vfx' | 'upgrade-powerup';

/**
 * `[WXG-T-1231]` 关卡详情木牌**只读**匠人订单胶囊的数据（shell 开详情时按当关派单投影）。
 * `completed` = 该关徽记是否已记（`MetaState.hasArtisanOrder`）⇒ 烫金「匠人徽记」vs 暖木「匠人订单」双态。
 */
export interface DetailArtisanOrderView {
    readonly title: string;
    readonly desc: string;
    readonly completed: boolean;
}

/** Everything the meta screens draw, assembled read-only by the shell. */
export interface MetaViewData {
    readonly stamina: number;
    readonly staminaMax: number;
    /**
     * 今日还剩几次「广告加心」（§3.14 v1.80 日限）。`undefined` = 未接线（旧字面量 / 无 meta）
     * ⇒ 资源条只显示 `心 n/n`，⛔ 不显示次数。
     */
    readonly heartAdsLeft?: number;
    /**
     * 广告加心能力是否开启（`false` = 位级空位/未接线 ⇒ 体力不足弹窗屏蔽看视频提示与入口；
     * 缺省 / `true` = 按原口径，兼容旧字面量与无能力宿主）。
     */
    readonly heartAdUsable?: boolean;
    /** 距离下次自然恢复 1 点体力的剩余秒数（缺省 = 0）。 */
    readonly staminaNextRegenSec?: number;
    readonly coins: number;
    readonly overlay: MetaOverlay;
    /**
     * `[WXG-T-1220]` 包 2：菜单弹窗 Q 弹动效相位（壳 `_menuModal` 投影；缺省 = `open`）。
     * 视图侧只读（L5），命名守 §20-3（恒名 `modalState`）。
     */
    readonly modalState?: ModalPhase;
    /** `[WXG-T-1220]` 包 2：动效进度 0→1（与 `modalState` 同源；缺省 = 1 稳态）。 */
    readonly modalProgress?: number;
    /**
     * `[WXG-T-314]` 选关页转场不透明度（0..1，缺省 = 无转场）。底页恒为主菜单：
     * 0 = 只见菜单、1 = 只见整页（且等于无转场帧）⇒ 金样本 / 封箱基线零漂移。
     */
    readonly pageFade?: number;
    /**
     * `[WXG-T-340]` 选关页空带大关名（`levels-spec §11.4` R1：shell 按 `ARCS[页].title` 塞入，
     * ⛔ 视图不查表、⛔ 不借 boss 关派生 `title` 作第二通道）。缺省 / 空串 ⇒ 空带留白，
     * **不创建文本节点**（R2，兜底不猜测）。
     */
    readonly chapterTitle?: string;
    /** 当日签到格（`claims % 7`）。 */
    readonly signinDay: number;
    readonly canClaim: boolean;
    // settings overlay（复用 S9 开关集，ux-spec v1.7 §2；debug-info 为 v1.19 菜单侧同串值入口）
    readonly bgmMuted: boolean;
    readonly sfxMuted: boolean;
    readonly reduceMotion: boolean;
    readonly largeText: boolean;
    readonly vibrate: boolean;
    readonly debugInfo: boolean;
    /** 设置 Debug 开关：菜单上画安全区顶 / 胶囊底 / 安全区底三条标定线。 */
    readonly debugGuides: boolean;
    /** 试玩全开开关：所有关卡全开 + 5× 宽时间 + 无限体力 + 扩展底槽直通。 */
    readonly debugPlaytest?: boolean;
    /** 宿主环境是否允许暴露调试入口（默认 true；release 构建传 false 隐藏调试设置项）。 */
    readonly debugAllowed?: boolean;
    /**
     * `[WXG-T-445]` Debug 下的**触点探针**：最近一次菜单点击被判定到的设计坐标 + 命中的钮 id。
     * 显示成十字 + 圆环 ⇒ 与手指实际位置一比即可分辨「热区画错」还是「手指→设计坐标换算偏了」。
     * **可选**：缺省 = 不画（金样本 / 正常帧零指令）。
     */
    readonly tapTrace?: { readonly x: number; readonly y: number; readonly label: string };
    /**
     * `[WXG-T-434]` E4 幽灵符号开关（只住暂停面板行5；此处保留同串值入口）。
     * **可选**：缺省 = 关（旧夹具 / 旧调用方免填，判读处一律 `=== true`）。
     */
    readonly ghostSymbol?: boolean;
    /** [WXG-T-1151 DEC-2] 智能续选开关回显（缺省 = 开，判读用 `!== false`）。 */
    readonly smartAutoSelect?: boolean;
    /** EP11-S5 行4 两钮的菜单侧同串值入口（与暂停面板共读同一对 game getter ⇒ 两入口恒一致）。 */
    readonly beadStyle: string;
    readonly beadSize: BeadSizeKind;
    /** EP12-S8 行4 第三钮回显（与暂停面板共读同一 game getter ⇒ 两入口恒一致）。 */
    readonly skinId: string;
    /** `[WXG-T-1465]` 台面垫一期 A/B/C 款型（设置页切换、装扮馆预览、海报复用）。 */
    readonly matVariant?: TableMatVariant;
    /** `[WXG-T-1357]` 光效托盘主题 id 与 S12 良工 9 折券余额（壳层每帧只读投影）。 */
    readonly vfxThemeId?: string;
    readonly stampDiscountTickets?: number;
    // levels overlay + 主菜单作品墙（选关，#1 · WXG-T-180；EP12-S6 上提进主菜单）——均每帧只读引用，不分配。
    readonly levelCount: number;
    /**
     * 当前关（0-based）= **解锁范围内第一个 0 星关**；全通 ⇒ 回落最高解锁关（进度前沿）。
     * `[WXG-T-912]` 用户令：高亮跟「该打哪一关」走，⛔ 不跟最后载入关（回放旧关后不漂回旧关）。
     */
    readonly currentLevelIndex: number;
    /** 最高解锁关（1-based）。索引 < maxUnlockedLevel 的关可点。 */
    readonly maxUnlockedLevel: number;
    /** 每关历史星（0-based 索引；稀疏时视图按 `?? 0`）。引用不拷贝。 */
    readonly starsByLevel: readonly number[];
    /**
     * **陈列序映射**（EP12-S6 Deliverable 2）：`wallSlots[槽位] = 关表 0-based 索引`。
     * 单源在 shell（按 `difficultyOf()` 的 DI **升序**、tie 关号升序 ⇒
     * `menu-architecture §3.3` / `level-difficulty §5.2` 九关墙序）；视图**只读引用**，
     * ⛔ 不排序、不拷贝、不持有（L5）。越界槽（`n > WALL_CAPACITY` 的溢出未实现 = S6 Out /
     * 关表短于槽）⇒ `undefined` ⇒ 画虚线空槽。主菜单与 `levels` overlay **共读同一张表**（单序口径）。
     */
    readonly wallSlots: readonly number[];
    /**
     * **槽位 → 关卡引用**（`wallLevels[槽位] = BeadsLevelRaw`，与 {@link wallSlots} 同序同长）。
     * EP12-S6 · T-2B 进场：珠拼缩略需要**关卡 `pattern` 本体**才能聚合（T-1 §3.1）。
     * ⚠ 视图侧**不得**自己 `import { LEVELS }`：宿主可下传自定义关表（`beads-shell.ts::_wallBaseLevels`
     *   判例），视图直读全局关表会与 `play` 实际所用关表漂移 ⇒ 陈列序对、画错图。
     * 表同样由 shell **一次性缓存**（随 `wallSlots` 同批重建）；本字段是每帧只读引用，
     * ⛔ 不拷贝、不持有、不排序（L5）。
     */
    readonly wallLevels: readonly (BeadsLevelRaw | undefined)[];
    /**
     * `[WXG-T-1179]` **槽位 → 难/超难角标文案**（与 {@link wallSlots} 同序同长）：
     * tier≥2 ⇒ `DIFFICULTY_TIERS.LABELS[tier]`，否则 `undefined`。shell 随墙序**一次性缓存**重建
     * （`beads-shell.ts::_wallSlotsFor`），每帧只读引用，⛔ 每帧 `difficultyOf`、⛔ 视图自查关表（L5）。
     * optional ⇒ 旧测试字面量免补；缺省 ⇒ 零角标命令。
     */
    readonly wallTierBadges?: readonly (string | undefined)[];
    /**
     * `[WXG-T-345]` **章入口闸门**只读布尔（S-4；`ux v1.10 §4.1（3-补）` 的「章锁态」）。
     * = 该章页门票成立 ∨ 既有推进位已越过章首（棘轮 I7）；首章无前置 ⇒ `true`。
     *
     * `[WXG-T-921]` 视图侧**不再消费**本字段：门票腿已并入 shell 的解锁前沿
     * （`_unlockedFrontier`，T-920）⇒ 选关格锁判据只剩 `maxUnlockedLevel` 一套。
     * 本字段保留为 shell 入口闸门 / 测试观测信号（`_openLevelsFromMenu` 读它）。
     * ⚠ 视觉呈现（是否画锁、画在哪）归美术批；本字段只给判断，⛔ 新热区、⛔ 弹窗。
     * 缺省（旧调用方 / 合成数据）⇒ `undefined`。
     */
    readonly arcTicketOpen?: boolean;
    /**
     * `[WXG-T-345]` **累计星进度件 已得/门槛**（S-4；`ux v1.11 §4.1` 甲臂）的分子 / 分母，**只读**。
     * 已得 = 该章历史最高星求和；门槛 = 满星容量 − floor(关数 × 2 / 3)（1–2 关短章 = 关数）。
     *
     * ⚠ **取值归属**（C 拍定）：恒指**阻断该页入口的上一章**（⛔ 被锁页自身：它恒 0★、无色可读）。
     * ⚠ **不创建**：门槛=0 / 首章无阻断 / 门票已达成 / 入口已得 ⇒ 两个字段均为 `undefined`
     * （⛔ 造 `0/0`）——「有进度件」的唯一标志 = `arcStarNeed !== undefined`。
     * ⚠ **落码读数**：现只渲染**一处** —— 选关页空带章名下方（`LEVELS_NAV_H / 2` 派生），数字直拼
     * `★ n/门槛`（与顶栏 `❤ n/n` 同族，⛔ 新文案令牌）。WXG-T-346 原有的「走马灯木牌次行」那条腿，
     * 已由 `[WXG-T-598]`（2026-11-07 用户令「应该是关序『第 N 关』」）换成关序 ⇒ **木牌不再消费本组**。
     * 锁图元未画：字段仅在未达成时创建 ⇒ 锁恒真、零信息量；位置与尺寸待 art 批（`§8.2 TODO-11`）。
     * 文案前缀 / 字号的视觉微调仍归 art 批（`§8.2 TODO-8`）。
     */
    readonly arcStarGot?: number;
    readonly arcStarNeed?: number;
    /**
     * **走马灯作品图位**（`[WXG-T-281]` 用户裁定：走马灯中间只展示作品图、未通关置灰、点图进选关）：
     * `carouselLevel` = 当前陈列关 —— `[WXG-T-913]` 起 = **本大关解锁范围内第一个 0 星关**（与
     * `currentLevelIndex` 同口径；全通 / 未解锁 ⇒ 回落大关收尾关 boss），用户 2026-11-12 令
     * 「主界面展示的应该是曼陀罗第三关，也就是推到的 0 星关」；**每帧零 `difficultyOf`**。
     * 无可陈列 ⇒ `undefined` ⇒ 虚线空槽。与 {@link wallLevels} 同理 ⇒ 视图 ⛔ 不 `import { LEVELS }`。
     */
    readonly carouselLevel: BeadsLevelRaw | undefined;
    /**
     * `[WXG-T-913]` 木牌关名 = **大关名**（`ARCS[页].title`，如「曼陀罗」）。陈列关变成中途小关后，
     * 小关自身没有展示名 ⇒ 关名由大关供给；缺省 ⇒ 视图回落 `carouselLevel.title`（旧合成数据兼容）。
     */
    readonly carouselTitle?: string;
    /**
     * `[WXG-T-914]` 木牌**第二行状态词**（缺省 ⇒ 视图照旧画 `第 {陈列关} 关`）：
     * 本章全通 ⇒「已通关」、整章未解锁 ⇒「未开启」；只在「陈列关回落 boss」时供给
     * （有在推的关 ⇒ 恒关序）。值来自 `COPY_TOKENS.plate_arc_*_label`。
     */
    readonly carouselSeqLabel?: string;
    /**
     * `[WXG-T-280]` 逐机落位锚（菜单链，落地单 §2）。shell 在 init/resize 时经
     * `menuAnchors()` 算定一次并恒存 ⇒ 每帧只读引用（⛔ 不得逐帧新建，L5/零分配）。
     * 不传（旧调用方/单测）⇒ 走模块级 {@link DEFAULT_MENU_ANCHORS}（SAFE 常量兑底的锚定档；
     * 第十四批静态档版面已整体退场，⛔ 不再存在第二套菜单几何）。
     * 绘制与 `hitTestMeta` **必须共读同一对象**。
     */
    readonly anchors?: MenuAnchors;
    /**
     * `[WXG-T-280]` Boss 位三态（缺省视图按在册数据推定：有卡=cleared，有解锁=pushing，余=locked）。
     */
    readonly carouselState?: MetaBossState;
    /**
     * `[2026-11-20]` 当前大关页的橱窗展品 = **大关收尾关（boss）的珠面缩略**。
     * 用户令：「主界面的 boss 关图案已经取消纹理展示，而是用 boss 关珠面缩略图展示」。
     * shell 按 `ARCS[页].levelRefs` 末区间取关本体，⛔ 视图不查表；空橱窗页 ⇒ `undefined`。
     */
    readonly carouselArtLevel?: BeadsLevelRaw;
    /** 相邻大关页的橱窗展品（同上，按 `ARCS[相邻页]` 的 boss 关取）。 */
    readonly carouselPeerArtLevel?: BeadsLevelRaw;
    /**
     * `[2026-11-20 · WXG-T-1006]` 当前大关页的完成进度（0..1，已通关小关 / 总小关）。
     * 视图按此**自下而上**给展品上色（未达部分置灰，用户令「图案按照进度等比例上下设置灰色」）。
     * 缺省 ⇒ 视图按 `carouselState` 推定（pushing 0，其余 1）。
     */
    readonly carouselProgress?: number;
    /** 相邻大关页的完成进度（同上，⛔ 不借用主车进度）。 */
    readonly carouselPeerProgress?: number;
    /**
     * 走马灯视觉偏移（设计 px，正 = 内容右移）。`reduceMotion` 时视图忽略它，改用 {@link carouselT} 淡变。
     * 缺省 0。
     */
    readonly carouselDx?: number;
    /** 0..1，朝相邻项走了多少。木牌文字按它做两段淡变。缺省 0。 */
    readonly carouselT?: number;
    /** 正在露出的相邻项。没有则不画。`[WXG-T-913]` 陈列关 = 该页解锁内第一个 0 星关（全通回落 boss）。 */
    readonly carouselPeer?: BeadsLevelRaw;
    /** `[WXG-T-913]` 相邻大关页木牌关名（大关名；缺省 ⇒ 回落 `carouselPeer.title`）。 */
    readonly carouselPeerTitle?: string;
    /** `[WXG-T-914]` 相邻大关页木牌第二行状态词（同主车口径；缺省 ⇒ `第 N 关`）。 */
    readonly carouselPeerSeqLabel?: string;
    readonly carouselPeerState?: MetaBossState;
    /** 相邻项在哪一侧：+1 在右（下一项），-1 在左。缺省按 `carouselDx` 的符号猜。 */
    readonly carouselPeerSign?: -1 | 1;
    /** 下标 = `ARC_OPEN_MAX` 的空橱窗。中间置灰花，木牌写「敬请期待」。 */
    readonly carouselComingSoon?: boolean;
    /**
     * `[BD-62]` 走马灯**边界可见性**：首张 = 无上一可翻，末张 = 无下一可翻。
     * 用户 2026-10-19 定的设计预期：「末张卡应左边有按钮、右边按钮消失」（首张对称）。
     * 旧行为 = 两端按钮**一直画**，点了被 `_nudge` clamp 掉 → 看着能点实际无反应。
     * 只影响**绘制**；热区表按 anchors 缓存（不能按数据裁），且边界处本就零效果 ⇒ 不可见热区为无害空点。
     */
    readonly carouselFirst?: boolean;
    readonly carouselLast?: boolean;
    readonly carouselPeerComingSoon?: boolean;
    /**
     * `[WXG-T-490]` 走马灯是否停在**起点页**（= 续玩关所属大关页，`menu-architecture §5.4` 条 4）。
     * 壳比较 `offset` 与起点页号得出；视图零语义只读。
     * **可选**：缺省（旧调用方 / 夹具）= 起点页 ⇒ 主钮文案与艺术字逐字不变。
     */
    readonly carouselOnStartPage?: boolean;
    /**
     * `[WXG-T-490]` 主钮浏览态文案的真实目标关号（续玩位 1-based = `play.currentLevel.id`）。
     * 仅 {@link carouselOnStartPage} 为 false 时被 {@link MetaAction} `start` 的文案腿消费；
     * 缺省 0 ⇒ 不替换（防 `{n}` 空插值）。
     */
    readonly startLevelSeq?: number;
    /** 宿主配了 beads-studio 服务地址 ⇒ 设置页画「在线导入」钮（WXG-T-179；缺省不画）。 */
    readonly studioEnabled?: boolean;
    /**
     * **按下态**（P3 · screens.md 控件矩阵「按下」列）：手指按住处的控件 = `hitTestMeta` 返回的
     * **同一缓存对象**（视图按引用比对 ⇒ 零分配）；未按 / 未命中 ⇒ `null` / 缺省。
     */
    readonly pressed?: MetaButton | null;
    /**
     * `[WXG-T-935]` 设置弹窗中间可视窗的已滚量（设计 px，≥0；缺省 0 = 未滚）。
     * shell 每帧只读投影；绘制与命中同读本值 ⇒ 滚动后「画 A 位、按 B 位」结构性不可能。
     */
    readonly settingsScroll?: number;
    /** `[WXG-T-432]` 好友榜面板只读视图（shell 每帧覆盖；缺省 = 关档 ⇒ 不画）。 */
    readonly rank?: RankPanelView;
    /**
     * `[WXG-T-470/471/472]` 批1 元游戏派生投影（shell 只读计算 → 视图零分配消费）。
     * 均从已有 `starsByLevel[]` / `meta.*` 派生，零新存档字段。
     */
    readonly totalStars?: number;
    readonly clearedCount?: number;
    /**
     * `[WXG-T-601]` 关卡详情弹窗（选关卡卡 → 详情 → 开始）：
     * `detailLevelIndex` = 展示中的关（0-based，缺省/`-1` = 未开）；`detailLevel` = 该关引用
     * （shell 在 `pick-level` 时从 `_wallBaseLevels` 解析，视图 ⛔ 自查关表，同 {@link wallLevels} 约束）。
     * 均可选（缺省 = 未开详情 ⇒ 视图零命令），单测 mock 免补。
     */
    /**
     * `[WXG-T-602]` 详情副标题用**大关名**（`ARCS[levelsArc].title`，如「曼陀罗」）；
     * 缺省 ⇒ 视图只显「第 N 关」。shell 打开详情时投影，视图 ⛔ 自查关表（L5）。
     */
    readonly detailChapterTitle?: string;
    /**
     * `[WXG-T-1135]` 详情「双标签」的难度文案（`difficultyOf(level).label`，色数口径）；
     * shell 打开详情时投影，视图 ⛔ 自查关表（L5）。缺省 ⇒ 不画难度标签。
     */
    readonly detailTierLabel?: string;
    /**
     * `[WXG-T-1179]` 详情第三行「N色·M豆 · 约 X 分钟」的精确色数/总豆数（`difficultyOf(level).c/.n`），
     * shell 开详情时与 {@link detailTierLabel} 同批投影，视图 ⛔ 自查关表（L5）。任一缺省 ⇒ 无色豆段（只显约时长）。
     */
    readonly detailColorCount?: number;
    readonly detailBeadCount?: number;
    /** `[WXG-T-1343]` 演示选关态：为真时 CTA 改「看演示」（点后进该关 `bot-demo` 回放，不扣心）。 */
    readonly detailDemo?: boolean;
    readonly detailLevelIndex?: number;
    readonly detailLevel?: BeadsLevelRaw;
    /**
     * `[WXG-T-1231]` 详情木牌匠人订单胶囊（**零热区**只读展示）：仅当该关**已 3★** 时由
     * shell 投影；未满 3★ / 关闭详情恒 `undefined` ⇒ 零图元、金样本零漂移。
     */
    readonly detailArtisanOrder?: DetailArtisanOrderView;
    /**
     * `[WXG-T-1344]` 详情最底行教学提示（`LEVEL_DETAIL_TIPS` 随机一行）：shell 每次开详情
     * （`pick-level`）用 `services.rng` 抽一行投影，视图 ⛔ 自查池（L5）；缺省 ⇒ 不画提示行。
     */
    readonly detailTip?: string;
    /** `[ux v1.57]` 装扮馆二次确认弹窗（`skin-confirm`）：目标皮肤下标与确认模式（购买解锁 / 切换穿戴）。 */
    readonly skinConfirmIndex?: number;
    readonly skinConfirmMode?: SkinConfirmMode;
    /** `[WXG-T-1362]` 装扮馆「道具」页签兼容门（缺省 `false` ⇒ 旧 3 页签 / 金样零漂移）。 */
    readonly powerupUpgradeEnabled?: boolean;
    /** `[WXG-T-1362]` 四型道具 Lv1–Lv3 等级只读投影（缺省视同全 1）。 */
    readonly powerupLevels?: PowerupLevels;
    /** `[WXG-T-1450]` 四型道具背包库存只读投影。 */
    readonly powerupInventory?: PowerupInventory;
    /** `[2026-12-30 用户拍板 A]` 局内 4 选 3 携带槽只读投影（缺省 `undefined` ⇒ 不启用详情快捷条，保金样）。 */
    readonly activePowerupSlots?: PowerupLoadout;
    /** 装扮馆·道具页替换暂存态（纯 UI 瞬态，关窗/切页签清零）。 */
    readonly powerupSwapPendingSlot?: 0 | 1 | 2 | null;
    readonly powerupSwapPendingType?: AllPowerupType | null;
    /** `[WXG-T-1362]` 升级确认弹窗当前道具型（仅 `'upgrade-powerup'` 档位读）。 */
    readonly powerupConfirmType?: AllPowerupType | null;
    /** `[WXG-T-1331]` 装扮馆当前页签 / 页码（缺省 `'bead-style'` / `0`）。 */
    readonly skinsTab?: SkinsTabKind;
    readonly skinsPage?: number;
    /** `[WXG-T-1191]` 材质单局试用今日余量（壳层投影 `MetaState.materialTrialAdsLeft`；缺省 ⇒ 视同 0 禁用）。 */
    readonly materialTrialAdsLeft?: number;
    /** `[WXG-T-1191]` 当前单局试用珠面 id（「已选试用」禁用态判据；null/缺省 = 无试用）。 */
    readonly trialBeadStyle?: string | null;
    /** [WXG-T-1186] 展厅只读投影（壳层维护预分配缓冲，热路径零分配）。 */
    readonly galleryArcIndex?: number;
    readonly galleryArcCount?: number;
    readonly galleryArcTitle?: string;
    readonly galleryArcCleared?: number;
    readonly galleryArcTotal?: number;
    readonly galleryTotalCleared?: number;
    readonly galleryTotalLevels?: number;
    readonly galleryTotalStars?: number;
    readonly galleryMaxStars?: number;
    readonly gallerySlots?: readonly number[];
    readonly galleryLevels?: readonly (BeadsLevelRaw | undefined)[];
    readonly galleryCardLevelIndex?: number;
    readonly galleryCardLevel?: BeadsLevelRaw;
    readonly galleryCardChapterTitle?: string;
    readonly galleryCardSeq?: number;
    readonly galleryCardTierLabel?: string;
    readonly galleryCardColorCount?: number;
    readonly galleryCardBeadCount?: number;
    readonly galleryCardBestStars?: number;
    readonly galleryCardBestSettle?: number;
    readonly galleryCardFirstClear?: import('../game/save-schema.js').FirstClearRecord;
    readonly galleryPreviewStyle?: string;
    readonly galleryOwnedStyles?: readonly boolean[];
    /** `[WXG-T-1446]` 纪念卡单行材质胶囊横向滚动偏移（设计 px，≥0）。 */
    readonly galleryStyleScrollX?: number;
    readonly galleryLockedHint?: string;
    /** [WXG-T-1187] 分享海报后的非侵入状态提示（与 `galleryLockedHint` 互斥渲染）。 */
    readonly galleryShareHint?: string;
    /**
     * `[WXG-T-1190 · TODO-MT-04]` 每日挑战只读投影（spec §3.5）：壳层按日期键缓存**同一对象**
     * （跨日 / 重开菜单才重算选图与难度，热路径零每帧 `pickDailyLevelIndex`）；
     * `null` = 无 meta 宿主 ⇒ 弹窗只画木牌 / 标题 / ✕。视图 ⛔ 自查关表 / ⛔ 持状态（L5）。
     */
    readonly daily?: MetaDailyProjection | null;
    /** [WXG-T-1265] 公告投影（≤10 条，壳层缓存）。 */
    readonly announcements?: readonly AnnouncementEntry[];
    /** [WXG-T-1265] 公告可见性闸门（绘制与命中同源）。 */
    readonly announcementsVisible?: boolean;
    /**
     * `[WXG-T-1265]` 玩家昵称只读投影（`MetaState.nickname`，清洗后恒 ≤16 码点；无 meta ⇒ 空串）。
     * 设置弹窗 `edit-nickname` 行读它显「当前昵称 / 点击设置昵称」。
     */
    readonly nickname?: string;
    /**
     * `[WXG-T-1265]` 通用提示弹窗（`notice-alert`）标题 / 正文（壳层在昵称违规回落时一次性写入，
     * ⛔ 视图持状态 L5）。缺省 ⇒ 视图回落 `提示` / 空串。
     */
    readonly noticeAlertTitle?: string;
    readonly noticeAlertMessage?: string;
    /** `[2026-12-15]` 残局续玩确认弹窗只读展示字段（由壳层冷启投影，L5）。 */
    readonly resumeLevelName?: string;
    readonly resumeRemainingSec?: number;
    readonly resumeIsSprint?: boolean;
    // `[WXG-T-1334 · P3-B2]` 7 个可选只读投影（spec §3.2；旧字面量/金样本免填，缺省走兼容门）。
    readonly detailDemoHighlight?: boolean; // v2: 关卡详情「看演示」高亮
    readonly shopCat?: ShopCatViewData;
    readonly shopCatTimeSec?: number;
    readonly signinTab?: SigninModalTab;
    readonly dailyPrep?: DailyPrepViewData;
    readonly galleryTab?: GalleryModalTab;
    readonly stamps?: StampsViewData;
    readonly stampsPage?: number;
    /** `[WXG-T-1335 P3-C4]` 当前咪豆双套（设置页 `'cycle-cat-style'` 行文案与主菜单咪豆纹理派生，L5 只读）。 */
    readonly catStyleSet?: ShopCatStyleSet;
    // ─────────────── [WXG-T-1360 · spec §2.3] 渐进 UI 只读投影（缺省 ⇒ 零行为变化）
    /** 渐进 UI 总开关（`BeadsShellOptions.progressiveUnlock`，默认 `false`）。 */
    readonly progressiveUnlock?: boolean;
    /** 主界面 12 钮 + 次级入口开启矩阵（仅 `progressiveUnlock === true` 时壳层投影）。 */
    readonly unlockFlags?: ProgressiveUnlockState;
    /** 回厅全局单槽通知气泡（`MetaNoticeQueue` 队首；`null`/缺省 ⇒ 不画）。 */
    readonly activeMetaNotice?: MetaNoticeBubbleView | null;
    /** 展厅右页签归属（`'apprentice'` = 工坊研习 / `'stamps'` = 手艺印章；缺省 `'stamps'`）。 */
    readonly galleryRightTab?: GalleryRightTab;
    /** 展厅 `'apprentice'` 页只读投影（`galleryRightTab === 'apprentice'` 且非空时绘制）。 */
    readonly apprenticeStudy?: ApprenticeStudyView | null;
    /** L09 首次开启手艺印章页签的过渡气泡。 */
    readonly showL09StampsTransitionBubble?: boolean;
    /** 手艺印章页顶栏学徒称号徽章（空串/缺省 ⇒ 不画）。 */
    readonly apprenticeSummaryBadge?: string;
}

/** `[WXG-T-1360]` 回厅全局通知气泡只读视图。 */
export interface MetaNoticeBubbleView {
    readonly id: string;
    readonly kind: MetaNoticeKind;
    readonly text: string;
    readonly anchorBtnId: string;
}

/** `[WXG-T-1360]` 展厅 `'apprentice'` 页只读视图。 */
export interface ApprenticeStudyView {
    readonly rank: ApprenticeRank;
    readonly nextGoal: string;
    readonly unlockedPerks: readonly string[];
    readonly s12HandedOff: boolean;
}

/** {@link MetaViewData.daily} 投影形状（字段由壳层就地覆写，引用恒定 ⇒ 每帧零分配）。 */
export interface MetaDailyProjection {
    /** 当日键 `YYYY-M-D`（进关 / 开榜的入账键，与 `play.syncDailyDateKey` 同源）。 */
    readonly dateKey: string;
    /** 日期行文案 `YYYY年M月D日`（壳层跨日算一次，⛔ 视图现拆字符串）。 */
    readonly dateLabel: string;
    /** 当日选图（`pickDailyLevelIndex` 结果，关表 0-based 下标）。 */
    readonly levelIndex: number;
    /** 该关本体引用（作品预览；同 {@link wallLevels} 口径，视图 ⛔ 自查关表）。 */
    readonly level: BeadsLevelRaw | undefined;
    /** 难度行文案（`difficultyOf().label`，色数口径；同 {@link detailTierLabel} 判例）。 */
    readonly difficultyLabel: string;
    /** 今日是否已完成首通（红点 / 状态行 / 底右钮文案分岔判据）。 */
    readonly clearedToday: boolean;
    /** 截至今日有效连胜（断签 ⇒ 0）。 */
    readonly streak: number;
    /** 有效连胜的 7 日周期日序（`1..7`；无有效连胜 ⇒ 0）。 */
    readonly cycleDay: number;
    /** 当日最高品质分（非当日 ⇒ 0）。 */
    readonly bestScore: number;
}

/**
 * **K-6 同帧差分装置的可测参参**（EP12-S6 · T-2B / Deliverable 4）。
 *
 * ⚠ 生产链路（`beads-shell`）**不传 ⇒ 永不命中本分支**，默认值逐字取 `tuning.ts` 的在册档
 * ⇒ 行为/热区/帧内容与本参引入前逐字节一致（`tests/menu-primitives-k6.test.ts` 钉「不传 ≡ 传默认值」）。
 * 存在理由 = 把「图元 +N」钉成**真跑帧的实测差分**（K-051 禁纸面值）：三组对照 =
 * 招牌 beadText on/off、陈列格 3→2 行、缩略 5/4/3 档（= T-1 §3.8 回退序 1/2/3/5）。
 * ⛔ 不得拿本参当运行时降本开关（那会把版面档塞进命路，且越回退序「逐级触发」的口径）。
 */
export interface MetaViewVariant {
    /** 招牌 beadText 开关（false ⇒ 不上珠拼，也不回落文字 ⇒ 纯差分基腿）。 */
    readonly signage?: boolean;
    /** 陈列行数（缺省 `WALL_ROWS`；2 = 回退序 1）。 */
    readonly wallRows?: number;
    /** 缩略字模阵（缺省 `THUMB_MATRIX_N`；4 / 3 = 回退序 2 / 3）。 */
    readonly thumbN?: number;
}

/** A tappable control on a meta screen. */
export type MetaAction =
    | 'start'
    /**
     * `[WXG-T-993]` EP15 机器人演示入口（主菜单 CTA 左侧纸钮）：点 = 走 shell 的
     * `enterReplay('bot-demo')` 进回放页；无可用演示（`buildBotDemo()` 返 null）⇒ 零事件。
     */
    | 'bot-demo' | 'demo-detail'
    | 'open-gallery'
    | 'gallery-prev-arc'
    | 'gallery-next-arc'
    | 'gallery-pick'
    | 'close-gallery'
    | 'dismiss-gallery'
    | 'gallery-select-style'
    // [WXG-T-1187] 纪念卡「分享海报」确认钮（动态海报导出 + 微信分享，壳层消费）。
    | 'gallery-share-poster'
    // [WXG-T-1189 · TODO-MT-03] 纪念卡「禅意重拼」钮（已通关画作免体力进 zen 模式，壳层消费）。
    | 'gallery-start-zen'
    | 'close-gallery-card'
    | 'dismiss-gallery-card'
    /** `[WXG-T-1445]` 全屏海报预览返回 / 确认分享。 */
    | 'gallery-poster-cancel'
    | 'gallery-poster-confirm'
    /** `[WXG-T-1190 · TODO-MT-04]` 主菜单「每日」纸钮（展厅正上方，Q2=A）。 */
    | 'open-daily'
    /** 每日弹窗「开始挑战 / 再刷高分」⇒ 0 心免体力直进 `daily` 局（spec §3.5）。 */
    | 'daily-start'
    /** 每日弹窗「今日好友榜」⇒ 先关本弹窗再 `play.openRank('daily', dateKey)`（防遮挡）。 */
    | 'daily-open-rank'
    /** 每日弹窗关闭：右上 ✕ / 点木牌外空白。 */
    | 'close-daily'
    | 'dismiss-daily'
    | 'open-signin'
    /** `[WXG-T-1220]` 七日签到新增右上 ✕ / 点牌外空白关闭（同 `close-daily` 先例）。 */
    | 'close-signin'
    | 'dismiss-signin'
    | 'open-settings'
    | 'open-levels'
    | 'pick-level'
    | 'studio-import'
    /** `[WXG-T-280]` 橱窗 ◀▶ 翻页（落地单 §3；目标集合 = shell 的已通序，视图零语义）。 */
    | 'carousel-prev'
    | 'carousel-next'
    | 'back'
    | 'claim'
    | 'toggle-bgm'
    | 'toggle-sfx'
    | 'toggle-reduce-motion'
    | 'toggle-large-text'
    | 'toggle-vibrate'
    | 'toggle-debug-info'
    /** 设置 Debug：安全区标定线。与 `PausePanelAction` 同串值，shell 走 default → `applySettingsAction`。 */
    | 'toggle-debug-guides'
    | 'toggle-debug-playtest'
    /**
     * `[WXG-T-434]` E4 幽灵符号开关（暂停面板行5）。同串值通道：shell 走 default →
     * `applySettingsAction`；⛔ 不进设置弹窗 `MENU_ORDER`（5 行已满）。
     */
    | 'toggle-ghost-symbol'
    /** [WXG-T-1151 · TODO-FLOW-05 DEC-2] 智能续选开关（设置弹窗行；同串值通道，⛔ 不进暂停面板格）。 */
    | 'toggle-smart-auto-select'
    /** EP11-S5：与 `PausePanelAction` 同名同语义的选择器钮（行4）；shell 直串值入
     *  `BeadsGame.applySettingsAction`（既有通道，⛔ 不新造动作名）。 */
    | 'cycle-bead-style'
    | 'cycle-bead-size'
    /** EP12-S8 行4 第三枚选择器钮：整套皮肤（与暂停面板同一批 game setter，内容单源）。 */
    | 'cycle-skin'
    /**
     * `[WXG-T-1335 P3-C4]` 设置页咪豆双套切换行（Q2=甲）：在 `'style2'`（暖绒三花）/ `'style5'`（绘本萌猫）
     * 间循环；受理归 shell（`MetaState.setCatStyleSet`），⛔ 不进 `GameSettings.apply`。
     */
    | 'cycle-cat-style'
    /**
     * `[WXG-T-363]` 装扮馆入口（顶栏中档 x=560，`[WXG-T-365]` 由设置弹窗行5 左格上提，提案 P4-甲）；
     * 受理归 shell（`PhaseRouteBinder.openModal('skins')`），⛔ 不进 `GameSettings.apply`。
     * 顶栏 = 无字圆钮 ⇒ 不走 `settingsContentLabel`（设置行5 左格已回到 `cycle-skin`）。
     */
    | 'open-skins'
    /** `[WXG-T-432]` 主菜单「好友榜」纸钮（CTA 左侧；查看总榜）。 */
    | 'open-rank'
    /**
     * `[WXG-T-363]` 装扮馆卡（点 = 已拥有则穿上 / 未拥有先买后穿，买断闭环归 shell）。
     * 卡序走 {@link MetaButton.slot}（= `registeredSkins()` 注册序下标），⛔ 视图不传 skinId。
     */
    | 'skin-tap'
    /** `[WXG-T-1331]` 装扮馆双页签切换与分页翻页。 */
    | 'skins-tab-bead'
    | 'skins-tab-mat'
    /** `[WXG-T-1357]` 装扮馆第三页签「光效托盘」。 */
    | 'skins-tab-vfx'
    /** `[WXG-T-1362]` 装扮馆第四页签「道具」（仅 `powerupUpgradeEnabled === true` 时注册）。 */
    | 'skins-tab-powerup'
    | 'skins-page-prev'
    | 'skins-page-next'
    /** `[WXG-T-601]` 关卡详情弹窗「开始」CTA → 进 `detailLevelIndex` 指向的关。 */
    | 'start-detail'
    /** `[WXG-T-604]` 关卡详情关闭：右上角 ✕ 角钮 / 点木牌外空白（遮罩带）⇒ 同「返回选关页」。 */
    | 'close-detail'
    | 'dismiss-detail'
    /**
     * `[WXG-T-605]` 选关弹窗关闭：沿用详情木牌 ⇒ 右上角 ✕ / 点木牌外空白同效，语义 = 回主菜单。
     * ⛔ 复用 `close-detail` 会让 shell 误清详情态；本页用独立动作名。
     */
    | 'close-levels'
    | 'dismiss-levels'
    /** `[WXG-T-936]` 设置弹窗关闭：右上角 ✕ / 点木牌外空白，语义 = 关设置弹窗。 */
    | 'close-settings'
    | 'dismiss-settings'
    /** `[ux v1.57]` 装扮馆关闭与二次确认弹窗动作。 */
    | 'close-skins'
    | 'dismiss-skins'
    | 'skin-powerup-buy'
    | 'skin-powerup-upgrade'
    | 'skin-powerup-slot'
    | 'skin-powerup-equip'
    | 'detail-powerup-slot'
    | 'detail-powerup-bench'
    | 'skin-confirm-ok'
    | 'skin-confirm-buy-powerup'
    | 'skin-confirm-cancel'
    /** `[WXG-T-1191 · TODO-MT-05]` 装扮馆确认弹窗「试用1局」中钮（仅 `buy` 态受理，见 shell）。 */
    | 'skin-confirm-trial'
    | 'close-skin-confirm'
    | 'dismiss-skin-confirm'
    /** 体力不足二次确认弹窗动作（叠 level-detail 之上）。 */
    | 'stamina-refill-ok'
    | 'stamina-refill-cancel'
    | 'close-stamina-empty'
    | 'dismiss-stamina-empty'
    /**
     * `[WXG-T-1265]` 主菜单「公告」纸钮（CTA 左侧、看演示正上方，与每日镜像）。
     * 可见性闸门 = `announcementsVisible`（远端开关 ∧ 非空）；隐藏态点击零事件。
     */
    | 'open-announcements'
    /** 公告弹窗关闭：「知道了」钮 / 右上 ✕（`close-announcements`）/ 点牌外空白（`dismiss-announcements`）。 */
    | 'close-announcements'
    | 'dismiss-announcements'
    /** `[WXG-T-1265]` 设置弹窗「玩家昵称」行（整行可点，非 toggle）⇒ 拉起宿主文本输入。 */
    | 'edit-nickname'
    /** `[WXG-T-1265]` 通用提示弹窗关闭：「知道了」/ ✕（`close-notice-alert`）/ 牌外（`dismiss-notice-alert`）。 */
    | 'close-notice-alert'
    | 'dismiss-notice-alert'
    /** `[2026-12-15]` 残局续玩确认：「放弃」（`resume-cancel`）/「继续上一局」（`resume-ok`）。 */
    | 'resume-cancel'
    | 'resume-ok'
    /** 玩家「重置游戏」：设置行入口 + 二次确认窗双钮（取消 / 确认重置）。 */
    | 'reset-game'
    | 'reset-cancel'
    | 'reset-ok'
    /** `[WXG-T-1334 · P3-B2]` 10 个只读布局动作（spec §3.2）：咪豆摸一摸 + 签到/展厅双页签与翻页。 */
    | 'cat-pet'
    | 'signin-tab-calendar'
    | 'signin-tab-prep'
    | 'daily-prep-claim'
    | 'daily-prep-swap'
    | 'daily-prep-chest'
    | 'gallery-tab-wall'
    | 'gallery-tab-stamps'
    | 'stamps-page-prev'
    | 'stamps-page-next';

export interface Box {
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
}

export interface MetaButton {
    readonly id: MetaAction;
    readonly box: Box;
    /**
     * `pick-level` 携带的**墙槽位**（0-based，`0 .. WALL_CAPACITY-1`；其余 按钮 undefined）。
     * ⚠ 槽位 **≠ 关索引**：陈列序 = 配置文件顺序（EP12-S6 已退役 DI 升序，现码恒等），仍须经
     * shell 的 `wallSlots` 映射解析（视图内拿不到、也不该拿到关索引）。
     * 旧字段名 `levelIndex` 正是 `beads-shell.ts::_wallSlotsFor`「按槽当关」回归的温床，就此**更名根治**。
     * `[WXG-T-363]` `skin-tap` 共用本字段 = 皮肤**注册序下标**（解析腿 = `registeredSkins()[slot]`）。
     */
    readonly slot?: number;
}

export interface MetaLayout {
    readonly buttons: readonly MetaButton[];
    /** 签到 overlay 的 7 个日期格（只读展示，非按钮）。 */
    readonly signinCells: readonly Box[];
}

/**
 * `[WXG-T-280]` 橱窗 Boss 图位状态（语义归 shell，视图只读）。
 * `locked` 未开启 / `pushing` 推关中 / `cleared` 全通关 / `fullstar` 全满星（`[WXG-T-579]`，画珠圈框）。
 */
export type MetaBossState = 'locked' | 'pushing' | 'cleared' | 'fullstar';

// ─────────────── [WXG-T-1330 · Beads Phase 3] 四组只读 ViewModel 契约 ───────────────

export type SkinsTabKind = 'bead-style' | 'table-mat' | 'vfx-tray' | 'powerup-upgrade';
export type SigninModalTab = 'calendar' | 'daily-prep';
export type GalleryModalTab = 'wall' | 'stamps';

export type ShopCatPose =
    | 'sunbathe'
    | 'nap'
    | 'tilt_inspect'
    | 'pounce_bead'
    | 'celebrate'
    | 'wait_door';

export interface ShopCatViewData {
    readonly visible: boolean;
    readonly pose: ShopCatPose;
    readonly frameIndex: number;
    readonly accessoryId: string | null;
    readonly bubbleText: string | null;
    readonly canPetRewardToday: boolean;
    /** `[WXG-T-1334]` 外观档（缺省 `'style2'`）。 */
    readonly styleSet?: ShopCatStyleSet;
}

export type StampCategory = 'progress' | 'collection' | 'craft' | 'companion';

export interface StampItemView {
    readonly id: string;
    readonly category: StampCategory;
    readonly title: string;
    readonly desc: string;
    readonly unlocked: boolean;
    readonly isNew: boolean;
    readonly rewardCoins: number;
}

export interface StampsViewData {
    readonly items: readonly StampItemView[];
    readonly unlockedCount: number;
    readonly totalCount: number;
    readonly hasUnread: boolean;
}

export interface DailyPrepTaskView {
    readonly id: string;
    readonly title: string;
    readonly progress: number;
    readonly target: number;
    readonly rewardCoins: number;
    readonly claimed: boolean;
    readonly completed: boolean;
}

export interface DailyPrepViewData {
    readonly dateKey: string;
    readonly tasks: readonly DailyPrepTaskView[];
    readonly weeklyChestStep: number;
    readonly weeklyChestTarget: number;
    readonly weeklyChestClaimable: boolean;
    readonly canSwapTaskAd: boolean;
}

