/**
 * MetaView 装配门面 — the shell's out-of-run screens (WXG-T-164 批0)：主菜单 + 选关整页 +
 * 签到 / 设置 / 装扮馆 overlay。**WXG-T-420 T7** 起本文件只做「页面表 + 编排」，切片落位：
 *
 * | 片 | 内容 |
 * |---|---|
 * | `meta-types.ts` | 数据契约（{@link MetaViewData} / {@link MetaButton} / {@link MetaLayout}） |
 * | `meta-layout.ts` | 版式几何与缓存（绘制与 `hitTestMeta` 同一张表 ⇒ §20-4 结构性同源） |
 * | `meta-widgets.ts` | 通用控件与文案（钮 / 作品格 / 按下态 / 位图可用性注入） |
 * | `meta-menu.ts` | 主菜单页（顶栏 / 资源条 / 走马灯橱窗 / 木牌 / CTA） |
 * | `meta-levels-page.ts` | 选关整页（ADR-0032 D5 / 版式 P） |
 *
 * Pure render + hit-test geometry, in the same spirit as `systems/pause-panel.ts`:
 * **holds no state**, reads a flat {@link MetaViewData} the shell assembles each frame from
 * `MetaState` + `BeadsGame` getters (L5). 页面选择 = {@link META_PAGES} **表查**，⛔ 在 View 里
 * 串判 `overlay ===` 的存量分支就此收口（control-manifest §20 / `UI_ARCH_EXCEPTIONS` 摘一条）。
 *
 * Frozen sources: ux-spec v1.7 §2 (主菜单 = shell 屏、overlay 栈 设置/签到),
 * systems-index v1.28 §3.14 (体力/币/签到语义)；**EP12-S6 · WXG-T-269-S6 T-2A** 起主菜单
 * 版面 = `menu-architecture.md §5.1–§5.4` + `§6` 文案令牌 + `tokens.md §7`，陈列序 = `level-difficulty.md §5.2`。
 *
 * ⚠ 招牌 / 陈列格两族图元只属菜单屏 ⇒ ⛔ 不进玩法 `buildRenderModel()` 的盘面/托盘命令流
 * （S0 硬约束⑤ / L5），位表真源 `config/sign-glyphs.ts`、聚合口径真源 `view/menu-signage.ts`。
 *
 * 本文件同时是既有导入入口（`src/index.ts` 与测试按 `./view/meta-view.js` 取符号）⇒ 片内
 * 私有符号不外泄，对外形状与切片前逐字一致。
 */

import { DESIGN_W, SHOW_SAFE_GUIDES } from '../config/tuning/layout.js';
import { THUMB_MATRIX_N, WALL_ROWS, type MenuAnchors } from '../config/tuning/menu-wall.js';

import { UI_DEBUG_SCOPE_ID, type RenderModelBuilder } from '@wxgame/framework';
import { DEBUG_OUTLINE_TILE_HEX, type BeadsPalette } from './palette.js';
import { drawHitBox, drawSafeGuideLines, drawTapTrace } from './debug-layer.js';
import { UI_FONT } from './ui-theme.js';
// `[WXG-T-1220 包 2 · Task 4.2]` 菜单侧好友榜遮罩前置到平级容器 `rank:scrim`（与 `{route.name}:scrim` 同族）。
import { drawModalScrim } from './modal-frame.js';
import { DIALOG_SCRIM, sampleDialogMotion, type MutableDialogMotionSample } from '../config/tuning/dialog.js';
import { drawAnnouncementsPage, drawNoticeAlertPage, drawResumeConfirmPage, drawSigninPage } from './signin-content.js';
import { drawResetConfirmPage } from './reset-confirm-page.js';
// WXG-T-363：装扮馆卡面画法单源 `skins-content`（卡热区仍进 `meta-layout` 的 `skinsLayout` ⇒ 画与撞同源）。
import { drawSkinConfirmPage, drawSkinsPage, drawStaminaEmptyPage } from './skins-content.js';
import {
    anchoredGeo,
    DEFAULT_MENU_ANCHORS,
    metaLayout,
} from './meta-layout.js';
import { drawMenuAnchored, drawMenuBackdrop } from './meta-menu.js';
import { drawLevelsPage } from './meta-levels-page.js';
import { drawGalleryCardPage, drawGalleryPage } from './gallery-view.js';
import { drawPosterPreviewPage } from './poster-view.js';
// `[WXG-T-1190]` 每日挑战弹窗（纯视图页；几何单源 `DAILY_GEO`）。
import { drawDailyChallengePage } from './daily-challenge-view.js';
// `[WXG-T-601]` 关卡详情弹窗内容带（Figma「关卡详情弹窗 v25b」程序化还原）。
import { drawLevelDetailPage } from './meta-level-detail-page.js';
// `[WXG-T-935]` 设置弹窗：复用关卡详情木牌 + 两列滚动列表。
import { drawSettingsPage } from './meta-settings-page.js';
// `[WXG-T-432]` 好友榜面板占位视图（叠在菜单页之上；见下方 `buildMetaView` 末段）。
import { drawRankPanel } from './rank-view.js';
import { rankPanelLayout } from '../systems/rank-panel.js';
import type { GalleryModalTab, MetaLayout, MetaOverlay, MetaViewData, MetaViewVariant, SigninModalTab } from './meta-types.js';

export type { MetaAction, MetaBossState, MetaButton, MetaLayout, MetaOverlay, MetaViewData, MetaViewVariant } from './meta-types.js';
export { galleryStyleScrollLimit, galleryStyleViewport, hitTestMeta, inBox, levelDetailPlate, metaLayout, settingsScrollLimit, settingsViewport } from './meta-layout.js';
export { heartBarLabel, resetMetaViewWarnings, setMenuBitmapResolver } from './meta-widgets.js';

/**
 * 一页怎么铺。七个入参全是**引用或原值**（每帧调用 ⇒ ⛔ 不组对象、不建闭包，`control-manifest §2` 零分配）；
 * 用不上的尾部参数直接省略（TS 允许少参实现），位置不用的加 `_` 前缀。
 */
type PageDraw = (
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    layout: MetaLayout,
    a: MenuAnchors,
    withSignage: boolean,
    thumbN: number,
) => void;

/** 菜单好友榜的渲染容器 id（`UiRoot`/`bindings` 只按容器序排，id 仅供调试读）。 */
const RANK_SCOPE_ID = 'rank';
/** 遮罩乘子写槽（热路径零分配；与 `drawDialogTemplate` 同采样函数 ⇒ 牌与遮罩同相位）。 */
const _rankMotion: MutableDialogMotionSample = { scale: 1, alpha: 1, scrimAlphaMul: 1 };

/** 主菜单页（`overlay = none`）：几何读调用方同一 `anchors` 派生的 {@link anchoredGeo} ⇒ 与热区恒同源。
 * `[WXG-T-432]` 好友榜面板叠在本页之上（含遮罩）；进度全读 `view.progress`。 */
const MENU_PAGE: PageDraw = (builder, data, palette, _layout, a, withSignage) => {
    // `[P0 静态温暖 · 2026-10-30]` 背景暖层（桌面/窗光/暗角）先于全部内容；零位图、零动画。
    drawMenuBackdrop(builder, palette, a);
    drawMenuAnchored(builder, data, palette, anchoredGeo(a), withSignage);
    // `[WXG-T-441 / ADR-0033 DEC-1]` 菜单好友榜**必须自持容器**：它内部的遮罩走 `Graphics` 通道，
    // 而走马灯橱窗的位图腿（`BlitLayerUI`）与页面全部文字（`Labels`）都排在 `Graphics` **之后**
    // ⇒ 不容器化时遮罩压不住它们（真机表现：底页「开始游戏」「好友榜」文字与橱窗图依旧鲜亮）。
    // 容器整棵排在默认五通道之后 ⇒ 一次到位；`visible` 判据与 `drawRankPanel` 的早退同源。
    // 用户 2026-12-09 令「遮罩不要盖到背板上面」：T-1028 通道翻转后容器内 blit < graphics ⇒
    // 内联遮罩会盖住木牌位图 ⇒ 遮罩前置到**兄弟容器**（`UiRoot` 同款模式，容器禁嵌套不受影响），
    // 牌与全部内容留在后续 `rank` 容器（`[WXG-T-1222]` 包 3 后 `drawRankPanel` 已无内联遮罩腿，两侧同口径）。
    // `[WXG-T-1220 §3.2-8]` 遮罩归模版单源 `DIALOG_SCRIM`（深蓝灰 × `normal` 0.5），浓度随
    // `sampleDialogMotion` 的 `scrimAlphaMul` 与牌同步渐变；`<= 0` 整容器跳过（同 `UiRoot`）。
    if (data.rank !== undefined && data.rank.visible) {
        const scrimAlpha = DIALOG_SCRIM.alpha.normal * sampleDialogMotion(
            data.rank.modalState, data.rank.progress, data.reduceMotion, _rankMotion).scrimAlphaMul;
        if (scrimAlpha > 0) {
            builder.beginContainer('rank:scrim');
            drawModalScrim(builder, DIALOG_SCRIM.rgb, scrimAlpha);
            builder.endContainer();
        }
        builder.beginContainer(RANK_SCOPE_ID);
        drawRankPanel(builder, palette, data.rank, data.reduceMotion);
        builder.endContainer();
    }
    // `[WXG-T-585]` dev-only（`?guides=1`）：安全区 / 胶囊区可视化，画在最上层便于逐档对照。
    if (SHOW_SAFE_GUIDES) drawSafeAreas(builder, a);
};

/** 选关**弹窗**（`[WXG-T-605]`）：沿用关卡详情木牌 + 中间 3×3 格墙，关闭走右上凹槽 ✕ / 点牌外。 */
const LEVELS_PAGE: PageDraw = (builder, data, palette, layout, a, _withSignage, thumbN) => {
    drawLevelsPage(builder, data, palette, layout.buttons, thumbN, a.H);
};

/** 设置**弹窗**（`[WXG-T-935]`）：复用关卡详情木牌 + 两列可滚内容；返回 / 关于固定不滚。 */
const SETTINGS_PAGE: PageDraw = (builder, data, palette, layout) => {
    drawSettingsPage(builder, data, palette, layout);
};

/**
 * `overlay → 页面` 表（行序 = 屏序，取代原 `buildMetaView` 的四段 `overlay ===` 串判）。
 * `signin` 的「七日签到」在 `tokens.md §7` **无对应键** ⇒ 维持既有字面，UI-32 起由
 * `signin-content.ts` 单源给出（⛔ 不为此新造令牌）；`skins` 同判例（「装扮馆」= `SKINS_TITLE`）。
 */
const META_PAGES: Record<MetaOverlay, PageDraw> = {
    none: MENU_PAGE,
    levels: LEVELS_PAGE,
    gallery: (builder, data, palette, layout) => drawGalleryPage(builder, data, palette, layout),
    'gallery-card': (builder, data, palette, layout) => drawGalleryCardPage(builder, data, palette, layout),
    'poster-preview': (builder, data, palette, layout) => drawPosterPreviewPage(builder, data, palette, layout),
    // `[WXG-T-1190]` 每日挑战弹窗（底双钮热区 = `dailyLayout` 同表）。
    daily: (builder, data, palette, layout) => drawDailyChallengePage(builder, data, palette, layout),
    // 2026-11-30 Figma 定稿：签到 = 短背景框木牌（非纸面板 chrome）；`[WXG-T-1220 §3.2-5]`
    // 整版切 `drawDialogTemplate`（medium / 2 钮 / ✕）⇒ 副标题 / 7 格 / 提示 单源在 `signin-content.ts`。
    signin: (builder, data, palette, layout) => drawSigninPage(builder, data, palette, layout),
    // `[WXG-T-935]` 设置页自持木牌容器（非 `panelPage`）：标题 / 两列滚动内容 / 返回 / 关于
    // 单源在 `meta-settings-page.ts` + `settings-content.ts`。
    settings: SETTINGS_PAGE,
    skins: (builder, data, palette, layout) => {
        drawSkinsPage(builder, data, palette, layout);
    },
    'skin-confirm': (builder, data, palette, layout) => {
        drawSkinConfirmPage(builder, data, palette, layout);
    },
    // `[WXG-T-602]` 关卡详情：木牌容器自持版式（非 `panelPage`）—— 木牌 / 橱窗 / 星 / 开始钮均为位图腿，
    // 稿面几何单源在 `config/tuning/level-detail.ts`；缺图逐元素回退到同几何程序化档。
    'level-detail': (builder, data, palette, _layout, _a, _withSignage, _thumbN) => {
        drawLevelDetailPage(builder, data, palette);
    },
    'stamina-empty': (builder, data, palette, layout) => {
        drawStaminaEmptyPage(builder, data, palette, layout);
    },
    // `[WXG-T-1265]` 公告弹窗（tall / 1 钮「知道了」/ ✕，内容单源 `signin-content.ts`）。
    announcements: (builder, data, palette, layout) => {
        drawAnnouncementsPage(builder, data, palette, layout);
    },
    // `[WXG-T-1265]` 通用提示弹窗（short / 1 钮「知道了」/ ✕，昵称违规回落腿）。
    'notice-alert': (builder, data, palette, layout) => {
        drawNoticeAlertPage(builder, data, palette, layout);
    },
    // `[2026-12-15]` 残局续玩确认弹窗（medium / B 类双钮：放弃 / 继续上一局）。
    'resume-confirm': (builder, data, palette, layout) => {
        drawResumeConfirmPage(builder, data, palette, layout);
    },
    // 重置游戏确认弹窗（medium / B 类双钮：取消 / 确认重置）。
    'reset-confirm': (builder, data, palette, layout) => {
        drawResetConfirmPage(builder, data, palette, layout);
    },
};

/**
 * `弹窗态 → 底页` 表：弹窗三态 ⇒ `null`（底页恒为主菜单），页面态 ⇒ 自身。
 * 表查取代 `overlay ===` 串判（control-manifest §20-3 硬门扫 `view/`）。
 */
const BASE_PAGE: Record<MetaOverlay, MetaOverlay | null> = {
    none: 'none',
    // `[WXG-T-503]` 选关改回**弹窗**（叠主菜单）⇒ 底页 = `none`。
    levels: null,
    gallery: null,
    'gallery-card': null,
    'poster-preview': null,
    daily: null,
    signin: null,
    settings: null,
    skins: null,
    'skin-confirm': null,
    // `[WXG-T-601]` 关卡详情弹窗叠选关页之上（弹窗态 ⇒ 底页主菜单）。
    'level-detail': null,
    'stamina-empty': null,
    // `[WXG-T-1265]` 公告 / 通用提示弹窗（叠主菜单 / 设置之上 ⇒ 底页主菜单）。
    announcements: null,
    'notice-alert': null,
    'resume-confirm': null,
    'reset-confirm': null,
};

/**
 * 画**页面**（底页）。弹窗打开时画的是主菜单底页 —— 遮罩压暗它、弹窗容器盖在它之上
 * （ADR-0033 DEC-1/9②：弹窗不再由本函数代画）。
 *
 * Read-only over `data`.
 * `variant`（缺省 `undefined`）= 同帧差分入参，**生产不传** ⇒ 三档均取 `tuning.ts` 在册默认值。
 */
export function buildMetaView(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    variant?: MetaViewVariant,
): void {
    const rows = variant?.wallRows ?? WALL_ROWS;
    const thumbN = variant?.thumbN ?? THUMB_MATRIX_N;
    const withSignage = variant?.signage !== false;
    // `[WXG-T-280]` 菜单 = 锚定档唯一（shell init 逐机算定下传；直调缺省 ⇒ 模块级兜底档）。
    const A = data.anchors ?? DEFAULT_MENU_ANCHORS;
    builder.setBackground(palette.background);
    // `[UI-60 P1 / ADR-0033 DEC-1]` 弹窗态下本函数只画底页（= 主菜单）⇒ 半透遮罩才有东西可透；
    // 弹窗本体由 {@link buildMetaModal} 在**自己的容器**里画（`UiRoot.draw` 包容器边界）。
    const base: MetaOverlay = BASE_PAGE[data.overlay] ?? 'none';
    // 钮表只在 `metaLayout` 缓存里取（`pressed` 对象身份比对依赖同一引用）。
    const layout = metaLayout(base, rows);
    // `[WXG-T-1220]` 菜单↔选关转场不再由本层施加：不透明度/缩放归 `drawDialogTemplate` 单源
    //（`modalState`/`modalProgress` 驱动）⇒ 本函数只负责画底页。
    META_PAGES[base](builder, data, palette, layout, A, withSignage, thumbN);
    // 四条腿历史上都在末尾画标定线 ⇒ 表化后统一提到一处（顺序与内容与改前逐字一致）。
    // `[ADR-0033 §S1]` 标定线同属调试层 ⇒ 走恒置顶容器，弹窗打开时也不被遮罩压掉。
    if (data.debugGuides && data.debugAllowed !== false) {
        builder.beginContainer(UI_DEBUG_SCOPE_ID);
        // `[WXG-T-444]` 按钮**响应区**边界 —— 画的必须是**命中腿真正比的那张表**：
        // `hitTestMeta` 走 `metaLayout(overlay, WALL_ROWS, anchors)`（逐机 anchors），
        // ⛔ 不是本函数的 `layout`（缺省档）。两者不同源时这里会立刻看出来 —— 这正是本调试项的意义。
        for (const button of metaLayout(base, WALL_ROWS, A).buttons) {
            drawHitBox(builder, button.box.x, button.box.y, button.box.w, button.box.h);
        }
        // 好友榜面板的钮：画**静态**布局框（= `hitRankPanel` 实际判定用的那套），
        // 所以进出场缩到 0.9 时框会比可见面板大一圈 —— 这正是要看见的事实，不做 `frame*` 换算。
        const rank = data.rank;
        if (rank !== undefined && rank.visible) {
            for (const button of rankPanelLayout(rank.settings, rank.tabs).buttons) {
                drawHitBox(
                    builder,
                    button.rect.xMin,
                    button.rect.yMin,
                    button.rect.xMax - button.rect.xMin,
                    button.rect.yMax - button.rect.yMin,
                );
            }
        }
        // `[WXG-T-445]` 触点探针：把「判定到的点」画出来，与手指实际位置一比即可分辨是热区错
        // 还是**手指→设计坐标换算**偏了（后者表现为越靠边偏得越多，⛔ 不该改热区）。
        const trace = data.tapTrace;
        if (trace !== undefined) {
            drawTapTrace(builder, trace.x, trace.y, trace.label, DEBUG_OUTLINE_TILE_HEX, UI_FONT.cell);
        }
        drawSafeGuides(builder, A);
        builder.endContainer();
    }
}

/**
 * 画**弹窗**（`signin` / `settings` / `skins`）。非弹窗态 ⇒ 一条命令都不发（热路径早退）。
 *
 * `[UI-60 P1 / ADR-0033 DEC-1]` 弹窗自此由**弹窗路由自持绘制**：`UiRoot.draw` 在调用本函数
 * 前后包一层 `beginContainer(...)`，容器自带三条通道 ⇒ 遮罩连同面板、文字、位图腿整体压在
 * 底页之上（真机层序不再取决于指令在写死五通道里的归属）。
 */
export function buildMetaModal(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    variant?: MetaViewVariant,
): void {
    // `[WXG-T-601]` 弹窗可叠（`levels → level-detail`）：`UiRoot.draw` 只画栈顶一张 ⇒
    // 此处读 `data.overlay`（= 栈顶）恒等于「正在画的那张」，⛔ 不会重复画。
    if (BASE_PAGE[data.overlay] !== null) return;
    const rows = variant?.wallRows ?? WALL_ROWS;
    const thumbN = variant?.thumbN ?? THUMB_MATRIX_N;
    const withSignage = variant?.signage !== false;
    const A = data.anchors ?? DEFAULT_MENU_ANCHORS;
    // `[WXG-T-1220 §3.2-6]` `skin-confirm` 档位同行：钮表按档构造（buy 3 / equip 2）⇒ 与本函数
    // 画的弹窗和 `hitTestMeta` 同源（缺省档与壳层同值 `'buy'`）。
    // `[WXG-T-1334 §3.7]` 可选投影透传：未传投影时对应参数为 `undefined`，走兼容性门。
    // 兼容门口径与绘制侧一致：`signinTab` / `dailyPrep` 任一非空 ⇒ 双页签（缺省页签 `'calendar'`）；
    // `galleryTab` / `stamps` 任一非空 ⇒ 双页签（缺省页签 `'wall'`）。
    const dualSignin = data.signinTab !== undefined || data.dailyPrep !== undefined;
    const signinTab: SigninModalTab | undefined = dualSignin ? (data.signinTab ?? 'calendar') : undefined;
    const dualGallery = data.galleryTab !== undefined || data.stamps !== undefined;
    const galleryTab: GalleryModalTab | undefined = dualGallery ? (data.galleryTab ?? 'wall') : undefined;
    // `[WXG-T-1334 §3.5]` 换任务热区与绘制同口径：逐任务派生槽位掩码（未领且未完成才可换）。
    const prep = data.dailyPrep;
    const prepCanSwap = prep?.canSwapTaskAd === true;
    let prepSwapMask = 0;
    if (prepCanSwap && prep !== undefined) {
        const tasks = prep.tasks;
        for (let i = 0; i < tasks.length && i < 3; i += 1) {
            const task = tasks[i];
            if (task !== undefined && !task.claimed && !task.completed) prepSwapMask |= 1 << i;
        }
    }
    const layout = metaLayout(
        data.overlay,
        rows,
        A,
        data.debugAllowed !== false,
        data.skinConfirmMode ?? 'buy',
        data.skinsTab ?? 'bead-style',
        data.skinsPage ?? 0,
        signinTab,
        prepCanSwap,
        galleryTab,
        data.stampsPage ?? 0,
        data.stamps?.totalCount ?? 16,
        prepSwapMask,
        data.powerupUpgradeEnabled === true,
        data.activePowerupSlots !== undefined && data.detailDemo !== true,
    );
    // `[WXG-T-1220]` 外层 `setAlpha(pageFade)` 撤除：整版不透明度由 `drawDialogTemplate`
    // 按 Q 弹采样单源施加（底页菜单已由另一条页面路由画完，不跟着淡）。
    // `[WXG-T-1029]` 蒙版不再由本函数发：容器语法禁止嵌套（checkUiContainerOrder DEC-8①），
    // 蒙版由 `UiRoot.draw` 以平级前置容器 `{route.name}:scrim` 发（浓度 = `route.scrimAlpha` × `scrimProgress()`）；
    // ⛔ 页面绘制（drawModalPlate 等）也不得再自发蒙版（双份 = 弹窗被罩暗）。
    META_PAGES[data.overlay](builder, data, palette, layout, A, withSignage, thumbN);
}

/**
 * 安全区标定线（设置 Debug 开）。横线 = 设计空间 y-up；数字 = 距屏顶的设计 px
 * （`st` / 胶囊底 / `H − sb`），对着真机截图读。
 */
function drawSafeGuides(builder: RenderModelBuilder, a: MenuAnchors): void {
    // 与对局页共用同一绘制（`debug-layer::drawSafeGuideLines`）⇒ 两屏划线口径不会漂。
    drawSafeGuideLines(builder, a.H, a.st, Math.round(a.H - a.btTopY - 4), a.sb);
}

/**
 * `[WXG-T-585]` dev-only（`?guides=1`）：三条标定线之上再画**安全区带**与**胶囊区框**，
 * 供 6 档真机比例对照。⛔ 不改造 `drawSafeGuides` —— 那条在 Debug 开关下被 `beads-shell.test.ts`
 * 按「每颗钮一条 rect」硬钉（K-444），多一条 rect 就会破断言。
 */
function drawSafeAreas(builder: RenderModelBuilder, a: MenuAnchors): void {
    const cap = Math.round(a.H - a.btTopY - 4);
    const ink = DEBUG_OUTLINE_TILE_HEX;
    if (a.st > 0) builder.rect(0, a.H - a.st, DESIGN_W, a.st, { fill: ink, alpha: 0.14 });
    if (a.sb > 0) builder.rect(0, 0, DESIGN_W, a.sb, { fill: ink, alpha: 0.14 });
    const CAP_W = 174;
    const CAP_H = 64;
    const CAP_EDGE = 14;
    // 胶囊底缘（y-down）= cap ⇒ y-up 框底 = H − cap，框向上延伸 CAP_H。
    builder.rect(DESIGN_W - CAP_EDGE - CAP_W, a.H - cap, CAP_W, CAP_H, {
        fill: ink, alpha: 0.25, stroke: ink, lineWidth: 2, radius: 30,
    });
    builder.text(DESIGN_W - CAP_EDGE - CAP_W / 2, a.H - cap + CAP_H / 2, 'capsule', {
        fill: ink, font: UI_FONT.cell, align: 'center', baseline: 'middle',
    });
    drawSafeGuideLines(builder, a.H, a.st, cap, a.sb);
}
