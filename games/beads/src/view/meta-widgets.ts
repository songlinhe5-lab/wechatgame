/**
 * MetaView 通用控件与文案（WXG-T-420 T7 切出）：钮画法 / 作品格 / 文案表 / 按下态 /
 * 位图可用性注入（`setMenuBitmapResolver`）。主菜单与选关页共用 ⇒ 位于二者之下、⛔ 不反依赖页面。
 */

import { LEVEL_DETAIL_TEXTURES } from '../config/tuning/level-detail.js';
import { LEVEL_SELECT_GEO, LEVEL_SELECT_TEXTURES } from '../config/tuning/level-select.js';
import { UI_CONTAINER } from '../config/tuning/menu-shop-cat.js';

import { COPY_TOKENS } from '../config/copy-tokens.js';
import { grayFx, nineSliceFx, type RenderModelBuilder } from '@wxgame/framework';
import { beadFadedInksFor, withAlpha, type BeadsPalette } from './palette.js';
import { drawBeadFace, resetSignageWarnings } from './menu-signage.js';
import { drawHitBox } from './debug-layer.js';
import { UI_FONT, pressOffset } from './ui-theme.js';
import { drawButton } from './ui-widgets.js';
import { settingsContentLabel } from './settings-content.js';
import type { Box, MetaAction, MetaButton, MetaViewData } from './meta-types.js';
import type { LevelSelectCellViewModel, LevelSelectViewModel } from './level-select-view-model.js';
/**
 * `[WXG-T-937]` 位图可用性注入点已下沉 `view/bitmap-ready.ts`（避免与 `settings-content`
 * 互相引用成环）；本件仅 re-export，宿主注入点与查询口径不变。
 */
export { menuBitmapReady, setMenuBitmapResolver } from './bitmap-ready.js';
import { menuBitmapReady } from './bitmap-ready.js';


// ── 走马灯小卡（menu-architecture §1.3 第五轮终裁：主菜单主区 = 单卡进度展示，卡 = 唯一选关入口）。
//    几何由 {@link anchoredGeo} 逐机算定（`bossBox` 图位 ⇒ `[WXG-T-281]` 旧白卡退场）⇒ 静态档 `CAROUSEL_BOX` 已随锚定档退场。
/** 星级_label 查表（取代旧每帧 `'★'.repeat(n)+'☆'.repeat(3-n)` ⇒ 逐字同串、每帧零字符串分配）。 */
export const STAR_LABELS: readonly string[] = ['☆☆☆', '★☆☆', '★★☆', '★★★'];
/** 顶栏三颗全部实装（`[WXG-T-365]`：中档由公告预留位升格为装扮馆入口 ⇒ 预留数组与禁用态退场）。 */

export function label(id: MetaAction, data: MetaViewData): string {
    switch (id) {
        // EP12-S6 · P-7：**钮标签一律读文案表**（`tokens.md §7` / `menu-architecture §6`），⛔ 不落字面。
        case 'start':
            // `[WXG-T-593]` 2026-11-07 用户令：**去掉续关字样**（原 `继续 · 第{n}关`）⇒ 主钮恒为 `开始游戏`。
            // 原 `[WXG-T-490]` 浏览态自证（走马灯离开起点页时换文案）随之退场；且 CTA 整枚位图已烘「开始」，
            // 视觉上只剩烙字。`btn_start_resume_label` 令牌保留（K-053 留档）但**当前无引用、不上屏**。
            return COPY_TOKENS.btn_start_label;
        // `[WXG-T-993]` EP15 机器人演示入口（主菜单 CTA 左侧纸钮）。
        case 'bot-demo':
            return COPY_TOKENS.btn_bot_demo_label;
        case 'open-gallery':
            return COPY_TOKENS.btn_gallery_label;
        // `[WXG-T-1190]` 主菜单「每日」纸钮（展厅正上方，Q2=A）。
        case 'open-daily':
            return COPY_TOKENS.btn_daily_label;
        // `[WXG-T-1265]` 主菜单「公告」纸钮（看演示正上方，与每日左右镜像）。
        case 'open-announcements':
            return COPY_TOKENS.btn_announcements_label;
        case 'open-signin':
            return COPY_TOKENS.btn_signin_label;
        case 'open-settings':
            return COPY_TOKENS.btn_settings_label;
        case 'open-levels':
            // §6 标**退役**（主菜单钮已删 = Q5①「入口隐藏」），但 `levels` overlay 代码保留 ⇒ 仍读表。
            return COPY_TOKENS.btn_levels_label;
        case 'studio-import':
            return '导入';
        case 'claim':
            return data.canClaim ? '领取' : '已领取';
        case 'back':
            return '返回';
        // `[WXG-T-601]` 关卡详情「开始」CTA（文案与主菜单 `btn_start_label` 同令牌族；「关卡详情」弹窗
        // 语义 = 确认进入该关 ⇒ 复用同一文案真源，⛔ 不新造「进入本关」第二套）。
        // `[WXG-T-1343]` 演示选关态 ⇒ 复用 `btn_bot_demo_label`（「看演示」），不新造令牌。
        case 'start-detail':
            return data.detailDemo === true ? COPY_TOKENS.btn_bot_demo_label : COPY_TOKENS.btn_start_label;
        // UI-30：设置内容块（文案 / 绘制）由 `view/settings-content.ts` 单源；
        // 暂停面板 `view-model::panelLabel` 读同一函数 ⇒ 两入口档位名永不漂移。
        case 'toggle-bgm':
        case 'toggle-sfx':
        case 'toggle-reduce-motion':
        case 'toggle-large-text':
        case 'toggle-vibrate':
        case 'toggle-debug-info':
        case 'toggle-debug-guides':
        case 'toggle-debug-playtest':
        case 'cycle-bead-style':
        case 'cycle-bead-size':
        case 'cycle-skin':
        // `[WXG-T-1265]` 玩家昵称行（文案单源仍在 `settings-content.ts`）。
        case 'edit-nickname':
        // `[WXG-T-1335 P3-C4]` 咪豆双套切换行（文案单源 = settingsContentLabel）。
        case 'cycle-cat-style':
            return settingsContentLabel(id, data);
        default:
            return '';
    }
}

/** 按下态绘制 y 偏移（算法在 `ui-theme::pressOffset`，本包装只取视图数据字段）。 */
export function pressDy(data: MetaViewData, pressed: boolean): number {
    return pressOffset(pressed, data.reduceMotion);
}

/** 当前按住的是否为该动作（主菜单锚定档每动作唯一一枚钮 ⇒ 按 id 比对即可）。 */
export function isPressed(data: MetaViewData, id: MetaAction): boolean {
    return data.pressed?.id === id;
}

/**
 * L4 资源条 = **钉在展示窗门楣的一条价目牌**（`menu-architecture §5.1b-2` 第十一批语义 /
 * `[WXG-T-280]` 锚定档几何）。牌体 = `geo.barBox`（条窗一体缝 0，坐在橱窗顶缘） ⇒ 只读、**零热区**。
 *
 * - **图标腿**（落地单 §3 B5/B6）：`iconStamina` / `iconCoin` 位图就绪 ⇒
 *   两端各 blit 一枚 `MENU_BAR_ICON_D`，数值文本**去 emoji**；未就绪 ⇒ 旧 `❤`/`🪙` 文本腿；
 * - **数值字号** = `UI_FONT.label` 28 = accessibility **E1 地板**。⚠ 第九批登记的「26 px」低于
 *   地板 ⇒ 作废（同批注）；图标与数值合为一条 text ⇒ 每端 1 命令（共 2 条，非 4 条）；
 * - **墨色全读 palette**：牌面 `plaque_face` / 描边 `plaque_edge` / 亮线与铆钉 `plaque_bevel` /
 *   字 `wood_text`（对牌面 5.3:1 ✓）⇒ 视图内零 hex 字面（control-manifest §3）。
 */
/**
 * 资源条「心」端文案（§3.14 **v1.99**，用户 2026-11-07 裁定）：
 *
 * - **只出 `cur/max`**，⛔ 不再追 ` ▶N` 广告次数（v1.80 的日限可见尾段**已废**，K-053 留档）——
 *   加心入口不再挂在心的数量旁，改由「点开始按钮时」判断体力并给出提示；
 * - `stamina` 可 **> max**（看广告加心可突破上限）⇒ **如实显示**，如 `11/8`（⛔ 不钳成 `8/8`）。
 *
 * 单条 text ⇒ 每端仍是 1 条绘制命令（`menu-architecture §5.1b-2` 第十一批口径不变）。
 */
export function heartBarLabel(stamina: number, max: number): string {
    // §3.14 **v1.99**（用户 2026-11-07 裁定）：广告加心入口**不再挂在心的数量旁**
    // （原 `3/8 ▶2` 的尾段），改由「点开始按钮时」判断体力并弹框提示 ⇒ 本函数只出 `cur/max`。
    // ⚠ `stamina` 可 > `max`（看广告加心允许突破上限）⇒ 如实显示，如 `11/8`。
    return `${stamina}/${max}`;
}

/** 测试专用：复位本模块的一次性告警门。 */
export function resetMetaViewWarnings(): void {
    resetSignageWarnings();
}

/**
 * `[WXG-T-606]` **木托盘凹槽格**（选关页专用；Token Plan 两 seed 定稿）：
 * 木框 → 2px 深槽线 → 内窗 → 顶缘受光；三带分离：编号牌顶 / 图案槽中 / 星带底。
 * `[FIX: BlitLayerUI 压 Graphics]` 三态格底位图腿已删，恒走程序化腿；当前关 = 亮金内窗 + 高亮环。
 * `[WXG-T-611]` 未解锁 = drawBeadFace 灰色珠面、无星；黄铜描边已随「高亮态就是高亮图」令退场。
 */
/** `[WXG-T-610]` 三星位图（32×30 / 净距 9）贴格底；缺图 ⇒ 旧文字档。 */
function drawCellStars(
    builder: RenderModelBuilder,
    cell: LevelSelectCellViewModel,
    palette: BeadsPalette,
): void {
    const { x, w } = cell.box;
    const y = cell.box.y + cell.pressDy;
    const a = LEVEL_SELECT_GEO.cellArt;
    // `[WXG-T-611]` 锁格不再进本函数（图案槽 + 星带隐藏）⇒ 旧锁判退场，n 恒 = stars。
    const n = cell.stars;
    if (menuBitmapReady(LEVEL_SELECT_TEXTURES.starFilled)) {
        const total = 3 * a.starW + 2 * a.starGap;
        const left = x + (w - total) / 2;
        const sy = y + a.starBandY - a.starH / 2;
        for (let i = 0; i < 3; i += 1) {
            const sx = left + i * (a.starW + a.starGap);
            if (i < n) {
                builder.blit(LEVEL_SELECT_TEXTURES.starFilled, sx, sy, a.starW, a.starH);
            } else {
                builder.blit(LEVEL_SELECT_TEXTURES.starFilled, sx, sy, a.starW, a.starH, { fx: STAR_EMPTY_FX });
            }
        }
    } else {
        builder.text(x + w / 2, y + a.starBandY, STAR_LABELS[n] ?? STAR_LABELS[0]!, {
            fill: n > 0 ? palette.plateSubInk : palette.textDim,
            font: UI_FONT.cell, align: 'center', baseline: 'middle',
        });
    }
}

/**
 * `[WXG-T-1030]` 格内**饰层**（编号牌 + 数字 + 星带）：留在 'hud' 段内 ⇒ blit/labels 恒在
 * 图案层（`drawLevelSelectCellArt`，容器 Graphics）之上 —— 用户令「九宫格的关卡图案不要盖住
 * 格子里的星星和标题」：T-1028 段内通道序 = blit→graphics ⇒ 同段珠面 Graphics 盖住星 / 编号牌
 * 位图；拆层后恢复 T-1028 前观感（`[WXG-T-1037]` 新口径：珠面槽收窄，与牌 / 星各留 2px）。
 *
 * `[WXG-T-1037]` Debug 开时末笔画**珠面绘制区域框**（非命中热区）：与
 * {@link drawLevelSelectCellArt} 同组 `cellArt` 常量现算，画在 'hud' 段内 ⇒ 框压在牌 / 星之上，
 * 不被饰层遮住（⛔ 不在容器图案腿内画，否则框在饰层之下看不见）。
 */
/** 顶牌九宫格切图（关名按字数动态加宽时防拉伸，T-915 前原口径）。 */
const LEVEL_BRAND_FX = nineSliceFx(14, 10);
const STAR_EMPTY_FX = grayFx(1);
/** 顶牌关名字号 = `UI_FONT.levelCellBrand`（28px）的宽度换算读数（⛔ 视图裸数字另源）。 */
const LEVEL_CELL_NAME_FONT_SIZE = 28;
/** `[WXG-T-1179]` 角标字号 = `UI_FONT.badge`（14px）的宽度换算读数（⛔ 视图裸数字另源）。 */
const BADGE_FONT_SIZE = 14;

export function drawLevelSelectCell(
    builder: RenderModelBuilder,
    cell: LevelSelectCellViewModel,
    palette: BeadsPalette,
    debugGuides = false,
): void {
    const { x, w, h } = cell.box;
    const y = cell.box.y + cell.pressDy;
    const a = LEVEL_SELECT_GEO.cellArt;

    // 关卡名牌（贴格视觉顶）：文字取小关名，背景宽度按字数动态适配（九宫格防拉伸）。
    const label = cell.level !== undefined ? (cell.level.name || `${cell.level.id}`) : '';
    const textW = label ? Array.from(label).length * LEVEL_CELL_NAME_FONT_SIZE : 0;
    const brandW = label ? Math.max(96, Math.min(w - 8, textW + 32)) : a.brandW;
    const bx = x + (w - brandW) / 2, by = y + h - a.brandH;
    if (menuBitmapReady(LEVEL_SELECT_TEXTURES.brand)) {
        builder.blit(LEVEL_SELECT_TEXTURES.brand, bx, by, brandW, a.brandH, { fx: LEVEL_BRAND_FX });
    } else {
        builder.rect(bx, by, brandW, a.brandH, { fill: palette.woodEdge, radius: 8 });
    }
    if (label) {
        builder.text(x + w / 2, by + a.brandH / 2, label, {
            fill: palette.plateSubInk, font: UI_FONT.levelCellBrand, align: 'center', baseline: 'middle',
        });
    }

    // 星带（仅已解锁关；未解锁保持仅锁图标）。
    if (!cell.locked && cell.levelIdx !== undefined && cell.level !== undefined) {
        drawCellStars(builder, cell, palette);
    }
    // `[WXG-T-1179]` 难/超难角标：图案槽**右上角**内挂（顶缘=槽顶，⛔ 不压编号牌顶带），
    // 锁格 / 简单 / 中等 / 缺投影 ⇒ 零命令（spec §3.1/§6.2）。
    if (!cell.locked && cell.tierBadge) {
        const tb = a.tierBadge;
        const ix = x + a.imageLeft;
        const iy = y + (h - a.imageTopDown - a.imageH);
        const bw = Array.from(cell.tierBadge).length * BADGE_FONT_SIZE + tb.padX * 2;
        const bx = ix + a.imageW - bw;
        const by = iy + a.imageH - tb.h;
        builder.rect(bx, by, bw, tb.h, { fill: palette.text, radius: tb.r });
        builder.text(bx + bw / 2, by + tb.h / 2, cell.tierBadge, {
            fill: palette.woodText, font: UI_FONT.badge, align: 'center', baseline: 'middle',
        });
    }
    if (debugGuides) {
        const a = LEVEL_SELECT_GEO.cellArt;
        drawHitBox(builder, x + a.imageLeft, y + (h - a.imageTopDown - a.imageH), a.imageW, a.imageH);
    }
}

/**
 * `[WXG-T-1030]` 格内**图案层**（珠面缩略 / 锁 / 占位槽 + 按下换面 + 高亮环）：
 * 由 `drawLevelsView` 直发容器通道（⛔ 不进段）—— 容器序 blit < graphics < labels < segments
 * ⇒ 九格背板（容器 blit）之上、饰层段之下；几何 / 分支逐字搬运自原单函数（T-1016 注解随迁）。
 */
export function drawLevelSelectCellArt(
    builder: RenderModelBuilder,
    cell: LevelSelectCellViewModel,
    vm: LevelSelectViewModel,
    palette: BeadsPalette,
): void {
    const { x, w, h } = cell.box;
    const y = cell.box.y + cell.pressDy;

    // `[WXG-T-1016]` 缺图臂同几何程序化底（K-108 不裸格）；T-1028 后容器 Graphics 在 tray 之上。
    if (!menuBitmapReady(LEVEL_SELECT_TEXTURES.cellNormal)) {
        builder.rect(x, y, w, h, { fill: palette.woodSheen, radius: LEVEL_SELECT_GEO.gridStyle.radius });
    }
    // 按下换面（§4-R6 / reduceMotion「只换面」）：同几何整格叠色。
    if (cell.pressed) {
        builder.rect(x, y, w, h, { fill: palette.cardPressed, radius: LEVEL_SELECT_GEO.gridStyle.radius });
    }
    if (cell.current) {
        const r = LEVEL_SELECT_GEO.cellArt.ring;
        const rx = x + r.insetX, ry = y + r.insetY, rw = w - r.insetX * 2, rh = h - r.insetY * 2;
        builder.rect(rx, ry, rw, rh, { stroke: withAlpha(r.glow, r.glowAlpha), lineWidth: r.glowW, radius: r.radius });
        builder.rect(rx, ry, rw, rh, { stroke: r.stroke, lineWidth: r.strokeW, radius: r.radius });
    }

    // `[2026-11-20]` 锁格隐藏三星，整枚锁纹理相对图案槽下移 `lockDrop`；缺图 ⇒ slot 占位降级腿。
    // `[2026-12-11 · 用户令]` 已解锁格恢复图案槽**珠面缩略图**（flat 纯色块腿，T-952 口径），
    // 关名改挂顶部名牌（`drawLevelSelectCell`）。
    const a = LEVEL_SELECT_GEO.cellArt;
    const ix = x + a.imageLeft;
    const iy = y + (h - a.imageTopDown - a.imageH);
    if (cell.locked || cell.levelIdx === undefined) {
        if (menuBitmapReady(LEVEL_SELECT_TEXTURES.lockImage)) {
            const lh = a.imageH;
            const lw = lh * a.lockW / a.lockH;
            builder.blit(LEVEL_SELECT_TEXTURES.lockImage, x + (w - lw) / 2, iy - a.lockDrop, lw, lh);
        } else if (cell.level !== undefined) {
            drawBeadFace(builder, cell.level, ix, iy, a.imageW, a.imageH, palette, beadFadedInksFor(cell.level), vm.beadStyle, vm.beadSize, 'center', true);
        } else {
            builder.rect(ix, iy, a.imageW, a.imageH, { fill: palette.slot, radius: 6 });
        }
        return;
    }
    if (cell.level !== undefined) {
        drawBeadFace(builder, cell.level, ix, iy, a.imageW, a.imageH, palette, undefined, vm.beadStyle, vm.beadSize, 'center', true);
    }
}

/**
 * 通用钮绘制（`signin` / `settings` 弹窗与选关页共用）：主/次档、禁用、按下位移、宽字档。
 * 抽出自 `buildMetaView` 旧循环体（WXG-T-314）；表达式逐字搬运 ⇒ 静息帧零漂移。
 */
export function drawMetaButton(builder: RenderModelBuilder, palette: BeadsPalette, data: MetaViewData, b: MetaButton): void {
    // `[WXG-T-601]` `start-detail`（关卡详情 CTA）与 `claim` 同列主行动档。
    const primary = b.id === 'claim' || b.id === 'start-detail';
    const disabled = b.id === 'claim' && !data.canClaim;
    // EP11-S5 行4：选择器钮带现档名（如「珠子风格  经典四棱」）⇒ 30px 字模宽于 colW 248，
    // 沿用暂停面板同族做法：小字档（不动已冻结的 plate 几何）。
    const wide = b.id === 'cycle-bead-style' || b.id === 'cycle-bead-size';
    const pressed = data.pressed === b && !disabled;
    drawButton(
        builder,
        palette,
        b.box.x,
        b.box.y + pressDy(data, pressed),
        b.box.w,
        b.box.h,
        primary ? 'accent' : 'ghost',
        14,
        label(b.id, data),
        wide ? UI_FONT.cell : UI_FONT.button,
        pressed,
        disabled,
    );
}


/**
 * `[WXG-T-612]` 选关 / 详情 / 设置三弹框**背景框共用绘制**（用户令「背景框绘制…需要共用逻辑」）：
 * 木牌位图 blit（`LEVEL_DETAIL_TEXTURES.plaque`，缺图 ⇒ 纸面板同几何回退）。
 * 两页层序与浓度单源 ⇒ 改一处两页生效；`plate` 传宿主位移后的实际框（两页容器同件 581×1044）。
 * `[WXG-T-1029]` 蒙版已上楼到 `buildMetaModal` 的 `{overlay}:scrim` 独立容器（T-1028 层序翻转
 * 后，本函数若自发蒙版会罩住背板位图）；`scrimAlpha` 参数随之退役。
 */
export function drawModalPlate(
    builder: RenderModelBuilder,
    palette: BeadsPalette,
    plate: Box,
    // `[WXG-T-1026/1027 → T-1046]` 容器位图键参数化：详情/设置页走默认木牌（`plaque`）；
    // 选关页显式传 `dialogBg`（同一件 `ui_dialog_bg_tall`）。`plaque` 已移出 below 白名单 ⇒
    // 两键同走容器 `BlitLayerUI`，真机不再被底页不透明 `backdropFull` 盖住。几何/版式零改动。
    textureId: string = LEVEL_DETAIL_TEXTURES.plaque,
): void {
    if (menuBitmapReady(textureId)) {
        builder.blit(textureId, plate.x, plate.y, plate.w, plate.h);
    } else {
        builder.rect(plate.x, plate.y, plate.w, plate.h, { fill: palette.panel, radius: UI_CONTAINER.radiusPanel });
    }
}

/**
 * `[WXG-T-604 / T-605]` 木牌右上角**深实底凹槽 ✕**（关卡详情与选关页共用同一件）。
 * 层序 = 深实底 → 3px 框槽线 → 下内壁 1px 受光 → ✕（深色垫底 5px + 米白 3px）。
 * ⛔ 不做上内壁阴影（用户令「去掉框内阴影」）；光向只留底缘受光，读作浅凹槽。
 */
export function drawCloseInset(
    builder: RenderModelBuilder,
    palette: BeadsPalette,
    cx: number,
    cy: number,
    w: number,
    h: number,
    arm: number,
    pressed: boolean,
): void {
    const x = cx - w / 2;
    const y = cy - h / 2;
    const radius = 10;
    // 1) 深实底（按下再压深）
    builder.rect(x, y, w, h, { fill: pressed ? palette.shadowInk : palette.woodEdge, radius });
    // 2) 框槽线：3px 切进木面的凹缝
    builder.rect(x, y, w, h, { stroke: palette.shadowInk, lineWidth: 3, radius });
    // 3) 只留下内壁 1px 受光
    builder.line(x + 4, y + 2, x + w - 4, y + 2, withAlpha(palette.woodSheen, 0.7), 1);
    // 4) ✕ 嵌线：深色 5px 垫底（下移 1px）+ 米白 3px 面线 ⇒ 嵌进深底
    builder.line(cx - arm, cy - arm - 1, cx + arm, cy + arm - 1, palette.shadowInk, 5);
    builder.line(cx - arm, cy + arm - 1, cx + arm, cy - arm - 1, palette.shadowInk, 5);
    builder.line(cx - arm, cy - arm, cx + arm, cy + arm, palette.woodText, 3);
    builder.line(cx - arm, cy + arm, cx + arm, cy - arm, palette.woodText, 3);
}
