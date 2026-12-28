/**
 * 对局页托盘与展开钮绘制域（[WXG-T-1388 · Wave C1-R2] spec §3.2）：自 `view/play-page.ts` **逐字搬出**。
 *
 * 依赖红线（R-1-child-to-host）：⛔ 严禁 `import '../play-page.js'`；跨域共享纯工具一律走 `./shared.js`。
 * 保留 `drawTray` → `drawExpandButton` 源码函数声明锚点（ux03 守卫）；热路径零分配、零裸 hex。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { BEAD_SIZE_SMALL, beadStyleHoleGauge, isHolelessBeadStyle } from '../../config/tuning/bead-style.js';
import { BEAD_CELL } from '../../config/tuning/board-grid.js';
import { EXPAND_BTN_DECK_CY_OFFSET, EXPAND_BTN_GLYPH_EDGE, EXPAND_BTN_LABEL, EXPAND_BTN_RADIUS, EXPAND_BTN_TEXT_INK_DY, EXPAND_FREE_BTN_LABEL, expandButtonLayout, TRAY_COLS, TRAY_GAP, TRAY_SLOT, trayLayout, trayPreviewFits } from '../../config/tuning/board-tray.js';
import { UI_CONTAINER } from '../../config/tuning/menu-shop-cat.js';
import { MENU_TEXTURES } from '../../config/tuning/menu-textures.js';
import { SELECT_LIFT_ANGLE, SELECT_LIFT_PX } from '../../config/tuning/motion-feedback.js';
import { TRAY_DOT_ALPHA_MAX, TRAY_DOT_ALPHA_STATIC, TRAY_DOT_RADIUS_PX, TRAY_FULL_PULSE_MS } from '../../config/tuning/motion-hint.js';
import { GROUP_LAND_DROP_PX } from '../../config/tuning/motion-solver.js';
import { BEAD_DRAW_INSET, BEAD_DRAW_INSET_SMALL } from '../../config/tuning/visual.js';

import type { BeadsSnapshot } from '../../game/state.js';
import { DIALOG_CONTENT_TEXTURES } from '../../config/tuning/dialog.js';
import { PLAY_PLAN_D_TOKENS, WOOD_CONTROL_INK } from '../../config/wood-palette.js';
import { DEFAULT_VFX_THEME, type VfxTheme } from '../../config/vfx-themes.js';
import { SELECTED_SHADOW_ALPHA, drawEmptySocket, drawFilledBead, drawSocketTintBase, drawStateRing, fillPopEnvelope, socketTintArmActive, type EmptySocketTintOptions, type FilledBeadOptions } from '../bead-render.js';
import { menuBitmapReady } from '../meta-widgets.js';
import { BEAD_HIGHLIGHT_HEX, BEAD_SHADOW_HEX, EXPAND_BTN_TEXT, TRAY_DOT_INK, withAlpha, type BeadInks, type BeadsPalette } from '../palette.js';
import { groupLandDropDy, groupLandOffsetMs, groupLandPerBeadMs, liftEase } from '../scene-vfx.js';
import { UI_FONT } from '../ui-theme.js';
import { uiTintFxForSkin } from '../ui-tint-fx.js';
import { drawButton, drawDashedRect } from '../ui-widgets.js';
import { estimateLabelWidth } from '../wood-controls.js';
import { breathe, drawIdleHintRing, drawLiftShadowOn, drawWoodFrame9s, flightIndexForTray, flightPopScratch, hintAlpha, PLAN_D_BRASS_RIVET } from './shared.js';

function idleRingForTray(snap: BeadsSnapshot, slot: number): boolean {
    for (let i = 0; i < snap.idleHintCount; i++) {
        if (snap.idleHintSlots[i] === slot) return true;
    }
    return false;
}
// [WXG-T-1206] 旧 `trayDotAlpha`（0.55↔0.95 @1200ms 呼吸）已删：托盘微光点反转回**常态静态**
// （`TRAY_DOT_ALPHA_STATIC` 固定档，零闪烁；告警期强化另走 `trayFullAlertProgress` 包络）。

/**
 * BD-10 满槽告警描边 α 呼吸：0.6↔1.0 @`TRAY_FULL_PULSE_MS`（幅度沿用告急同族，
 * 不新造第三档）；D1 减弱动效 → 退为**静态描边**（α=1，描边本身保留）。
 */
function trayFullAlpha(clock: number, reduce: boolean): number {
    return reduce ? 1 : breathe(clock, TRAY_FULL_PULSE_MS, 0.6, 1);
}
const PLAN_D_TRAY_INNER_BG = PLAY_PLAN_D_TOKENS.trayInnerBg;
/** 未解锁预览行渐变蒙版基色（深胡桃，与 `PLAN_D_TRAY_INNER_BG` 同族更深一档）。 */
const PLAN_D_PREVIEW_MASK = PLAY_PLAN_D_TOKENS.previewMask;

// 方案 D 9-slice 端帽由 `uiTintFxForSkin` 预建。
// 未解锁预览行自上而下的渐变蒙版（4 段横带）。模块级派生一次 ⇒ 零每帧分配；
// 色值走 `withAlpha`（本仓唯一 rgba 出口），⛔ 手拼 rgba 串。
const PREVIEW_GRADIENT_ALPHAS = [0.22, 0.36, 0.5, 0.64] as const;
const PREVIEW_GRADIENT_BANDS = PREVIEW_GRADIENT_ALPHAS.map((a) => withAlpha(PLAN_D_PREVIEW_MASK, a));

/** 复用槽：每次全字段覆写（K-258）。 */
type MutableSocketOpts = { -readonly [K in keyof EmptySocketTintOptions]: EmptySocketTintOptions[K] };
const trayEmptySocketOpts: MutableSocketOpts = { maskGauge: 'holed', styleId: '', trayZone: true, tintBasePainted: false };
const trayFilledSocketOpts: MutableSocketOpts = { maskGauge: 'holed', styleId: '', trayZone: true, tintBasePainted: false, tintSocketSize: 0 };
const trayBeadDraft: { -readonly [K in keyof FilledBeadOptions]: FilledBeadOptions[K] } = {
    size: TRAY_SLOT, targetColorIdx: 0, drawInset: 0, hideHole: false, maskGauge: 'holed',
    lift: 0, liftX: 0, scale: 1, scaleX: 1, scaleY: 1, inks: undefined, styleId: '',
    shadowAlpha: undefined, contactAlpha: undefined, contactWidth: undefined,
    shadowDy: undefined, lodLayers: undefined, dimMix: undefined, forceVector: undefined,
    flight: undefined, melt: undefined,
};

// #region tray 托盘与展开钮
// ──────────────────────────────────────────────────────────────────── tray

/** `[WXG-T-1096]` 托盘空槽容器 id（同 `BUY_SCOPE_ID`/'rank' 先例：序按出现序，id 仅供调试读）。 */
const TRAY_SCOPE_ID = 'tray';

export function drawTray(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    palette: BeadsPalette,
    inks: BeadInks,
    theme: VfxTheme = DEFAULT_VFX_THEME,
): void {
    // 已解锁行数 = 当前容量 / 12（三档 12/24/48 ⇒ 1/2/4 行，§3.4 v1.83）。
    const unlockedRows = Math.ceil(snap.traySlots.length / TRAY_COLS);
    // 还能再升一档 ⇒ 多留**一行虚线预览**（沿用「未解锁 = 虚线空槽」既有语言），
    // 但只在**不压 `btn_expand`** 的那一档留（`trayPreviewFits`，24 槽档会压 14dp）。
    // ⚠ `rows` 是**绘制**行数，命中仍按 capacity 派生 ⇒ 预览行无语义、不可点。
    const rows = unlockedRows + (snap.trayCanExpand && trayPreviewFits(unlockedRows) ? 1 : 0);
    // 几何单一真源（§3.4 v1.20）：与 S2 命中测试共用 `trayLayout()`。
    const lay = trayLayout(rows);
    // `[WXG-T-1446]` 外框始终保持最终高度（24 槽满尺寸不缩放不跳动），点击限免后仅让
    // 未解锁行的渐变暗罩平滑淡出（1 - trayExpandProgress → 0），「限免」钮随即消失。
    const expandOn =
        snap.trayExpandProgress > 0 &&
        snap.trayExpandFromRows > 0 &&
        snap.trayExpandFromRows < unlockedRows &&
        !snap.reduceMotion;
    const panelH = lay.panelH;
    const panelBottom = lay.panelBottom;
    // `[2026-11-17 用户报「豆子尺寸小巧时，托盘珠还是中空的」]` 托盘珠**随豆径档**（推翻旧 S5
    // 「恒满幅、恒有孔」口径）：内缩 / 无孔 / mask 档三参直接复用网格珠同一把尺
    // （`BEAD_DRAW_INSET_SMALL` + `hideHole` + `holeless`）⇒ 小豆档托盘珠同步缩小且不画孔。
    const sizeSmall = snap.beadSize === BEAD_SIZE_SMALL;
    const trayInset = sizeSmall ? BEAD_DRAW_INSET_SMALL : BEAD_DRAW_INSET;

    // White rounded panel behind the slots（面板**贴上沿** ⇒ 带下沿让给 `btn_expand`）。
    // [WXG-T-237 v6.0 · 用户 2026-10-04 裁定「托盘还是还原之前颜色」] 面板**回中性** `palette.panel`。
    // 沿革留档：v5.0 曾改「面板底 = 格底（关卡主色 `edge`）」⇒ 托盘与盘面同色同档（实测 #964763 ≡ 格底 97.5），
    //   但用户看图后裁「还原」⇒ **托盘保持中性收纳区的读感**，与盘面的彩色目标底**刻意区分**。
    //   ⛔ 该裁定同时撤掉 `mainColorIdx`（关卡主色）字段：随 v5.0 回滚而无人消费 ⇒ 一并删除（不留死代码）。
    // [EP12-S2/S3 · 2026-10-07 用户裁 P-3=24] 外壳改走 T1 通用绘制面：投影（+3px，shadowInk α0.10）
    //   + 面 + 1px panelBorder 描边 + **圆角 18→24**（assets-spec §1.3 口径收敛，漂移正式消除）；
    //   仍打 `back`（桌面通道，blit 之下，S5′-4 判例不动）；内部三段微拱内阴影随后叠上（ink 暖化）。
    // `[WXG-T-1074]` 托盘面板**不再沉底**（用户 2026-11-25 选 B：盘面豆子溢出到托盘区时须被面板遮住）。
    // 旧口径 `back: true` 会把面板与内阴影送到宿主 `backGraphics`（节点树最底层、blit 载体之下）
    // ⇒ 盘面豆子恒压在托盘之上。play 帧全是矢量图元（同层按绘制序），改为普通 Graphics 后
    // `drawGrid → drawTray(面板→内阴影→槽→珠)` 的顺序即层序，托盘恒在盘面之前绘制的珠面之上。
    // `[WXG-T-1081]` 面板**回到 `back`**（撤销 T-1074 的层序改动）：真机 tint 臂下托盘槽底与珠子是
    // **blit**，而 `graphics` 恒在 `blit` 之上 ⇒ 面板一旦提到普通 Graphics 就会盖住槽底（用户报
    // 「底槽里的珠子底色被背景板覆盖」，珠孔透出的正是被盖住的槽底）。「盘面豆子溢出托盘区要被遮」
    // 改由**相机平移边界**承担（盘面底缘不得下探到托盘带；零图元，见 `drawPlayPage` 那段注）。
    // 方案 D：底槽外框 9s（实底暖木）+ 底槽内框 9s（纯色深胡桃凹槽 #5E3619），
    // 优先走 9-slice 位图 blit，缺图腿保留程序化矢量回退。
    const uiFx = uiTintFxForSkin(snap.skinId);
    if (theme.isClassic) {
        // L2 灰阶底纹 + 运行时乘法 Tint；四角黄铜铆钉走 L1 固定色程序化叠层避免被主题染灰。
        if (menuBitmapReady(MENU_TEXTURES.trayOuter9s)) {
            builder.blit(MENU_TEXTURES.trayOuter9s, lay.panelX, panelBottom, lay.panelW, panelH, { fx: uiFx.trayOuter });
            const rvInset = 11;
            const rvStroke = WOOD_CONTROL_INK.confirmStroke;
            const rvHi = withAlpha(BEAD_HIGHLIGHT_HEX, 0.65);
            const xL = lay.panelX + rvInset;
            const xR = lay.panelX + lay.panelW - rvInset;
            const yB = panelBottom + rvInset;
            const yT = panelBottom + panelH - rvInset;
            builder.circle(xL, yT, 3.5, { fill: PLAN_D_BRASS_RIVET, stroke: rvStroke, lineWidth: 1 });
            builder.circle(xL - 1, yT + 1, 1.1, { fill: rvHi });
            builder.circle(xR, yT, 3.5, { fill: PLAN_D_BRASS_RIVET, stroke: rvStroke, lineWidth: 1 });
            builder.circle(xR - 1, yT + 1, 1.1, { fill: rvHi });
            builder.circle(xL, yB, 3.5, { fill: PLAN_D_BRASS_RIVET, stroke: rvStroke, lineWidth: 1 });
            builder.circle(xL - 1, yB + 1, 1.1, { fill: rvHi });
            builder.circle(xR, yB, 3.5, { fill: PLAN_D_BRASS_RIVET, stroke: rvStroke, lineWidth: 1 });
            builder.circle(xR - 1, yB + 1, 1.1, { fill: rvHi });
        } else {
            drawWoodFrame9s(
                builder,
                lay.panelX,
                panelBottom,
                lay.panelW,
                panelH,
                UI_CONTAINER.radiusPanel,
                3,
                12,
                10,
                0.35,
            );
        }
    } else {
        // 非默认 4 套：程序化外框出彩 + 顶部 3px 细高光条（0 PNG，不遮内容）。
        builder.rect(lay.panelX, panelBottom, lay.panelW, panelH, {
            fill: theme.trayOuterFrame,
            stroke: theme.trayOuterBorder,
            lineWidth: 2.5,
            radius: UI_CONTAINER.radiusPanel,
        });
        builder.rect(lay.panelX + 8, panelBottom + panelH - 3, lay.panelW - 16, 3, {
            fill: withAlpha(theme.trayOuterHighlight, 0.45),
            radius: 1.5,
        });
    }
    const innerPadX = 10;
    const innerPadTop = 10;
    const innerPadBot = 10;
    const innerH = Math.max(40, panelH - innerPadTop - innerPadBot);
    if (theme.isClassic) {
        if (menuBitmapReady(MENU_TEXTURES.trayInner9s)) {
            builder.blit(
                MENU_TEXTURES.trayInner9s,
                lay.panelX + innerPadX,
                panelBottom + innerPadBot,
                lay.panelW - innerPadX * 2,
                innerH,
                { fx: uiFx.trayInner },
            );
        } else {
            builder.rect(lay.panelX + innerPadX, panelBottom + innerPadBot, lay.panelW - innerPadX * 2, innerH, {
                fill: PLAN_D_TRAY_INNER_BG,
                stroke: WOOD_CONTROL_INK.confirmShadow,
                lineWidth: 2,
                radius: 14,
            });
        }
    } else {
        // 非默认 4 套：哑光内槽 + 顶暗凹边 + 底柔反光条。
        const ix = lay.panelX + innerPadX, iy = panelBottom + innerPadBot, iw = lay.panelW - innerPadX * 2;
        builder.rect(ix, iy, iw, innerH, { fill: theme.trayInnerWell, stroke: theme.trayOuterBorder, lineWidth: 2, radius: 14 });
        builder.rect(ix + 8, iy + innerH - 7, iw - 16, 5, { fill: withAlpha(theme.trayOuterBorder, 0.14), radius: 2.5 });
        builder.rect(ix + 12, iy + 3, iw - 24, 3, { fill: withAlpha(theme.trayOuterHighlight, 0.22), radius: 1.5 });
    }

    // `[WXG-T-1096 · 用户 2026-11-26 裁「槽底走 tint，面板保持压盘面珠」破层序互斥]`
    // **空槽 tint blit 容器化**：同容器内通道序 blit < graphics ⇒ 面板（Graphics）恒盖
    // tint blit（T-1093 遗留互斥）。容器子树整棵排在默认五通道**之后**（ADR-0033 DEC-3）
    // ⇒ 容器 BlitLayerUI 的 mask blit 压过面板、又压不住容器 Graphics 通道里的矢量
    // （有珠槽 / 珠 / 槽沿）。宿主 carrier 配套改判：**容器内 tint blit → 容器 BlitLayerUI**
    //（未容器化 tint 恒留全局 BlitLayer，DEC-7 不变）。
    // 槽底 base rect（tint mask 槽底全透明，必须有垫底）上提到**容器外**的默认 Graphics
    //（面板之后、容器之前）——容器内画矢量 rect 会落 Graphics 通道盖住自己的 mask。
    // 空槽垫底 = 满槽尺寸；有珠槽垫底 = 珠面尺寸（豆底 ≤ 珠轮廓，见下）。
    // ⛔ 虚线预览行无槽底。
    const tintArm = socketTintArmActive();
    // 珠面（= 坑图案上限）尺寸：与 `drawFilledBead` 的 `drawInset` 同一恒等式，
    // 亦 = 槽沿 rim 的既有算式（rim ≡ 珠轮廓，T-1092 口径）。
    const socketFace = TRAY_SLOT - (trayInset * TRAY_SLOT) / BEAD_CELL * 2;
    if (tintArm) {
        for (let idx = 0; idx < snap.traySlots.length; idx++) {
            const slot = snap.traySlots[idx]!;
            const row = Math.floor(idx / TRAY_COLS);
            const col = idx % TRAY_COLS;
            if (slot.state === 'free') {
                if (row >= unlockedRows) continue;
                drawSocketTintBase(builder, lay.slotCenterX(col), lay.slotCenterY(row), TRAY_SLOT, palette.traySlot);
            } else {
                drawSocketTintBase(builder, lay.slotCenterX(col), lay.slotCenterY(row), socketFace, palette.traySlot);
            }
        }
        if (rows > unlockedRows) {
            const previewCy = lay.slotCenterY(unlockedRows);
            for (let col = 0; col < TRAY_COLS; col++) {
                drawSocketTintBase(builder, lay.slotCenterX(col), previewCy, TRAY_SLOT, palette.traySlot);
            }
        }
    }
    // [WXG-T-1146 TODO-FLOW-01 · §3.3] 可直清徽标：每色**组首槽**位跟踪（整型位轮询，零分配）；
    // [WXG-T-1173 · spec §3.5] ~~改写：只在**满槽告警进度 > 0** 时画~~ ——
    // [WXG-T-1206 · spec §3.4-2] **反转回常态静态常显**（K-053 划线留档）：可直清色组首槽
    // **恒**画暖白点（`alert === 0` ⇒ 固定 `TRAY_DOT_ALPHA_STATIC` / `TRAY_DOT_RADIUS_PX`，
    // 不调 `breathe`、零闪烁）；满槽告警期（`alert > 0`）保留放大 + 外环强化（T-Fix-02 口径不变）。
    let traySeenMask = 0;
    const dotOn = snap.trayActionableMask !== 0;
    // [WXG-T-1151 · T-Fix-02] 告警进度上提：微光点强化与面板描边共用同一包络量。
    const alert = snap.trayFullAlertProgress;
    trayEmptySocketOpts.maskGauge = trayFilledSocketOpts.maskGauge = beadStyleHoleGauge(snap.beadStyle);
    trayEmptySocketOpts.styleId = trayFilledSocketOpts.styleId = snap.beadStyle;
    trayEmptySocketOpts.tintBasePainted = trayFilledSocketOpts.tintBasePainted = tintArm;
    trayFilledSocketOpts.tintSocketSize = socketFace;
    builder.beginContainer(TRAY_SCOPE_ID);
    for (let idx = 0; idx < snap.traySlots.length; idx++) {
        const slot = snap.traySlots[idx]!;
        const row = Math.floor(idx / TRAY_COLS);
        const col = idx % TRAY_COLS;
        const rowAlpha = 1;
        if (rowAlpha < 0.02) continue;
        const rowFaded = rowAlpha < 1;
        if (rowFaded) builder.setAlpha(rowAlpha);
        const cx = lay.slotCenterX(col);
        const cy = lay.slotCenterY(row);
        const slotBottom = cy - TRAY_SLOT / 2;
        const flightIdx = flightIndexForTray(snap, idx);
        const flightOwnsTarget = flightIdx >= 0;
        const flightHidden = flightOwnsTarget && snap.flightProgress[flightIdx]! < 1 && !snap.reduceMotion;
        // [WXG-T-1173 · spec §3.5] 本槽已有闲置蓝环 ⇒ 组首微光点让位（同槽不叠两种蓝）。
        const idleTray = snap.idleHintCount > 0 && idleRingForTray(snap, idx);
        // WXG-T-168：旧式 `row > 0` 把**已开放的第 2 行**也画成虚线 ⇒ 玩家把已开放
        // 的行误读成「未解锁/虚位」。判据 = 是否超出**已解锁行数**（三档制同源）。
        const dashed = row >= unlockedRows;

        if (slot.state === 'free') {
            if (dashed) {
                // RenderModel has no dash stroke — synthesize 6/4 segments (arch §4).
                drawDashedRect(builder, cx - TRAY_SLOT / 2, slotBottom, TRAY_SLOT, TRAY_SLOT, palette.slotBorder);
            } else {
                // [WXG-T-237 v4.0 · 1:1 格面] 托盘槽**与盘面格同图元同色档**：走 `cell` mask，
                // `beadInset` 与盘面同（`BEAD_DRAW_INSET`）⇒ 坑外沿 ≡ 珠面轮廓（与盘面同一恒等式）；
                // `trayZone: true` 放宽 tint 门的 `colorIdx` 条件（空槽无目标色 ⇒ `base = palette.slot` 中性）。
                // ⛔ 不传 `tilePainted`：托盘没有 B0 底图 rect，槽需自带亮底（与盘面相反）。
                // `[WXG-T-1083]` 空槽与「有珠槽」同尺寸（坑 = 格位 `TRAY_SLOT`，不按珠体内缩）：
                // 否则珠落进/取出时坑会一大一小跳变，且空槽明显比有珠槽小一圈（实帧可见）。
                // `[WXG-T-1096 · 用户 2026-11-26 令「不用豆面置灰，直接展示豆底图案」]`
                // mask 回 `cell`（格底图案，弃 T-1093 的珠面刻面置灰）。
                drawEmptySocket(
                    builder, cx, cy, palette, TRAY_SLOT, undefined, inks, false, trayInset,
                    // `tintBasePainted`：槽底已由上方（容器外）预铺 ⇒ tint 臂跳过自带的 back 底 rect
                    //（容器内矢量 rect 会落 Graphics 通道盖住自己的 mask，见容器开 lazy 处注）。
                    trayEmptySocketOpts,
                );
            }
            // `[WXG-T-1357 · spec §2.6]` 非默认主题解锁行槽位深墨细环（随 rowAlpha 渐显）。
            if (!theme.isClassic && !dashed) {
                builder.circle(cx, cy, TRAY_SLOT * 0.46, {
                    stroke: withAlpha(theme.traySlotRing, 0.28),
                    lineWidth: 1.5,
                });
            }
            // [WXG-T-1153 · TODO-FLOW-06] Step 1 取回落点 = 最前**空槽**：呼吸蓝环
            //（[WXG-T-1173 划线] 外扩脉冲示意环已删）。
            // ⛔ 虚线预览行（未解锁几何）不画；`snap.onboarding` 关 ⇒ 非引导帧零新增图元。
            if (!dashed && snap.onboarding && idx === snap.guideSlot) {
                drawStateRing(builder, cx, cy, TRAY_SLOT, palette.hintBlue, hintAlpha(snap.pulseClock, snap.reduceMotion));
            }
            if (rowFaded) builder.resetAlpha();
            continue;
        }

        const selected = slot.state === 'selected';
        // [WXG-T-1146] 本色首次出现的有珠槽 = 组首槽（同色连续成块，首见即首槽）。
        // `[WXG-T-1154 · P1-1]` 32-bit 位掩码防御边界：仅 `1..30` 色参与（越界色号 `1 << n`
        // 会回绕/变负 ⇒ 误判组首与误亮徽标；投影侧 `trayColorMask` 同域守卫）。
        const colorBit = slot.colorIdx > 0 && slot.colorIdx <= 30 ? 1 << slot.colorIdx : 0;
        const isGroupHead = colorBit !== 0 && (traySeenMask & colorBit) === 0;
        if (colorBit !== 0) traySeenMask |= colorBit;
        // Selected: lift + darker L0 shadow + indicator dot (§1.2 selected row).
        // §5 v1.5-r10：与板锚组共用 `liftProgress` ⇒ 不会出现“板上的珠在抬、托盘的珠瞬跳”。
        // [T-244 十三批 ③④ · 用户裁「抬起量并轨 + 乘 `liftScale`」] 曾与盘面**逐字一条式**：
        //   `SELECT_LIFT_PX × selectLiftScale(snap) × liftEase(liftProgress)`。旧常量
        //   `TRAY_SELECTED_LIFT_PX`（裁定链 4→9→14→9）已删，沿革见 `memory/2026-10-04.md`；
        //   ⚠ **本因子已于 2026-10-06 按用户裁定收回**（「盘面放大缩小，不能影响托盘的珠子的 zoom」）：
        //   托盘槽不随棋盘变尺（`TRAY_SLOT` 恒 30）⇒ 乘 `camZoom` 只会让珠抬离**自己的槽**
        //   （放大档 12dp、fit 档抬得更少）⇒ 抬起量与盘面**同值不同尺**（同 `SELECT_LIFT_PX`），
        //   依旧同源的部分不变：缓动 / 时钟 / 影函数 / 影墨 / 斜上角。理据见 `selectLiftScale` 注。
        // 曲线与板上同源（ease-in-out + 回弹）；托盘无组 ⇒ 不参错峰。
        // `[WXG-T-1294 · spec §3.4]` 取消选中 110ms 缓落（非当前选中槽，单槽匹配）：衰减抬起量同走
        // `SELECT_LIFT_PX` / 斜上 15° / 分离影通道（`lift` 已由 `FeedbackFx` 按 `(1-p)^2` 衰减）。
        const deselectTray =
            !selected &&
            snap.deselectDropKind === 2 &&
            snap.deselectDropSlot === idx &&
            snap.deselectDropLift > 0 &&
            !snap.reduceMotion;
        const dropLift = deselectTray ? SELECT_LIFT_PX * snap.deselectDropLift : 0;
        const lift = selected
            ? SELECT_LIFT_PX *
            (snap.reduceMotion ? 1 : liftEase(snap.liftProgress))
            : dropLift;
        // `[WXG-T-1350 · E6]` 满槽告警期可直清色组整块微抬 2px 轻呼吸（D1 静态 2px；alert=0 零增量）。
        const alertLift = alert > 0 && colorBit !== 0 && (snap.trayActionableMask & colorBit) !== 0
            ? 2 * (snap.reduceMotion ? 1 : Math.sin(alert * Math.PI))
            : 0;
        // §5 斜上 15°（2026-09-27 用户拍板）：托盘珠同步斜上，与板上同口径。
        const liftX = (selected || deselectTray) ? -lift * Math.tan((SELECT_LIFT_ANGLE * Math.PI) / 180) : 0;
        // [WXG-T-240 · 2026-10-04 用户报「点击珠子选择时候，下面的槽没有显示」]
        //
        // 病因：上方 `if (slot.state === 'free')` 才画槽 ⇒ **有珠的槽从不画坑**。静息时珠正好盖住坑，
        // 看不出来；但**选中时珠抬起 `TRAY_SELECTED_LIFT_PX`** ⇒ 坑底位置暴露成一片空白 ⇒ 读作「悬空」。
        //
        // 修法：**选中态在珠之前补画槽**。口径与空槽路径**逐字同源**（同 `TRAY_SLOT` / 同
        // `BEAD_DRAW_INSET` / 同 `maskGauge` / 同 `styleId` / 同 `trayZone`）⇒ 不引入第二套坑绘制。
        // ⛔ **必须画在 `drawFilledBead` 之前**：画在之后会被珠面完全盖住 = 等于没画
        //   （同 WXG-T-236 盘面「抬起格也画坑底」的层序结论）。
        // [WXG-T-240 第二轮 · 2026-10-04 用户续报「托盘上珠子**非抬起状态**，没有槽绘制」]
        // ⇒ 范围由「仅选中态」扩到「**所有有珠的槽**」：静息时珠面 26 / 格面 30 本该露出 **4dp 坑沿**，
        //   此前不画槽 ⇒ 珠四周什么都没有（读作浮在面板上）；现在静息也见坑沿（珠「坐进」坑里），
        //   抬起时珠从坑里升起 ⇒ 两种状态语言一致。
        // [T-244 十四批 · 用户报「托盘珠发白」· 实测孔心 托盘 (172,172,175) vs 盘面 (142,37,34)]
        // **[已推翻 → 2026-10-05 新裁定，见本块下方]** 【以下三条为当时理据，原文照录】
        // **有珠的槽必须带色**。tint 臂的珠孔是**真透**（mask ⌀12 alpha ⇒ 透出下层格面 blit，
        // 实测孔心 = 下层基色 × 0.70）⇒ 这里 `colorIdx` 传 `undefined` 时 socket 落 `palette.slot`
        // （#F7F6FB 近白）⇒ 托盘珠的孔读作「贴在珠面上的浅灰贴纸」，而盘面珠透的是**目标色**格底（深）
        // ⇒ 同一颗珠、同一条绘制序，两个域两种话。矢量臂无此病灶（`facet-4` 自画实色孔底
        // `pit(targetColorIdx ?? colorIdx)`）⇒ **本缺陷只存在于 tint 臂 = 生产臂**。
        // ⇒ 口径 = 矢量臂契约的同一回落：**托盘没有目标色 ⇒ 用珠自己的颜色**。
        // ⚠ **空槽不受本批影响**（上方 `state === 'free'` 分支恒 `undefined` = 中性）⇒ v6.0
        //   「托盘保持中性收纳区读感」的裁定不动，本批改的只是**有珠处透出什么色**。
        // [T-244 十四批 · 2026-10-04] 曾把 `slot.colorIdx` 传下来 ⇒ 格底 = 珠色，修的是「托盘珠孔发白」。
        // [用户 2026-10-05 裁定「格子底色和托盘底色一样，取托盘颜色」]**格底回中性** `palette.slot`
        // ⇒ 有珠槽与 22 个空槽**同一张图**（珠四周不再是一块珠色方片）。
        // ⚠ 十四批的病灶并未被撤销：tint 臂的珠孔**真透**（孔色 = 下层基色 × 0.70），格底回中性
        //   就会透出近白 ⇒ 2026-10-05 曾由**珠自己补 live 孔**承担（`liveHole`，尺与墨 = 烘焙臂同一条
        //   `drawLiveHole`）。[WXG-T-261 二批 · 用户 2026-10-06 裁「孔需要透明透底」] 槽底已加深为
        //   `traySlot` 深灰 ⇒ 病灶前提（透出近白）消失 ⇒ **补孔撤除**，真透直接透出槽底本身。
        //   矢量臂本就不补（风格层集自画实色孔底）⇒ 本二批只动 tint 臂调用参，矢量字节锁零扰动。
        // ⛔ 一张格面 tile 只有**一个**基色 ⇒ 环与孔共用；要两者异色得扩 mask 合成（已登记，未开批）。
        // `[WXG-T-1083 · 用户 2026-11-25 令]`「珠面图层应该在底槽下面」⇒ 有珠的槽**不再按珠体尺寸
        // 内缩坑底**（`beadInset` 传 0 = 坑外廓回到格位 `TRAY_SLOT`）：坑恒比珠大一圈 ⇒ 珠落槽后四周
        // 露出坑沿，读作「珠子嵌在底槽里」。此前传 `trayInset` ⇒ 坑与珠同尺寸 ⇒ 珠把坑整块盖住
        // （实帧确认：托盘里前三颗珠只剩珠面，槽沿完全消失）。⚠ 空槽支不受影响（仍按 `trayInset`）。
        drawEmptySocket(
            builder, cx, cy, palette, TRAY_SLOT, undefined, inks, false, trayInset,
            // `[WXG-T-1096 · 用户 2026-11-26 令「有豆子时候，豆底图案不要超过豆子的轮廓」]`
            // 有珠槽回 tint 臂（撤 T-1088 的 `forceVector`——它本就未被本函数消费，槽意外
            // 走 tint 落全局 blit 被面板盖住），mask blit 用 `tintSocketSize` 缩到**珠面尺寸**
            // ⇒ 坑图案全藏珠下（真透露底）、四周不越珠轮廓；垫底 base rect 同尺寸（容器外预铺）。
            // 珠（矢量）与槽沿（rim ≡ 珠轮廓）在容器 Graphics 通道压其上，绘制序不变。
            trayFilledSocketOpts,
        );
        // `[WXG-T-1357 · spec §2.6]` 非默认主题解锁行槽位深墨细环（随 rowAlpha 渐显）。
        // `[T-Fix-01]` 层序：内槽之后、珠体与分离影之前（避免槽环压画在珠面上）。
        if (!theme.isClassic && !dashed) {
            builder.circle(cx, cy, TRAY_SLOT * 0.46, {
                stroke: withAlpha(theme.traySlotRing, 0.28),
                lineWidth: 1.5,
            });
        }
        // [WXG-T-242 · 2026-10-04 用户裁「阴影要加深、凸显被选中的效果」] 托盘**补分离影**。
        //
        // ⚠ 病灶：托盘抬起**原本没有任何分离影**（全仓仅盘面一处 `drawLiftBeadShadow` 调用）
        //   ⇒ 托盘选中只有「珠抬起 + L0 接触影」，**没有「珠投在槽里」那条影**
        //   ⇒ 用户「阴影加深」的诉求在托盘侧**无处落地**。
        // ⇒ 口径与盘面**同源**（同函数、同 `TRAY_SLOT`、同 `BEAD_DRAW_INSET`、同 `liftX` 通道）。
        // ⛔ 层序：**槽之后、珠之前**（同 WXG-T-240 ② 与盘面）—— 画在珠后会被完全盖住 = 白画。
        // ⚠ 槽在托盘里是 `tilePainted = false`（无 B0 底图）⇒ 影落在**面板**上（盘面落在坑底上），
        //   这是同一函数在两种底色上的表现，不是两套口径。
        // [T-244 八批 · 用户裁「原地出现动画」] 托盘进珠：复用 groupLand 下落包络 +
        // `fillPopEnvelope` 压下（零新缓动、零新常量，总窗 = GROUP_LAND_TOTAL_MS 200ms）。
        // [T-244 九批] 多槽队列 + 按落珠序错峰（与盘面 groupLand 同构，复用甲案预算函数）：
        // 未轮到的珠（t≤0）drop=DROP ⟹ 悬在槽上方 22px，随序依次落下。
        //   ⚠ 本句已被**十三批**的 `tlHidden` 推翻（未轮到 ⇒ 不画，与盘面同话）；留下只因为
        //   `tlDrop` 本身仍从 DROP 起算（**轮到**的那颗确实是从 22dp 落下来的）。
        let tlDrop = 0;
        let tlScale = 1;
        // [T-244 十三批 · 用户裁「托盘动画与盘面不一致」] 「出现」语义与盘面**同一句**：
        // `step > 0 && t <= 0` ⇒ 相位未到 ⇒ **不画珠**（槽底照常画）。此前九批的队列只补了
        // 错峰、没补这条 ⇒ 未轮到的珠**冻在槽上方 `GROUP_LAND_DROP_PX`(22dp)** 再落下（22 > 半槽 15
        // ⇒ 珠整个悬在槽外沿之上）⇒ 多颗进珠读作「一串珠子浮在托盘上」，与盘面「逐颗浮现」不同话。
        let tlHidden = false;
        if (!flightOwnsTarget && snap.trayLandCount > 0) {
            let tlStep = -1;
            for (let k = 0; k < snap.trayLandCount; k++) {
                if (snap.trayLandSlots[k] === idx) {
                    tlStep = snap.trayLandSteps[k]!;
                    break;
                }
            }
            if (tlStep >= 0) {
                const tlMax = snap.trayLandSteps[snap.trayLandCount - 1]!;
                const tlT = snap.trayLandElapsedMs - groupLandOffsetMs(tlStep, tlMax);
                const tlP = tlT > 0 ? Math.min(1, tlT / groupLandPerBeadMs(tlMax)) : 0;
                tlHidden = tlStep > 0 && tlT <= 0;
                tlDrop = groupLandDropDy(tlP, GROUP_LAND_DROP_PX);
                if (tlP > 0) {
                    // `[WXG-T-1162 · TODO-UX-03 H3]` 复用模块级 `flightPopScratch`（旧写法每槽新建
                    // `FillPopEnvelope`）。本块受 `!flightOwnsTarget` 门，与下方 `flightPopP` 块
                    // （`flightOwnsTarget`）严格互斥 ⇒ 同一 scratch 不冲突；`fillPopEnvelope` 全字段覆写。
                    fillPopEnvelope(tlP, snap.reduceMotion, flightPopScratch);
                    tlScale = flightPopScratch.scale;
                }
            }
        }
        const flightPopP = flightOwnsTarget ? snap.flightPopProgress[flightIdx]! : 0;
        if (flightPopP > 0) {
            fillPopEnvelope(flightPopP, snap.reduceMotion, flightPopScratch);
            tlScale = flightPopScratch.scale;
        }
        // [T-244 十二批] 口径入 `drawLiftShadowOn`（与盘面共用一处，参该函数注：托盘曾把
        // `TRAY_SLOT` 填进 `colorIdx` 槽位 ⇒ 影墨落进 `FALLBACK_ENDPOINTS` 炭黑）。
        // ⚠ 只吃 `lift`（选中抬起），**不吃 `tlDrop`**（进珠下落）—— 与盘面 `glPopP` 同款口径：
        //   下落包络的影仍属未闭项（影顶会跟不上快速下落的珠底）。
        // `[WXG-T-1350 · E6]` 满槽微抬 `alertLift` 只进珠体 `tb.lift`，不新增分离影 ⇒ 告警腿增量
        // 仍恰两枚（外环 + 面板告警描边，守 [WXG-T-1151 · T-Fix-02] 既有断言）。
        if (!flightHidden) drawLiftShadowOn(builder, cx, cy, slot.colorIdx, inks, TRAY_SLOT, trayInset, lift);
        // [T-244 十三批] 相位未到 ⇒ 整颗珠不画（同盘面 `glHidden`）；槽底已在上方画过 ⇒ 读作「坑先亮、珠后现」。
        // `[WXG-T-1162 · TODO-UX-03 H3]` 复用循环外 `trayBeadDraft`（旧写法每槽新建字面量）。逐槽
        // 无条件覆写全部常驻字段 + `shadowAlpha`（未选中复位 `undefined` = 旧 `...(selected?...)` 省略键）。
        if (!tlHidden && !flightHidden) {
            const tb = trayBeadDraft;
            // [WXG-T-261 · 2026-10-06 用户裁「托盘整体放大」] `outer` = `TRAY_SLOT`（**48**，v4.0 的 1:1 已推翻），
            // 内缩按 `outer / BEAD_CELL` 等比 ⇒ 珠面 ≈ **41.6**（盘面珠面 26 的 1.6×）。mask 仍用**盘面那一张**
            // （⛔ 无托盘专属 mask），变的只是 blit 边长。⚠ `TRAY_BEAD_SIZE 44` 不参与绘制（只当命中框基准）。
            // ⚠ `targetColorIdx` 必须与盘面同传：`drawFilledBead` 的 `inset` 只在它存在时才生效
            // ⇒ 不传则矢量臂按满幅画、tint 臂按内缩画 ⇒ **两臂不同形**（同八轮修过的那类错配）。
            tb.size = TRAY_SLOT;
            tb.targetColorIdx = slot.colorIdx;
            tb.drawInset = trayInset;
            // EP11-S5 作用域（2026-11-17 扩到托盘）：托盘珠**随风格 + 随豆径档**；
            // 小豆档 = 缩小 + 无孔，两参恒同步（同网格珠，⛔ 不得只传其一）。
            tb.hideHole = isHolelessBeadStyle(snap.beadStyle);
            tb.maskGauge = beadStyleHoleGauge(snap.beadStyle);
            // `[WXG-T-1122]` 撤 `forceVector`：托盘珠与空槽同走 tint blit（T-1096 容器
            // BlitLayerUI 排在默认通道之后 ⇒ 压过 graphics 面板）。代价：tint 臂只吃
            // `outer`，`liftScaleGain` / `tlScale` 放大消失；夹具未注入 tint runtime，流不变。
            // [用户 2026-10-06 二批裁「托盘珠子孔不透明，看不到下面的槽颜色 ⇒ 孔要透明透底」]
            // **撤 `liveHole` 补孔**（2026-10-05 一版药方）：当时病灶 = 格底近白、真透透出近白；
            // 现槽底已加深 `traySlot` 深灰 ⇒ 真透**正该透出槽底** ⇒ 补孔反而盖底。撤后与盘面珠同构
            // （DEC-2 孔区真透 · mask B 通道自带），⛔ 盘面珠 / 矢量臂 / 烘焙臂零改动。
            tb.lift = lift + alertLift + tlDrop;
            tb.liftX = liftX;
            tb.scale = tlScale;
            tb.scaleX = tlScale;
            tb.scaleY = tlScale;
            tb.inks = inks;
            tb.styleId = snap.beadStyle;
            tb.shadowAlpha = selected || deselectTray ? SELECTED_SHADOW_ALPHA : undefined;
            tb.contactAlpha = tb.contactWidth = tb.shadowDy = undefined;
            tb.lodLayers = tb.dimMix = tb.forceVector = tb.flight = tb.melt = undefined;
            drawFilledBead(builder, cx, cy, slot.colorIdx, tb);
        }
        // 方案 D：深胡桃内槽底上不再绘制浅灰 slotBorder 外圈白边，保留珠子自然嵌入式观感。
        // [T-244 十五批 · 用户裁「框与珠子轮廓对不上 ⇒ 删除」] 原「选中态状态环」（`df18e04` 为
        // 「抬起 14dp 仍看不清」加的保底）已删：环钉在**槽径 30** 而珠面 26 ⇒ 一圈永远浮在珠外沿
        // 之外；且盘面早在 WXG-T-165 就裁撤了「错位珠恒亮白环」⇒ 留着 = 托盘独占一种盘面不说的语言。
        // ⇒ 选中信号回到与盘面**同一套**：抬起 + 分离影 + 孔底透出。
        // [WXG-T-240 · 2026-10-04 用户裁「蓝点 去掉」] ⛔ **原 F6 选中点已删除**：
        //   原实现 = `builder.circle(cx, slotBottom - 8, 4, { fill: palette.hintBlue })`
        //   （F6「选中点 → accent_blue，§3.5 环状提示 ≤8px 圆点」）。
        //   裁撤理由：**该点正好落在同批补画的坑底上**（WXG-T-240 ①）⇒ 读作「坑底里有个蓝点」，
        //   与坑的明暗语言混在一起；且抬起动画已足够表达选中。
        //   ⇒ 选中态的信号改为**纯几何语言**：珠抬起 + 坑可见（见上方 `if (selected) drawEmptySocket`）。
        //   ⛔ 规格侧同步留档：`ux-spec §3.5` F6 行标「已被用户裁撤（WXG-T-240）」。
        // GAP-03 引导：首珠所在槽外描边脉冲呼吸（与目标格 `hint` 同周期、同色）。
        if (snap.onboarding && idx === snap.guideSlot) {
            drawStateRing(builder, cx, cy, TRAY_SLOT, palette.hintBlue, hintAlpha(snap.pulseClock, snap.reduceMotion));
        }
        // [WXG-T-1173 · spec §3.5] 档① 代表 = 该色**组首槽**（有珠槽）⇒ [2026-12-20] 双档 A/B 闲置提示环，
        // 层序与引导环同位（珠与坑沿之上）。空槽分支不画：pick 只会指向持有珠的槽。
        if (idleTray) {
            drawIdleHintRing(builder, cx, cy, TRAY_SLOT, palette, snap.pulseClock, snap.reduceMotion, snap.hintStyleTier, TRAY_SLOT + TRAY_GAP);
        }
        // [WXG-T-1146 §3.3] 可直清色的组首槽右上角暖白微光点（此刻点击即可落位清槽）；
        // 画在 rim / 珠之上（容器 Graphics 通道），相位未到（`tlHidden`）的珠不提前亮徽标。
        // [WXG-T-1206 · spec §3.4-2] 常态静态微标：`alert === 0` ⇒ 固定半径/静态 α（零呼吸）；
        // `alert > 0` ⇒ 0→1→0 包络放大半径 / 拉满 α / 叠绘同源 `TRAY_DOT_INK` 细外环
        //（⛔ 不新增裸 hex）。本槽已有闲置蓝环时不画（同槽不叠两种蓝，WXG-T-1173 口径）。
        // `[2026-12-26]` 用户裁定移除右上角白点（语义不够明确且立刻可操作提示过强，避免抢思考节奏）。
        if (false && dotOn && !idleTray && isGroupHead && !tlHidden && !flightHidden && (snap.trayActionableMask & colorBit) !== 0) {
            const dotX = cx + TRAY_SLOT / 2 - TRAY_DOT_RADIUS_PX - 2;
            // `[WXG-T-1154 · P1-2]` 设计坐标系 **Y 轴向上** ⇒ 右上角 = `cy + 半槽 − 半径 − 2`
            //（旧式 `cy − 半槽 + …` 落在右下角，与计划 §3.3-2「右上角」相反）。
            const dotY = cy + TRAY_SLOT / 2 - TRAY_DOT_RADIUS_PX - 2;
            // [WXG-T-1151 · T-Fix-02] 满槽告警强化包络（`alert === 0` ⇒ `boost = 0` 静态档）。
            const boost = alert > 0 ? (snap.reduceMotion ? 1 : Math.sin(alert * Math.PI)) : 0;
            builder.circle(
                dotX,
                dotY,
                TRAY_DOT_RADIUS_PX + 2 * boost,
                {
                    fill: withAlpha(
                        TRAY_DOT_INK,
                        boost > 0 ? TRAY_DOT_ALPHA_MAX : TRAY_DOT_ALPHA_STATIC, // [WXG-T-1206] 常态静态档，⛔ 不调 breathe
                    ),
                }, // [WXG-T-1146] 固定暖白，⛔ 不读随肤 token
            );
            // `[WXG-T-1350 · E6]` 组首微光点补 1.2px shadowInk 描边（calm/alert 恒画 ⇒ 告警计数差不变）。
            builder.circle(dotX, dotY, TRAY_DOT_RADIUS_PX + 2 * boost, {
                stroke: withAlpha(BEAD_SHADOW_HEX, 0.85),
                lineWidth: 1.2,
            });
            if (boost > 0) {
                builder.circle(dotX, dotY, TRAY_DOT_RADIUS_PX + 4 + 2 * boost, {
                    stroke: withAlpha(TRAY_DOT_INK, boost),
                    lineWidth: 1,
                });
            }
        }
        if (rowFaded) builder.resetAlpha();
    }
    if (rows > unlockedRows) {
        const previewCy = lay.slotCenterY(unlockedRows);
        for (let col = 0; col < TRAY_COLS; col++) {
            drawEmptySocket(
                builder,
                lay.slotCenterX(col),
                previewCy,
                palette,
                TRAY_SLOT,
                undefined,
                inks,
                false,
                trayInset,
                trayEmptySocketOpts,
            );
        }
        // 未解锁预览行：在正常底槽之上叠加自上而下的透明度渐变蒙版，示意未解锁。
        const maskX = lay.panelX + innerPadX + 2;
        const maskW = lay.panelW - innerPadX * 2 - 4;
        const maskH = TRAY_SLOT + 4;
        const maskTop = previewCy + TRAY_SLOT / 2 + 2;
        const bandH = maskH / PREVIEW_GRADIENT_BANDS.length;
        for (let i = 0; i < PREVIEW_GRADIENT_BANDS.length; i++) {
            builder.rect(maskX, maskTop - (i + 1) * bandH, maskW, bandH, {
                fill: PREVIEW_GRADIENT_BANDS[i]!,
            });
        }
    } else if (expandOn) {
        // `[WXG-T-1446]` 点击限免刚解锁那几帧：木框保持 24 槽满尺寸，仅让原 12 格渐变阴影平滑淡出。
        const veilA = Math.max(0, Math.min(1, 1 - snap.trayExpandProgress));
        if (veilA > 0.02) {
            const unlockedCy = lay.slotCenterY(snap.trayExpandFromRows);
            const maskX = lay.panelX + innerPadX + 2;
            const maskW = lay.panelW - innerPadX * 2 - 4;
            const maskH = TRAY_SLOT + 4;
            const maskTop = unlockedCy + TRAY_SLOT / 2 + 2;
            const bandH = maskH / PREVIEW_GRADIENT_BANDS.length;
            builder.setAlpha(veilA);
            for (let i = 0; i < PREVIEW_GRADIENT_BANDS.length; i++) {
                builder.rect(maskX, maskTop - (i + 1) * bandH, maskW, bandH, {
                    fill: PREVIEW_GRADIENT_BANDS[i]!,
                });
            }
            builder.resetAlpha();
        }
    }
    builder.endContainer(); // `[WXG-T-1096]` 与上方 beginContainer(TRAY_SCOPE_ID) 成对

    // BD-10（WXG-T-097）满槽告警：沿面板边缘 2px `danger` 描边 + 500ms α 呼吸
    // （`ux-spec §5`「满槽告警」行 / `assets-spec §1.5 tray_panel_danger`）。
    // 不持状态（L5）：「满」由 `traySlots` 派生；本通道也让 `timer-gameover §8-10`
    // 的「同屏叠加无 >3Hz」半条有了第二主体可测。
    let freeSlots = 0;
    for (let idx = 0; idx < snap.traySlots.length; idx++) {
        if (snap.traySlots[idx]!.state === 'free') freeSlots++;
    }
    // [WXG-T-1151 · TODO-FLOW-05 DEC-1 2C/2A] 点击触发的呼吸告警叠加：`trayFullAlertProgress > 0`
    // 期在 BD-10 常态满槽呼吸上取 **0→1→0 单次包络**（`TRAY_FULL_ALERT_MS` 窗；reduceMotion ⇒ 恒 1，
    // 同 BD-10 减弱档判例）。`progress === 0` ⇒ 本块逐字回到旧描边（零新增图元 ⇒ 金样默认帧零漂移）。
    if (snap.traySlots.length > 0 && (freeSlots === 0 || alert > 0)) {
        const base = freeSlots === 0 ? trayFullAlpha(snap.pulseClock, snap.reduceMotion) : 0;
        const pulse = alert > 0 ? (snap.reduceMotion ? 1 : Math.sin(alert * Math.PI)) : 0;
        builder.rect(lay.panelX, panelBottom, lay.panelW, panelH, {
            stroke: palette.danger,
            lineWidth: 2,
            radius: UI_CONTAINER.radiusPanel,
            alpha: Math.max(base, pulse),
        });
    }
}

/**
 * `btn_expand`（§1.3 / §3.4 v1.20）：带下沿居底的 132×48 木钮（[EP12] T4）+ 32px 广告图标 +
 * 「扩展」28px 暖白字（wood_text），右上角常驻 `ad_badge`（`AD_PLACEMENTS` 四位之一）。
 *
 * [2026-12-24 用户反馈 #3/#11/#12] 文字/图标对木钮**台面中心**（`EXPAND_BTN_DECK_CY_OFFSET`），
 * 图标 24→32，字宽估出（⛔ 硬编），整组居中。
 * 命中框 = 132×**88**（`accessibility C1`「视觉不变、热区扩大」），与渲染同源
 * `expandButtonLayout()` ⇒ 不存在「画出的框 ≠ 点击落点」漂移（WXG-T-062 判例）。
 * 零 wx API、零解锁行为（`powerups §2.6` 布局 A）。
 */
export function drawExpandButton(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    palette: BeadsPalette,
): void {
    // v1.83：**顶档（48 槽）才隐藏** —— 4 行面板（y∈[216,450]）会完整覆盖其热区；
    // 1/2 行态（12/24 槽）按钮仍在带下沿净空里，必须继续画（三档制的第二次扩容入口）。
    if (!snap.trayCanExpand) return;
    const btn = expandButtonLayout();
    const btnBottom = btn.bottom;
    const cy = btnBottom + btn.h / 2;
    const deckCy = cy + EXPAND_BTN_DECK_CY_OFFSET;
    const textCy = deckCy - EXPAND_BTN_TEXT_INK_DY;
    const uiFx = uiTintFxForSkin(snap.skinId);
    // 方案 D：压在底槽外框下沿，使用局内专用 L2 灰阶木钮 `playBtn9s` 随皮肤乘法换色（与弹窗 `btnConfirm9s` 隔离）。
    if (menuBitmapReady(MENU_TEXTURES.playBtn9s)) {
        builder.blit(MENU_TEXTURES.playBtn9s, btn.x - 2, btnBottom - 2, btn.w + 4, btn.h + 4, {
            fx: uiFx.playBtn,
        });
    } else {
        drawButton(builder, palette, btn.x, btnBottom, btn.w, btn.h, 'wood', EXPAND_BTN_RADIUS, undefined, undefined, false, false, false);
    }

    const free = snap.trayExpandFree;
    if (free) {
        // 限免直开（无广告位首档 12 → 24）：「限免」两字在木钮台面光学居中，并加深色字影提辨识度。
        builder.text(btn.x + btn.w / 2, textCy, EXPAND_FREE_BTN_LABEL, {
            fill: uiFx.tokens.tintLightText,
            font: UI_FONT.sub,
            align: 'center',
            baseline: 'middle',
            shadow: {
                color: withAlpha(WOOD_CONTROL_INK.confirmTextShadow, 0.95),
                offsetX: 0,
                offsetY: -3,
                blur: 4,
            },
        });
    } else {
        const iconSize = 32;
        const iconGap = 8;
        const labelW = estimateLabelWidth(EXPAND_BTN_LABEL, UI_FONT.sub);
        const groupW = iconSize + iconGap + labelW;
        const startX = btn.x + (btn.w - groupW) / 2;
        if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.adIcon)) {
            builder.blit(DIALOG_CONTENT_TEXTURES.adIcon, startX, deckCy - iconSize / 2, iconSize, iconSize);
        } else {
            const gx = startX + iconSize / 2;
            const edge = EXPAND_BTN_GLYPH_EDGE;
            builder.polygon(
                [gx - edge / 2, deckCy - edge / 2, gx - edge / 2, deckCy + edge / 2, gx + edge / 2, deckCy],
                { fill: EXPAND_BTN_TEXT },
            );
        }
        builder.text(startX + iconSize + iconGap, textCy, EXPAND_BTN_LABEL, {
            fill: uiFx.tokens.tintLightText,
            font: UI_FONT.sub,
            align: 'left',
            baseline: 'middle',
            shadow: {
                color: withAlpha(WOOD_CONTROL_INK.confirmTextShadow, 0.75),
                offsetX: 0,
                offsetY: -2,
                blur: 2,
            },
        });
    }
}
// #endregion
