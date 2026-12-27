/**
 * MetaView 主菜单页（WXG-T-420 T7 切出）：顶栏 / 资源条 / 走马灯橱窗 / 木牌 / CTA。
 * 几何一律取自 `meta-layout.ts` 的锚定档，控件画法取自 `meta-widgets.ts` ⇒ 页面只编排、不另算。
 */

import type { BeadSizeKind } from '../config/tuning/bead-style.js';
import { TOUCH_MIN } from '../config/tuning/board-tray.js';
import { DESIGN_H, DESIGN_W, MENU_SIGNIN_DOT_R, MENU_TOPBAR_VISUAL_D, MENU_TOPBAR_X } from '../config/tuning/layout.js';
import { MENU_FULLSTAR_FRAME, MENU_LOCKED_ICON } from '../config/tuning/menu-meta.js';
import { UI_CONTAINER } from '../config/tuning/menu-shop-cat.js';
import { MENU_BAR_BAKED_LABEL_INSET, MENU_MOUNT, MENU_PLACEMENT, MENU_PLATE_PILL, MENU_TOPBAR_ICON_D, MENU_V2_BG_EXPAND, MENU_V2_BG_H, menuBackdropTopPad } from '../config/tuning/menu-showcase.js';
import { MENU_TEXTURES } from '../config/tuning/menu-textures.js';
import { SIGN_BEAD_PITCH, SIGN_MATRIX_N, WALL_SLOT_DASH, WALL_SLOT_DASH_GAP, type MenuAnchors } from '../config/tuning/menu-wall.js';

import { COPY_TOKENS } from '../config/copy-tokens.js';
import { ARC_COMING_SOON } from '../config/arcs.js';
import { plateFade } from '../config/menu-carousel.js';
import { type RenderModelBuilder } from '@wxgame/framework';
import { type BeadsPalette } from './palette.js';
import { drawBeadText, drawShowcaseFace } from './menu-signage.js';
import { drawShopCat } from './wood-controls.js';
import { drawGear } from './play-page.js';
import { type BeadsLevelRaw } from '../config/data-contract.js';
import { UI_FONT } from './ui-theme.js';
import { drawButton } from './ui-widgets.js';
import type { AnchoredMenuGeo } from './meta-layout.js';
import type { Box, MetaBossState, MetaViewData } from './meta-types.js';
import { heartBarLabel, isPressed, label, menuBitmapReady, pressDy } from './meta-widgets.js';
import { drawCatPawSpotlightBubble, drawMenuTableStillLifeProps, pawBubbleDirFor } from './progressive-ui.js';

/**
 * 资源条（❤ 8/8 ｜ 0 ⊙）。
 *
 * `[WXG-T-585]` v2 背板**已烘**条体本体、上沿受光线、两端铆钉，以及两枚图标
 * （红心 x219..239 / 拼豆白环 x517..538，实测自 `ui_menu_backdrop@2x.png`）
 * ⇒ 本函数**只画两枚数值**，⛔ 不再叠程序化 rect / 描边 / 铆钉 / 图标
 * （叠了就是「假条体压真图案 + 白心盖红心 + 灰圆盖白环」，用户 2026-11-07 判退）。
 * 数值内缩 = 图标宽（20），与烘图标的间隙由 `MENU_V2.bar` 实测框给出。
 * ⚠ 2026-11-07 切生产后 v1 的「程序化条体 + 铆钉 + 图标位图」整条腿已删除。
 */
function drawResourceBar(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    g: Box,
): void {
    const x = g.x;
    const cy = g.y + g.h / 2;
    // 图标已烘进背板 ⇒ 文本自图标外缘再让一个间隙起排（`MENU_BAR_BAKED_LABEL_INSET` = 20+8）。
    builder.text(x + MENU_BAR_BAKED_LABEL_INSET, cy, heartBarLabel(data.stamina, data.staminaMax), {
        fill: palette.barValue,
        font: UI_FONT.labelBold,
        align: 'left',
        baseline: 'middle',
    });
    builder.text(x + g.w - MENU_BAR_BAKED_LABEL_INSET, cy, `${data.coins}`, {
        fill: palette.barValue,
        font: UI_FONT.labelBold,
        align: 'right',
        baseline: 'middle',
    });
}

/**
 * L6 顶栏三钮（§5.1b 落位表）。视觉圆 Ø80 居中于 88×88 热区（推导 2：热区不得互叠）。
 * - **左上 设置**（实装）= 白圆 + 齿轮，齿轮画法与对局页 HUD **同一函数**
 *   （§5.1b 收口 ③：裁的是「入口语义不合并」，不是图元不复用 ⇒ 零新画法、零新美术）；
 * - **右上 签到**（2026-10-22 用户裁：签到入口回归）= 正常态白圆 + `iconCalendar` 日历对勾
 *   （`[WXG-T-497]` 已由信封换日历，信封 `iconMail` 于 `[WXG-T-581]` 删键出包）
 *   + 按下纹；`canClaim` ⇒ 右上 1 枚小圆点（`MENU_SIGNIN_DOT_R`，全局唯一提示位）。
 *   ⛔ 程序化腿**不自造日历/信封图标**（切图规格 B10 权威）⇒ 缺图只留空圆底；
 *   ⛔ 该位不加红点以外的提示（全局唯一提示位 = 该小圆点）。
 * - **右中 装扮馆**（`[WXG-T-365]` 提案 P4-甲：原公告预留位升格）= 与上两颗同构同函数腿
 *   （白圆底 + 按下纹 + 40² 图标）；图标暂以该位原有喇叭顶替 ⇒ `[待 UI 设计]`，⛔ 新画法。
 *   热区已注册（`menuLayoutAnchored` 的 `open-skins`）⇒ 公告语义位被占用属本裁定的已知代价。
 * - **右上 公告** = 右上角第一行，与左上设置同款圆底 + `iconSound` 喇叭图标（`announcementsVisible` 闸门）。
 *
 * ⚠ 圆钮无文字 ⇒ 不走 {@link drawButton}（那个是给矩形纸钮用的）。
 * `[WXG-T-280]` 位图腿：`btnCircle` 就绪 ⇒ 底面 blit；`iconSettings` 就绪 ⇒
 * 40² 图标替齿轮。未就绪 ⇒ 程序化腿。
 * 圆心 y = `geo.topbarCy`（与热区同源）；x 档共用 `MENU_TOPBAR_X`。
 */
function drawTopbar(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    geo: AnchoredMenuGeo,
): void {
    const cy = geo.topbarCy; // 热区中心 = 视觉圆中心
    const r = MENU_TOPBAR_VISUAL_D / 2;
    // `[WXG-T-1360]` 渐进 UI 入口矩阵：仅开启时收窄；缺省/关闭 ⇒ 与旧版零差异。
    const flags = data.progressiveUnlock === true ? data.unlockFlags : undefined;
    const cxc = MENU_TOPBAR_X.settings + TOUCH_MIN / 2;
    const circleTex = MENU_TEXTURES.btnCircle;
    const circleReady = menuBitmapReady(circleTex);
    // 设置钮按下：底换 pressed 纹（缺 ⇒ normal 纹）/ 程序化换 cardPressed；盘与图标同沉。
    const pressed = isPressed(data, 'open-settings');
    const scy = cy + pressDy(data, pressed);
    if (circleReady) {
        builder.blit(circleTex, cxc - r, scy - r, MENU_TOPBAR_VISUAL_D, MENU_TOPBAR_VISUAL_D);
        if (pressed) builder.circle(cxc, scy, r * 0.92, { fill: palette.shadowInk, alpha: 0.14 });
    } else {
        builder.circle(cxc, scy, r, {
            fill: pressed ? palette.cardPressed : palette.panel,
            stroke: palette.panelBorder,
            lineWidth: 2,
        });
    }
    const settingsIcon = MENU_TEXTURES.iconSettings;
    if (menuBitmapReady(settingsIcon)) {
        const id = MENU_TOPBAR_ICON_D;
        builder.blit(settingsIcon, cxc - id / 2, scy - id / 2, id, id);
    } else {
        drawGear(builder, cxc, scy, palette);
    }
    // ── 公告入口（右列第 1 顺位 · 右上角；与设置同款圆底 + `iconSound` 喇叭；隐藏态零绘制命令）──
    if (data.announcementsVisible === true) {
        const anx = MENU_TOPBAR_X.announcements + TOUCH_MIN / 2;
        const annPressed = isPressed(data, 'open-announcements');
        const acy = cy + pressDy(data, annPressed);
        if (circleReady) {
            builder.blit(circleTex, anx - r, acy - r, MENU_TOPBAR_VISUAL_D, MENU_TOPBAR_VISUAL_D);
            if (annPressed) builder.circle(anx, acy, r * 0.92, { fill: palette.shadowInk, alpha: 0.14 });
        } else {
            builder.circle(anx, acy, r, {
                fill: annPressed ? palette.cardPressed : palette.panel,
                stroke: palette.panelBorder,
                lineWidth: 2,
            });
        }
        const annIcon = MENU_TEXTURES.iconSound;
        if (menuBitmapReady(annIcon)) {
            const id = MENU_TOPBAR_ICON_D;
            builder.blit(annIcon, anx - id / 2, acy - id / 2, id, id);
        }
    }
    // ── 签到 / 每日奖励（Row 1 · 左 · 通 L1 开启；与热区 geo.mailHit 同源）──
    if (flags === undefined || flags.openSignin) {
        const mcx = geo.mailHit.x + geo.mailHit.w / 2;
        const mailPressed = isPressed(data, 'open-signin');
        const mcy = geo.mailHit.y + geo.mailHit.h / 2 + pressDy(data, mailPressed);
        if (circleReady) {
            builder.blit(circleTex, mcx - r, mcy - r, MENU_TOPBAR_VISUAL_D, MENU_TOPBAR_VISUAL_D);
            if (mailPressed) builder.circle(mcx, mcy, r * 0.92, { fill: palette.shadowInk, alpha: 0.14 });
        } else {
            builder.circle(mcx, mcy, r, {
                fill: mailPressed ? palette.cardPressed : palette.panel,
                stroke: palette.panelBorder,
                lineWidth: 2,
            });
        }
        const signinIcon = MENU_TEXTURES.iconCalendar;
        if (menuBitmapReady(signinIcon)) {
            const id = MENU_TOPBAR_ICON_D;
            builder.blit(signinIcon, mcx - id / 2, mcy - id / 2, id, id);
        }
        // ⛔ 程序化腿不自造日历图标（切图规格 B10 权威）⇒ 缺图只留空圆底，不画替代图形。
        // 未领小圆点：全局唯一提示位（不铺红点/不闪烁；色读既有 `danger`，零新 hex）。
        if (data.canClaim) {
            builder.circle(mcx + r * 0.72, mcy + r * 0.72, MENU_SIGNIN_DOT_R, {
                fill: palette.danger,
                stroke: palette.panel,
                lineWidth: 2,
            });
        }
    }
    // ── 装扮馆入口（Row 2 · 左 · 150 豆 / 通 L4 开启；与热区 geo.skinsHit 同源）──
    if (flags === undefined || flags.openSkins) {
        const skx = geo.skinsHit.x + geo.skinsHit.w / 2;
        const skinsPressed = isPressed(data, 'open-skins');
        const skcy = geo.skinsHit.y + geo.skinsHit.h / 2 + pressDy(data, skinsPressed);
        if (circleReady) {
            builder.blit(circleTex, skx - r, skcy - r, MENU_TOPBAR_VISUAL_D, MENU_TOPBAR_VISUAL_D);
            if (skinsPressed) builder.circle(skx, skcy, r * 0.92, { fill: palette.shadowInk, alpha: 0.14 });
        } else {
            builder.circle(skx, skcy, r, {
                fill: skinsPressed ? palette.cardPressed : palette.panel,
                stroke: palette.panelBorder,
                lineWidth: 2,
            });
        }
        const skinsIcon = MENU_TEXTURES.iconSkins;
        if (menuBitmapReady(skinsIcon)) {
            const id = MENU_TOPBAR_ICON_D;
            builder.blit(skinsIcon, skx - id / 2, skcy - id / 2, id, id);
        }
    }
    // ── 好友榜（Row 2 · 右 · L5 / 12★ 开启；与热区 geo.rankBox 同源）──
    // 底圆 / 按下纹与其余圆钮同构；图标 `ui_icon_rank`。缺图 ⇒ 只留空圆底。
    if (flags === undefined || flags.openRank) {
        const rkx = geo.rankBox.x + geo.rankBox.w / 2;
        const rankPressed = isPressed(data, 'open-rank');
        const rkcy = geo.rankBox.y + geo.rankBox.h / 2 + pressDy(data, rankPressed);
        if (circleReady) {
            builder.blit(circleTex, rkx - r, rkcy - r, MENU_TOPBAR_VISUAL_D, MENU_TOPBAR_VISUAL_D);
            if (rankPressed) builder.circle(rkx, rkcy, r * 0.92, { fill: palette.shadowInk, alpha: 0.14 });
        } else {
            builder.circle(rkx, rkcy, r, {
                fill: rankPressed ? palette.cardPressed : palette.panel,
                stroke: palette.panelBorder,
                lineWidth: 2,
            });
        }
        const rankIcon = MENU_TEXTURES.iconRank;
        if (menuBitmapReady(rankIcon)) {
            const id = MENU_TOPBAR_ICON_D;
            builder.blit(rankIcon, rkx - id / 2, rkcy - id / 2, id, id);
        }
    }
}

/**
 * 虚线空槽（§5.4 口径 2）。RenderModel **无 dash 笔** ⇒ 合成 6/4 线段（同 `view-model::drawDashedRect`
 * 判例；段长/间隔已收进 `tuning.ts::WALL_SLOT_DASH[_GAP]`，与本处**同值不同源**的归并待授权）。
 */
function drawDashedSocket(builder: RenderModelBuilder, b: Box, color: string): void {
    const period = WALL_SLOT_DASH + WALL_SLOT_DASH_GAP;
    const lw = UI_CONTAINER.strokePanel;
    for (let px = 0; px < b.w; px += period) {
        const len = Math.min(WALL_SLOT_DASH, b.w - px);
        builder.line(b.x + px, b.y, b.x + px + len, b.y, color, lw);
        builder.line(b.x + px, b.y + b.h, b.x + px + len, b.y + b.h, color, lw);
    }
    for (let py = 0; py < b.h; py += period) {
        const len = Math.min(WALL_SLOT_DASH, b.h - py);
        builder.line(b.x, b.y + py, b.x, b.y + py + len, color, lw);
        builder.line(b.x + b.w, b.y + py, b.x + b.w, b.y + py + len, color, lw);
    }
}

/**
 * 橱窗 ◀▶：共享去箭头圆木底板 `MENU_TEXTURES.arrowBg` + 抠图左右箭头 `arrowIconLeft/Right`，
 * 高亮态由 normal 图程序化高亮（按下微移 + 提亮光环），边界态直接隐藏不留半透明残影。
 */
function drawArrow(
    builder: RenderModelBuilder,
    palette: BeadsPalette,
    data: MetaViewData,
    b: Box,
    dir: 'left' | 'right',
): void {
    const disabled = dir === 'left' ? data.carouselFirst : data.carouselLast;
    // 滑到最左/最右边界时按钮直接隐藏，不留半透明底板遮挡橱窗边框
    if (disabled) return;
    const pressed = isPressed(data, dir === 'left' ? 'carousel-prev' : 'carousel-next');
    const dy = pressDy(data, pressed);
    const cx = b.x + b.w / 2;
    const cy = b.y + dy + b.h / 2;
    const r = Math.min(b.w, b.h) * 0.44;
    if (menuBitmapReady(MENU_TEXTURES.arrowBg)) {
        builder.blit(MENU_TEXTURES.arrowBg, b.x, b.y + dy, b.w, b.h);
    } else {
        builder.circle(cx, cy, r, { fill: palette.woodFace });
    }
    const iconId = dir === 'left' ? MENU_TEXTURES.arrowIconLeft : MENU_TEXTURES.arrowIconRight;
    if (menuBitmapReady(iconId)) {
        builder.blit(iconId, b.x, b.y + dy, b.w, b.h);
    } else {
        builder.text(cx, cy + 2, dir === 'left' ? '‹' : '›', {
            fill: palette.woodText,
            font: 'bold 52px "PingFang SC", "Helvetica Neue", sans-serif',
            align: 'center',
            baseline: 'middle',
            shadow: { color: palette.shadowInk, offsetX: 0, offsetY: -2, blur: 2 },
        });
    }
    if (pressed) {
        // 与顶栏圆钮/CTA/侧钮/关闭叉统一口径：不透底、不画黄圈，改用深墨半透明按压叠层。
        builder.circle(cx, cy, r * 0.96, { fill: palette.shadowInk, alpha: 0.16 });
    }
}

/**
 * `[WXG-T-579]` 满星态珠圈框：以作品中心为心、边长 = `artW × MENU_FULLSTAR_FRAME.k`。
 * 画在作品**之上**（框图中央是真透明空心，正好露出花心）。
 */
function drawFullStarRing(
    builder: RenderModelBuilder,
    cx: number,
    cy: number,
    artW: number,
    ink: number | undefined,
): void {
    if (!menuBitmapReady(MENU_TEXTURES.arcRing)) return;
    const d = artW * MENU_FULLSTAR_FRAME.k;
    const opts = ink === undefined ? undefined : { alpha: ink };
    builder.blit(MENU_TEXTURES.arcRing, cx - d / 2, cy - d / 2, d, d, opts);
}

/**
 * `[WXG-T-916]` 未开放大关的**锁图占位主体**：`locked` 态不画大关图，只画这枚锁形（锁 = 展品）。
 * `[WXG-T-917]` art 定版：宽 = 作品框宽 × `MENU_LOCKED_ICON.scale`（0.45 ⇒ 146×198），
 * 锚点 = **玻璃可视区中心**（`clip` 顶 ↔ 台面 的中点；⛔ 不坐台面——锁是符号不是实物，
 * 落台需接触阴影 = 新增渲染层）；高度按纹理宽高比求（`[WXG-T-578]` 192×260 竖长件，⛔ 不拉方）。
 * **动效 = 静止**（art-bible §7.2：无受力源 + 未开放页非 CTA，循环动效读作「假可点」；
 * 用户 2026-11-12 交 art 定版）。缺图回落 = 圆章 +「锁」字（同 `drawWallLockBadge` 口径，零新数值零新色）。
 */
function drawLockedBadge(
    builder: RenderModelBuilder,
    palette: BeadsPalette,
    cx: number,
    cy: number,
    bw: number,
    ink: number | undefined,
): void {
    const w = bw * MENU_LOCKED_ICON.scale;
    const h = w / MENU_LOCKED_ICON.aspect;
    const opts = ink === undefined ? undefined : { alpha: ink };
    if (!menuBitmapReady(MENU_LOCKED_ICON.textureId)) {
        builder.circle(cx, cy, w / 2, { fill: palette.slot, stroke: palette.slotBorder, lineWidth: 2, ...opts });
        builder.text(cx, cy, '锁', {
            fill: palette.textDim, font: UI_FONT.button, align: 'center', baseline: 'middle', ...opts,
        });
        return;
    }
    builder.blit(
        MENU_LOCKED_ICON.textureId,
        cx - w / 2,
        cy - h / 2,
        w, h,
        opts,
    );
}

/**
 * `[WXG-T-522]` 单一作品腿：每页只画一件展品。
 * `[2026-12-12 · WXG-T-1256]` 用户令「主界面的珠面绘制与 boss 详情页要一致」⇒ `drawShowcaseFace`
 * 退化为详情页腿（`drawBeadFace`）的适配层，故本层需把**玩家珠面档**（`beadStyle` / `beadSize`）
 * 一并供给（与详情页同款透传，T-621 / T-910）⇒ 底块 tile 的 gauge 与风格两边同源。
 * `[2026-11-20 · WXG-T-1006]` 展品 = **大关收尾关（boss）**的展示腿：用户令
 * 「珠面没有用颜色数据 / 珠子形状看不清 ⇒ 用基色填充代替」+「图案按照进度等比例上下设置灰色」。
 * 进度 `progress` 以下自下而上全彩、其余置灰（通关 / 满星 = 1 ⇒ 全彩）。
 * `[2026-11-20 · WXG-T-1006 五改]` 用户令「图案要低对齐、完整落在底板上 / 两边与玻璃边界对齐」⇒
 * ⛔ 不再按名义框 `b.w`（325）画（会比玻璃可视区窄 49px，两侧各多缩进约 2 珠）。
 * `[WXG-T-916]` **未开启例外 = 锁图占位**（用户 2026-11-12 裁：橱窗只留锁形 + 木牌行 2
 * 「未开启」，参考选关锁格）。
 */
function drawShowcaseArt(
    builder: RenderModelBuilder,
    palette: BeadsPalette,
    g: AnchoredMenuGeo,
    level: BeadsLevelRaw | undefined,
    state: MetaBossState,
    progress: number,
    dx: number,
    alpha: number,
    comingSoon: boolean,
    styleId: string,
    beadSize: BeadSizeKind,
): void {
    if (alpha <= 0) return;
    const ink = alpha < 1 ? alpha : undefined;
    const b = g.showcaseArtBox;
    /**
     * `[八改]` 水平轴 = **玻璃裁切窗中心**（clip 150..607 → 378.5），⛔ 名义 art 框中心 374.5：
     * 背板玻璃内腔本身不居中于名义框，按框中心画会让右侧少半珠、按 142 起裁又会压左木框倒角。
     */
    const cx = g.clipBox.x + g.clipBox.w / 2;
    /** `[WXG-T-601]` 玻璃裁切顶 ↔ 圆台面(框底) 的可用高度（y-up，实测 374 设计 px）。 */
    const avail = g.clipBox.y + g.clipBox.h - b.y;
    if (comingSoon) {
        drawComingSoonMark(builder, palette, cx + dx, b.y + b.h / 2, ink);
        return;
    }
    // `[WXG-T-916]` 未开放大关 = 锁图占位（用户 2026-11-12 裁「参考关卡详情页做未开放标识」）：
    // ⛔ 不再画展品 / 磨砂 / 灰度（三条腿退场，K-053 留档），橱窗只留锁形。
    // `[WXG-T-917]` 锚点 = 玻璃可视区中心（`b.y + avail/2`，⛔ 不坐台面，口径见 `drawLockedBadge`）。
    if (state === 'locked') {
        drawLockedBadge(builder, palette, cx + dx, b.y + avail / 2, b.w, ink);
        return;
    }
    if (level !== undefined) {
        // ⚠ 基色填充 = 多条矢量命令，无单命令 alpha ⇒ `reduceMotion` 交叉淡变按中点硬切
        // （alpha < 0.5 不画），否则两页展品会以全彩叠在同一位置。普通滑动 alpha 恒 1。
        if (alpha < 0.5) return;
        // `[WXG-T-1032]` 豆面 contain-fit **debug框**（`g.showcaseFrameBox`）：贴着宽或高对齐、
        // 框内两轴居中；框底贴台面、左右居中由框保证（⛔ 再按 `avail` 见方自算落位）。
        const f = g.showcaseFrameBox;
        drawShowcaseFace(builder, level, f.x + dx, f.y, f.w, f.h, progress, palette, styleId, beadSize);
    } else {
        drawDashedSocket(builder, { x: cx - b.w / 2 + dx, y: b.y, w: b.w, h: b.h }, palette.slotDashed);
    }
    // `[WXG-T-1006 四改 · 2026-11-20]` M2 底缘接触影已退场（用户：「滑动时托盘上有个暗色纹理条」）：
    // 原三条半透明暗带随 `dx` 平移，滑动中扫过圆台读作异物 ⇒ 整件删除，橱窗不再画任何落地影。
    // `[WXG-T-579]` 满星态珠圈框（同口径，边长随作品框宽缩放 ⇒ 两条腿不各钉一个像素）。
    if (state === 'fullstar') drawFullStarRing(builder, cx + dx, b.y + b.h / 2, b.w, ink);
}

/** `[WXG-T-953]` 该页是否有可装裱的「实物展品」（锁 / 置灰 / 空槽 = 无）。 */
function hasShowcaseItem(level: BeadsLevelRaw | undefined, state: MetaBossState, comingSoon: boolean): boolean {
    return level !== undefined && !comingSoon && state !== 'locked';
}

/**
 * `[WXG-T-953]` 装裱层固定上层（`unclip()` 之后）：M1 暗角。
 * 包围盒 = 玻璃顶 ↔ 台面（`[WXG-T-601]`）、以 art 中心居中的正方形（两腿实际绘制宽 ≈ `avail`）。
 * M1 只画「有实物展品」的态。
 * `[WXG-T-1032]` M3 压边曾改落 `showcaseFrameBox`（底贴台面、左右居中）。
 * `[WXG-T-1034]` **M3 压边 + M4 受光线整体退场**（用户：「可能不需要这个框」⇒ 装饰意图由豆面
 * 本体 + 烘焙背板承担；空槽边界职责归 `drawDashedSocket`）；`showcaseFrameBox` 保留为纯几何
 * （豆面 contain-fit 目标框 + `open-levels` 热区），⛔ 不再描边。
 */
function drawShowcaseMount(
    builder: RenderModelBuilder,
    palette: BeadsPalette,
    g: AnchoredMenuGeo,
    withArt: boolean,
): void {
    const art = g.showcaseArtBox;
    const clip = g.clipBox;
    const size = clip.y + clip.h - art.y;
    const x = clip.x + clip.w / 2 - size / 2;
    const top = art.y + size;
    if (!withArt) return;
    const v = MENU_MOUNT.vignette;
    const outer = v.bands[0]!.w;
    const sideY = art.y + outer;
    const sideH = size - outer * 2;
    for (let i = 0; i < v.bands.length; i += 1) {
        const band = v.bands[i]!;
        const opts = { fill: palette.shadowInk, alpha: band.alpha, radius: v.radius };
        builder.rect(x, top - band.w, size, band.w, opts);
        builder.rect(x, art.y, size, band.w, opts);
        builder.rect(x, sideY, band.w, sideH, opts);
        builder.rect(x + size - band.w, sideY, band.w, sideH, opts);
    }
}

/** 空橱窗中央的置灰花。半径写死，热路径不分配。 */
const SOON_PETALS = 6;
const SOON_RING = 108;
const SOON_CORE_R = 40;
const SOON_PETAL_R = 32;

function drawComingSoonMark(
    builder: RenderModelBuilder,
    palette: BeadsPalette,
    cx: number,
    cy: number,
    alpha: number | undefined,
): void {
    const mark = {
        fill: palette.locked,
        stroke: palette.textDim,
        lineWidth: 3,
        ...(alpha === undefined ? {} : { alpha }),
    };
    builder.circle(cx, cy, SOON_CORE_R, mark);
    for (let i = 0; i < SOON_PETALS; i++) {
        const a = (Math.PI * 2 * i) / SOON_PETALS - Math.PI / 2;
        builder.circle(cx + Math.cos(a) * SOON_RING, cy + Math.sin(a) * SOON_RING, SOON_PETAL_R, mark);
    }
}

/** 木牌上的「敬请期待」。`alpha` ≤ 0 不画。
 *
 * `[WXG-T-600]` 字型与**单行关序同档**（{@link PLATE_TITLE_FONT}）。旧稿写死 `UI_FONT.button`（30）
 * 的理由是「提示语不是关名」—— 但两者落的是**同一个槽**（`plateSingleCy`，牌面正中），
 * 30 与 34 并排会看出「同一位置、两套字号」，翻到空橱窗页时牌面会突然缩水一圈。
 */
function drawComingSoonPlate(
    builder: RenderModelBuilder,
    g: AnchoredMenuGeo,
    palette: BeadsPalette,
    alpha: number,
): void {
    if (alpha <= 0) return;
    const a = alpha < 1 ? alpha : undefined;
    builder.text(g.plateCx, g.plateSingleCy, ARC_COMING_SOON, {
        // `[WXG-T-597]` 同压牌面亮木 ⇒ 与关名同墨（`wood_edge` 4.68:1 够用，但既然牌面墨已独立成
        // 令牌，这里跟着走，避免牌上出现两种深棕）。
        fill: palette.plateTitleInk,
        font: PLATE_TITLE_FONT,
        align: 'center',
        baseline: 'middle',
        ...(a === undefined ? {} : { alpha: a }),
    });
}

/**
 * 木牌第一行（关名）字型：**34 粗体**（`[WXG-T-599]`；`[WXG-T-597]` 曾是 40）。
 *
 * 演进：`UI_FONT.button`（30 常规）→ `panelButton`（`bold 30px`，WXG-T-596）→ `plateTitle`
 * （`bold 40px`，WXG-T-597）→ **34px**（本批：用户 2026-11-07 判「相比设计稿，现在字号有点大」）。
 * 40 那批把稿的「1.70 层级」当唯一目标、却没先把「稿像素 ↔ 设计像素」归一，于是整体偏大 19%；
 * 本批按胶囊宽归一（1.32）重算，34px 墨高 ≈29.9 ≈ 稿的 29.5 ⇒ 与稿持平，层级 34/22 = **1.55**。
 */
const PLATE_TITLE_FONT = UI_FONT.plateTitle;
/**
 * 木牌第二行：**胶囊底 + 次行墨**（`[WXG-T-596]` 立件，`[WXG-T-597]` 换稿值，`[WXG-T-599]` 缩档）。
 *
 * 为什么不直接压墨：牌面亮木实测 `(233,164,92)`，旧墨 `wood_face #8A5B34` 压上去只有
 * **2.74:1 ❌**（既有 a11y 缺陷、且违反拆册件 §4 早已定的 `woodText` 口径）。稿的做法是
 * 「深棕胶囊 + 浅暖墨」，`WXG-T-597` 起**改用稿实测值**（`plate_pill #795127` / `plate_sub_ink #E8D098`
 * = **4.61:1** ✓），不再借 `wood_face`/`wood_text`。
 *
 * 几何见 {@link MENU_PLATE_PILL}：宽 130 照稿与拆册件；高 `26 → 33 → 27`。33 是为「次行锁死 28
 * 时保住稿的 0.72 比值」而加厚；本批次行缩到 22（`UI_FONT.plateSub`）⇒ 胶囊按同一比值回落到
 * `22×0.88 / 0.72 ≈ 27`，实得 **0.72** ✓。
 */
function drawPlateSub(
    builder: RenderModelBuilder,
    g: AnchoredMenuGeo,
    palette: BeadsPalette,
    text: string,
    a: number | undefined,
): void {
    builder.rect(g.plateCx - MENU_PLATE_PILL.w / 2, g.plateLine2Cy - MENU_PLATE_PILL.h / 2,
        MENU_PLATE_PILL.w, MENU_PLATE_PILL.h, {
            fill: palette.platePill,
            radius: MENU_PLATE_PILL.h / 2,
            ...(a === undefined ? {} : { alpha: a }),
        });
    builder.text(g.plateCx, g.plateLine2Cy, text, {
        fill: palette.plateSubInk, font: UI_FONT.plateSub, align: 'center', baseline: 'middle',
        ...(a === undefined ? {} : { alpha: a }),
    });
}
/** 木牌上的关名 / 关序（`[WXG-T-598]` 起第二行**恒为关序**）。`alpha` ≤ 0 不画。
 *
 * 只剩两条分支：**有展示名** ⇒ 两行（关名 / `第 N 关`）；**无** ⇒ 单行 `第 N 关`。
 *
 * `[WXG-T-524 §5-A 乙]` 早已裁定「木牌第二行 = 关序『第 N 关』」，`★ n/m`（WXG-T-346）与
 * 大关 `N/M`（WXG-T-566）两个进度件**自木牌退场**（选关页仍保留），但一直没落码。
 * `[WXG-T-598]` 用户令「应该是关序『第 N 关』、胶囊宽度暂不需要增加」⇒ 本批补齐，
 * 函数**不再接进度实参**（传了也没处画）。
 *
 * ⚠ 信息影响（在册已裁，不是丢失 bug）：主菜单木牌不再显示门票 ★ 进度，该读数在选关页
 * （`arc-level-select`）仍有。若日后要回木牌，⛔ 别塞回第二行 —— 应另立第三行或换件。
 *
 * 字号 = 关名 {@link PLATE_TITLE_FONT}（34 粗）/ 次行 `plateSub`（22 粗，`WXG-T-599` 缩档；
 * ⛔ 仍随 E2 放大，见 `menu-layout-implementation-spec §10`）；墨与底 = `plate_sub_ink` / `plate_pill`；
 * 关名墨 = `plateTitleInk`。
 * 宽度：`第 12 关` 在 22px 下 ≈ 75 < 胶囊 130 ⇒ 「宽度暂不增加」的裁定余量更足。
 */
function drawPlateTitle(
    builder: RenderModelBuilder,
    lv: BeadsLevelRaw,
    g: AnchoredMenuGeo,
    palette: BeadsPalette,
    alpha: number,
    /** `[WXG-T-913]` 关名覆盖（大关名）：陈列关改为中途小关后由 shell 供大关名；缺省 ⇒ `lv.title`。 */
    titleOverride?: string,
    /** `[WXG-T-914]` 第二行覆盖（状态词）：无在推的关时 shell 供「已通关 / 未开启」；缺省 ⇒ `第 N 关`。 */
    seqLabelOverride?: string,
): void {
    if (alpha <= 0) return;
    const seq = seqLabelOverride ?? `第 ${lv.id} 关`;
    const a = alpha < 1 ? alpha : undefined;
    const title = titleOverride ?? lv.title;
    if (title) {
        builder.text(g.plateCx, g.plateLine1Cy, title, {
            fill: palette.plateTitleInk, font: PLATE_TITLE_FONT, align: 'center', baseline: 'middle',
            ...(a === undefined ? {} : { alpha: a }),
        });
        drawPlateSub(builder, g, palette, seq, a);
    } else {
        builder.text(g.plateCx, g.plateSingleCy, seq, {
            fill: palette.plateTitleInk, font: PLATE_TITLE_FONT, align: 'center', baseline: 'middle',
            ...(a === undefined ? {} : { alpha: a }),
        });
    }
}

/**
 * `[P0 静态温暖 · 2026-10-30 用户令「太空、要暖，但保持静态」]`
 * 背景 / 陈列层参数。全部低对比、零位图、零动画：脏帧门控照常生效（静止帧零重绘）。
 * 本批为验证参数，拍板后按 art 变更单迁入 `tuning/menu.ts`；⛔ 不新增 palette hex。
 */
const MENU_WARM = {
    deskH: 140,
    deskAlpha: 0.07,
    deskEdgeAlpha: 0.03,
    vignette: 0.032,
    vignetteSpan: 96,
    // 左上斜射光束：一张带 alpha 的暖白图，blit 一次。
    // ⚠ 曾用 8 层同心三角形：每层 alpha 0.0075 只能提亮 0.8/255（bg_base 241 到白共 14 级），
    // 实测量出来完全不可感，却白占 8 个 DrawCall ⇒ 改位图。
    // 图内 alpha 峰值 0.857（241→253 所需）、跳 0–219 共 219 级 ⇒ 无 banding，无需抖动。
    beamW: 400 / 750,
    beamH: 650 / 1334,
    // `[WXG-T-1022]` 陶盆四参数（potX/potW/potAspect/potBottom）已随陶盆件连腿清理退场。
    // `[WXG-T-586]` 层板 / 台座 / 落地影 / 光锥 的 8 个参数（`shelfInset` / `shelfH` / `shelfLift` /
    // `riserW` / `riserH` / `shadowW` / `shadowH` / `coneAlpha`）已随 v1 绘制腿删除 ——
    // 这些件全部烘进背板，参数无消费者。
} as const;

/**
 * 背景静态暖层（画在全部内容之下）：整屏木屋背板位 → 否则退回程序化底。
 * `[P0 静态温暖 · 2026-10-31]` 位图腿命中时**不再叠**桌面暖带 / 分界线 / 四角暗角：
 * 这三类已经烘进图里，叠上去会双重压暗（且多 0.51 Mpx 填充）。缺图 ⇒ 原程序化行为逐字不变。
 * 光束与陶盆同理退场：背板里已带左上斜射光与左下陶盆/木箱，再叠会出「双花盆」。
 */
export function drawMenuBackdrop(
    builder: RenderModelBuilder,
    palette: BeadsPalette,
    a: MenuAnchors,
): void {
    const hasBackdrop = menuBitmapReady(MENU_TEXTURES.backdropFull);
    if (hasBackdrop) {
        // `[WXG-T-585]` 甲案：Figma 整张扩图（750×1750）**一次 blit** 覆盖全部机型（木屋 / 玻璃柜 /
        // 射灯 / 层板 / 空木牌 / 左右陈设 / 桌面拼豆全在图里），⛔ 不拉高（纵向拉伸会把柜体与圆台拉变形）。
        // 先铺一层全屏墙色：防止亚像素缝透出画布底色（浅米）。
        builder.rect(0, 0, DESIGN_W, a.H, { fill: palette.plaqueFace });
        const topPad = menuBackdropTopPad(a.H, a.st, a.btTopY, a.sb);
        // 框底 = H − topPad − (E + 1334) ⇒ 图内 y=E 恒落在屏 y=topPad；屏内窗口随 H
        // 自动滑到「上扩 pad + 原 1334 + 下扩 pad」，`MENU_V2.*` 全部 y 读数零改动、零接缝。
        // `[宽屏扩图]` 1050×1750（左右各 +150px，中心 750px 逐像素贴回原图）；
        // 居中绘于 x=-150..900，竖屏手机裁去两侧、宽屏/iPad 露出自然延展木墙。
        builder.blit(MENU_TEXTURES.backdropFull,
            -150, a.H - topPad - (MENU_V2_BG_EXPAND + DESIGN_H),
            DESIGN_W + 300, MENU_V2_BG_H);
    } else {
        // 桌面暖带 + 分界线（CTA 后画，会盖住它）
        builder.rect(0, 0, DESIGN_W, MENU_WARM.deskH, {
            fill: palette.woodSheen,
            alpha: MENU_WARM.deskAlpha,
        });
        builder.line(0, MENU_WARM.deskH, DESIGN_W, MENU_WARM.deskH, palette.woodEdge, 1, MENU_WARM.deskEdgeAlpha);
        // 四角暗角：四条边带，把视线压回橱窗
        const v = MENU_WARM.vignette;
        const s = MENU_WARM.vignetteSpan;
        builder.rect(0, 0, DESIGN_W, s, { fill: palette.shadowInk, alpha: v * 0.9 });
        builder.rect(0, a.H - s, DESIGN_W, s, { fill: palette.shadowInk, alpha: v * 0.7 });
        builder.rect(0, 0, s, a.H, { fill: palette.shadowInk, alpha: v * 0.8 });
        builder.rect(DESIGN_W - s, 0, s, a.H, { fill: palette.shadowInk, alpha: v * 0.8 });
    }
    // 左上斜射光束：画在暗角之上（光连边缘一起照亮，否则会被左上两条边带吃掉约 8/255）。
    // 边界与衰减取自 lock-s88 实测（顶边 0.40·W、左边 0.34·H、羽化 170px）。
    // 缺图则该层缺席——光照是润色，不承担任何可读性，⛔ 不用程序化件顶替。
    // 背板自带光照 ⇒ 命中背板时本层不画（否则光束把橱窗中部冲淡）。
    if (!hasBackdrop && menuBitmapReady(MENU_TEXTURES.beam)) {
        builder.blit(MENU_TEXTURES.beam, 0, a.H * (1 - MENU_WARM.beamH),
            DESIGN_W * MENU_WARM.beamW, a.H * MENU_WARM.beamH);
    }
    // `[WXG-T-1022]` 左下陶盆（位图腿）已随用户裁定「没用」连腿清理退场（v2 背板自带同款陈设，
    // 该件仅背板缺失异常腿可达）。beam（光束）为缺图腿唯一氛围件保留。
}

export function drawMenuAnchored(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    g: AnchoredMenuGeo,
    withSignage: boolean,
): void {
    drawTopbar(builder, data, palette, g);
    // `[WXG-T-585]` 背板已烘「橱窗木框 + 玻璃 + 射灯 + 层板 + 圆台 + 空木牌」⇒ 程序化柜体系列
    // （落地影 / 窗框 / 层板木托 / 射灯光晕 / 虚线空槽）整体退场，否则双框、双台座、双层板。
    // ⚠ 2026-11-07 切生产后这些 v1 件已从代码删除（`drawCaseShadow` / `drawCaseStage` /
    // `drawCaseLight` / `drawShowcaseItem` / `MENU_CASE_INTERIOR_BAKED` 分支）。
    // 资源条嵌在橱窗顶部（v3.6）：覆盖楣的上 46 px。
    drawResourceBar(builder, data, palette, g.barBox);
    // `[WXG-T-1360]` 渐进 UI 入口矩阵：仅开启时收窄；缺省/关闭 ⇒ 与旧版零差异。
    const flags = data.progressiveUnlock === true ? data.unlockFlags : undefined;
    // `[2026-12-25]` 用户令：初始化（L01）主界面也要显示右箭头且滑动橱窗有左右滑动效果
    // ⇒ 走马灯导航腿（◀▶ 箭头 + 拖动/换页滑动动画）不再受 `carouselAndLevels` 渐进屏蔽。
    if (flags !== undefined) {
        drawMenuTableStillLifeProps(builder, g, palette, flags);
    }
    // 走马灯（落地单 §8）：窗框不动，豆画 + 盖章在玻璃内水平滑，裁到 clipBox。
    const state: MetaBossState =
        data.carouselState ?? (data.carouselLevel !== undefined ? 'cleared' : data.maxUnlockedLevel > 0 ? 'pushing' : 'locked');
    const slide = data.reduceMotion ? 0 : (data.carouselDx ?? 0);
    const travel = data.carouselT ?? 0;
    builder.clip(g.clipBox.x, g.clipBox.y, g.clipBox.w, g.clipBox.h);
    // 单一作品腿：台面/内景/射灯已烘进背板 ⇒ 只画一件作品（无光晕/徽章/沙漏/层板）。
    drawShowcaseArt(builder, palette, g, data.carouselArtLevel, state,
        data.carouselProgress ?? (state === 'pushing' ? 0 : 1), slide,
        data.reduceMotion ? 1 - travel : 1, data.carouselComingSoon === true,
        data.beadStyle, data.beadSize);
    if ((data.carouselPeer !== undefined || data.carouselPeerComingSoon === true) && travel > 0) {
        const sign = data.carouselPeerSign ?? (slide < 0 ? 1 : -1);
        const peerDx = data.reduceMotion ? 0 : slide + sign * g.clipBox.w;
        const peerState: MetaBossState = data.carouselPeerState ?? 'cleared';
        drawShowcaseArt(
            builder, palette, g, data.carouselPeerArtLevel, peerState,
            data.carouselPeerProgress ?? (peerState === 'pushing' ? 0 : 1),
            peerDx, data.reduceMotion ? travel : 1, data.carouselPeerComingSoon === true,
            data.beadStyle, data.beadSize,
        );
    }
    builder.unclip();
    // `[WXG-T-953]` 装裱层固定上层（M1 → M3 → M4）。M1 只在「窗口里有实物展品」时画；
    // 滑动途中两页任一有实物即保留，避免从锁页滑向成品页时暗角在末帧才跳出。
    drawShowcaseMount(builder, palette, g,
        hasShowcaseItem(data.carouselArtLevel, state, data.carouselComingSoon === true)
        || (travel > 0
            && hasShowcaseItem(data.carouselPeerArtLevel, data.carouselPeerState ?? 'cleared', data.carouselPeerComingSoon === true)));
    // `[WXG-T-585]` 通关章（玻璃右上 90×89.5）：只在「已通关 / 满星」两态盖，
    // 锁定与推关不盖（进度已达意，⛔ 不等于盖章）。
    if (g.sealBox !== undefined && (state === 'cleared' || state === 'fullstar')
        && menuBitmapReady(MENU_TEXTURES.seal)) {
        builder.blit(MENU_TEXTURES.seal, g.sealBox.x, g.sealBox.y, g.sealBox.w, g.sealBox.h);
    }
    // 木牌板固定。文字按 travel 两段淡变（先出后进，不重叠）。
    // `[WXG-T-585]` 背板已烘空白木牌本体 ⇒ 本体 blit 退场（再贴一次会盖住烘好的牌面与铆钉），只留两行文字。
    const fade = plateFade(travel);
    {
        if (data.carouselComingSoon === true) drawComingSoonPlate(builder, g, palette, fade[0]);
        // `[WXG-T-598]` 木牌只吃关名 + 关序；门票 ★ / 大关 N/M 两组读数自木牌退场（选关页仍有），
        // 故不再往下传进度实参。
        else if (data.carouselLevel !== undefined) {
            drawPlateTitle(builder, data.carouselLevel, g, palette, fade[0], data.carouselTitle, data.carouselSeqLabel);
        }
        if (data.carouselPeerComingSoon === true) drawComingSoonPlate(builder, g, palette, fade[1]);
        else if (data.carouselPeer !== undefined) {
            drawPlateTitle(builder, data.carouselPeer, g, palette, fade[1], data.carouselPeerTitle, data.carouselPeerSeqLabel);
        }
    }
    // `[WXG-T-1043 → T-1054]` 门槛预告知胶囊条退场（用户 2026-11-24 令「去掉」；缺口保留在木牌第二行）。
    // ◀▶ 翻页（热区 = `carousel-prev/next`；恒画，首/末页边界由 `drawArrow` 自行隐藏）。
    drawArrow(builder, palette, data, g.arrowL, 'left');
    drawArrow(builder, palette, data, g.arrowR, 'right');
    // 招牌：位图优先（`ui_menu_signboard` 1098×722，绳 118）；缺 ⇒ beadText / 系统字体回落
    // （两腿互斥，同静态档；中心 = signBox 中心）。`ui_menu_logo` 960×772 的 v1 件已随切生产退场。
    if (menuBitmapReady(MENU_TEXTURES.signboard)) {
        builder.blit(MENU_TEXTURES.signboard, g.signBox.x, g.signBox.y, g.signBox.w, g.signBox.h);
    } else if (withSignage) {
        // 字样居中于板心（图顶 − boardCyOff），非图框中心（图框含绳，板心偏下）。
        // `[WXG-T-587]` 板心由「绳高 + 板体高」现算（`MENU_PLACEMENT` 单一真源），
        // ⛔ 不再读 `MENU_SIGN_FRAME.boardCyOff` —— 那枚是 v1 的读数（298 高图取 216），
        // 换 v2 的 361 高图后会偏高 ≈23 px（WXG-T-586 登记的同批缺陷）。
        const signCy = g.signBox.y + g.signBox.h
            - (MENU_PLACEMENT.boardOff + (MENU_PLACEMENT.signH - MENU_PLACEMENT.boardOff) / 2);
        const beads = drawBeadText(builder, COPY_TOKENS.app_name, signCy, SIGN_MATRIX_N, SIGN_BEAD_PITCH);
        if (beads === 0) {
            builder.text(DESIGN_W / 2, signCy, COPY_TOKENS.app_name, {
                fill: palette.text,
                font: UI_FONT.title,
                align: 'center',
                baseline: 'middle',
            });
        }
    }
    // slogan 已退场（落地单 v3.5，用户 2026-10-15 裁：五档坐标图本无此元素，SE 档板→条仅 19px 放不下）。
    // CTA：**整枚位图**（源图 756×358 恰为目标尺寸，「开始」已烘进图）+ 浏览态文字；缺 ⇒ 旧纸钮。
    // 按下：pressed 源纹自带台面下移（D=16 源 px，⛔ 不再叠运行时位移）⇒ 文案按 D/源高 同比下沉；
    // 缺 pressed 纹 ⇒ normal 纹 + 运行时下沉（与纸钮同口径）。
    // ⚠ 2026-11-07 切生产后 `ui_btn_start_9s` 九宫腿与 `ctaLabel` 艺术字腿已删除（v2 件非九宫、文字已烘）。
    const ctaPressed = isPressed(data, 'start');
    if (menuBitmapReady(MENU_TEXTURES.ctaV2)) {
        const dy = pressDy(data, ctaPressed);
        builder.blit(MENU_TEXTURES.ctaV2, g.ctaBox.x, g.ctaBox.y + dy, g.ctaBox.w, g.ctaBox.h);
        if (ctaPressed) {
            builder.rect(g.ctaBox.x + 12, g.ctaBox.y + dy + 10, g.ctaBox.w - 24, g.ctaBox.h - 20, {
                fill: palette.shadowInk,
                alpha: 0.12,
                radius: 48,
            });
        }
        // `[WXG-T-593]` 2026-11-07 用户令「去掉『继续 · 第N关』字样」：整枚 CTA 位图**已烘「开始」**，
        // 任何再叠字都会与烙字压在一起（旧逻辑在离开起点页时叠 `继续 · 第{n}关`）⇒ **恒不叠字**。
        // `textDy`（按下态同比例下沉的写字基准）随之退役 —— 无文字消费方；
        // `carouselOnStartPage` / `startLevelSeq` 字段保留（走马灯其它语义仍用），但 CTA 不再消费。
    } else {
        drawButton(builder, palette, g.ctaBox.x, g.ctaBox.y + pressDy(data, ctaPressed), g.ctaBox.w, g.ctaBox.h, 'accent', 14, label('start', data), UI_FONT.button, ctaPressed);
    }
    // `[主界面边侧重排 v2]` `bot-demo` 已撤出主界面常驻位（迁关卡详情页 / L1 引导），此处不再绘制。
    // `[2026-12-26]` 展厅钮：改为与设置钮/公告钮同款圆底（`MENU_TEXTURES.btnCircle`）+ 展厅 icon（`iconGallery`）。
    if (flags === undefined || flags.openGallery) {
        const galleryPressed = isPressed(data, 'open-gallery');
        const gcx = g.galleryBox.x + g.galleryBox.w / 2;
        const gcy = g.galleryBox.y + g.galleryBox.h / 2 + pressDy(data, galleryPressed);
        const gr = MENU_TOPBAR_VISUAL_D / 2;
        if (menuBitmapReady(MENU_TEXTURES.btnCircle)) {
            builder.blit(MENU_TEXTURES.btnCircle, gcx - gr, gcy - gr, MENU_TOPBAR_VISUAL_D, MENU_TOPBAR_VISUAL_D);
            if (galleryPressed) builder.circle(gcx, gcy, gr * 0.92, { fill: palette.shadowInk, alpha: 0.14 });
        } else {
            builder.circle(gcx, gcy, gr, {
                fill: galleryPressed ? palette.cardPressed : palette.panel,
                stroke: palette.panelBorder,
                lineWidth: 2,
            });
        }
        const iconD = MENU_TOPBAR_ICON_D;
        if (menuBitmapReady(MENU_TEXTURES.iconGallery)) {
            builder.blit(MENU_TEXTURES.iconGallery, gcx - iconD / 2, gcy - iconD / 2, iconD, iconD);
        } else {
            // 程序化降级腿：简约暖棕画框 + 山线 + 小豆点（对齐 settings/calendar 线性图标语言）。
            const fw = iconD * 0.72;
            const fh = iconD * 0.62;
            builder.rect(gcx - fw / 2, gcy - fh / 2, fw, fh, {
                stroke: palette.plateTitleInk,
                lineWidth: 3,
                radius: 4,
            });
            builder.line(gcx - fw * 0.34, gcy - fh * 0.2, gcx - fw * 0.08, gcy + fh * 0.08, palette.plateTitleInk, 2.5);
            builder.line(gcx - fw * 0.08, gcy + fh * 0.08, gcx + fw * 0.12, gcy - fh * 0.08, palette.plateTitleInk, 2.5);
            builder.line(gcx + fw * 0.12, gcy - fh * 0.08, gcx + fw * 0.32, gcy - fh * 0.2, palette.plateTitleInk, 2.5);
            builder.circle(gcx + fw * 0.2, gcy + fh * 0.18, 3, { fill: palette.plateTitleInk });
        }
    }
    // `[WXG-T-1190 · TODO-MT-04]` 每日钮（Q2=A）：主界面边侧重排 v3 起落左列第 3 行，共用侧钮族厚木切图。
    if (flags === undefined || flags.openDaily) {
        const dailyPressed = isPressed(data, 'open-daily');
        drawButton(builder, palette, g.dailyBox.x, g.dailyBox.y + pressDy(data, dailyPressed),
            g.dailyBox.w, g.dailyBox.h, 'wood', UI_CONTAINER.radiusCard,
            label('open-daily', data), UI_FONT.label, dailyPressed, false, true, MENU_TEXTURES.btnSideWood);
        // 未完成当日 ⇒ 右上小红点（画法对齐签到红点：`palette.danger` + `MENU_SIGNIN_DOT_R`，零新色）。
        // `daily` 缺省（无 meta 宿主）⇒ 恒视为未完成（红点常驻，点击仍可由壳层放行弹窗）。
        if (data.daily === undefined || data.daily === null || !data.daily.clearedToday) {
            builder.circle(g.dailyBox.x + g.dailyBox.w - MENU_SIGNIN_DOT_R - 2,
                g.dailyBox.y + g.dailyBox.h - MENU_SIGNIN_DOT_R - 2, MENU_SIGNIN_DOT_R, {
                    fill: palette.danger,
                    stroke: palette.panel,
                    lineWidth: 2,
                });
        }
    }
    // `[主界面边侧重排 v3]` 公告钮已上提顶栏右上角（绘制并入 `drawTopbar`），此处不再画侧钮厚木切图。
    // `[WXG-T-432]` 好友榜入口原为 CTA 左侧纸钮（T1 纸面 + 文字），`WXG-T-487` 上提为顶栏圆钮，
    // 绘制已并入 `drawTopbar`（第四枚），此处不再画左下文字钮。
    // `[WXG-T-497]` 版本号已迁设置页脚（`settings-content::drawSettingsAbout`）⇒ 本页不再画，
    // 屏底净空带维持无文字（不注册热区）。
    // `[WXG-T-1334]` 咪豆场景 1（主界面左中）：缺省 / 不可见 / 纹理未就绪 ⇒ 0 指令 0 空框。
    if (data.shopCat?.visible === true && (flags === undefined || flags.catPet)) {
        drawShopCat(builder, g.catBox, data.shopCat, data.shopCatTimeSec ?? 0, data.reduceMotion, undefined, g.catBubbleBox);
    }
    // `[WXG-T-1360]` 回厅全局单槽通知气泡（猫爪暖木胶囊，锚定对应入口；`null`/缺省零命令）。
    const notice = data.activeMetaNotice;
    if (notice !== null && notice !== undefined && notice.text !== '') {
        const anchor = noticeAnchorBox(g, notice.anchorBtnId, flags);
        if (anchor !== undefined) {
            drawCatPawSpotlightBubble(builder, anchor, notice.text, palette, data.reduceMotion === true, pawBubbleDirFor(anchor));
        }
    }
}

/** `[WXG-T-1360]` 通知气泡锚点解析（隐藏入口 ⇒ `undefined`，不画悬空气泡）。 */
function noticeAnchorBox(
    g: AnchoredMenuGeo,
    anchorBtnId: string,
    flags: MetaViewData['unlockFlags'],
): Box | undefined {
    switch (anchorBtnId) {
        case 'open-gallery':
            return flags === undefined || flags.openGallery ? g.galleryBox : undefined;
        case 'open-signin':
            return flags === undefined || flags.openSignin ? g.mailHit : undefined;
        case 'open-skins':
            return flags === undefined || flags.openSkins ? g.skinsHit : undefined;
        case 'open-rank':
            return flags === undefined || flags.openRank ? g.rankHit : undefined;
        case 'open-daily':
            return flags === undefined || flags.openDaily ? g.dailyBox : undefined;
        case 'bot-demo':
            return undefined;
        case 'open-settings':
            return g.settingsHit;
        case 'open-levels':
            return g.showcaseFrameBox;
        case 'cat-pet':
            return flags === undefined || flags.catPet ? g.catBox : undefined;
        case 'start':
            return g.ctaBox;
        default:
            return undefined;
    }
}

