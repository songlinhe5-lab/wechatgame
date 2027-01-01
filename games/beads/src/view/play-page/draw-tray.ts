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
import { TRAY_SHIFT_HOP_ARC_PX, TRAY_SHIFT_MAX_SLOTS } from '../../config/tuning/motion-flight.js';
import { TRAY_DOT_ALPHA_MAX, TRAY_DOT_ALPHA_STATIC, TRAY_DOT_RADIUS_PX, TRAY_FULL_PULSE_MS } from '../../config/tuning/motion-hint.js';
import { GROUP_LAND_DROP_PX } from '../../config/tuning/motion-solver.js';
import { BEAD_DRAW_INSET, BEAD_DRAW_INSET_SMALL } from '../../config/tuning/visual.js';

import type { BeadsSnapshot } from '../../game/state.js';
import { DIALOG_CONTENT_TEXTURES } from '../../config/tuning/dialog.js';
import { PLAY_PLAN_D_TOKENS, WOOD_CONTROL_INK } from '../../config/wood-palette.js';
import { DEFAULT_SKIN_ID, skinById } from '../../config/skins/registry.js';
import { DEFAULT_VFX_THEME, type VfxTheme } from '../../config/vfx-themes.js';
import { SELECTED_SHADOW_ALPHA, drawEmptySocket, drawFilledBead, drawSocketTintBase, drawStateRing, fillPopEnvelope, socketTintArmActive, type EmptySocketTintOptions, type FilledBeadOptions } from '../bead-render.js';
import { menuBitmapReady } from '../meta-widgets.js';
import { BEAD_HIGHLIGHT_HEX, BEAD_SHADOW_HEX, EXPAND_BTN_TEXT, TRAY_DOT_INK, withAlpha, type BeadInks, type BeadsPalette } from '../palette.js';
import { groupLandDropDy, groupLandOffsetMs, groupLandPerBeadMs, liftEase } from '../scene-vfx.js';
import { UI_FONT } from '../ui-theme.js';
import { uiTintFxForSkin } from '../ui-tint-fx.js';
import { drawButton, drawDashedRect } from '../ui-widgets.js';
import { estimateLabelWidth } from '../wood-controls.js';
import { breathe, drawIdleHintRing, drawLiftShadowOn, drawWoodFrame9s, flightIndexForTray, flightPopScratch, hintAlpha, PLAN_D_BRASS_RIVET, waitingTrayTakeoffFlight } from './shared.js';

function idleRingForTray(snap: BeadsSnapshot, slot: number): boolean {
    for (let i = 0; i < snap.idleHintCount; i++) {
        if (snap.idleHintSlots[i] === slot) return true;
    }
    return false;
}

/** 盘→托飞行中（`flightProgress < 1`）或旧错峰未轮到的槽：数据已入槽但珠尚未落地显示，槽底须保持满槽尺寸避免提前缩小。 */
function isTraySlotIncomingHidden(snap: BeadsSnapshot, idx: number): boolean {
    const flightIdx = flightIndexForTray(snap, idx);
    if (flightIdx >= 0) return snap.flightProgress[flightIdx]! < 1 && !snap.reduceMotion;
    if (snap.trayLandCount > 0) {
        for (let k = 0; k < snap.trayLandCount; k++) {
            if (snap.trayLandSlots[k] === idx) {
                const tlStep = snap.trayLandSteps[k]!;
                const tlMax = snap.trayLandSteps[snap.trayLandCount - 1]!;
                return tlStep > 0 && snap.trayLandElapsedMs - groupLandOffsetMs(tlStep, tlMax) <= 0;
            }
        }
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
const shiftedSlotsScratch: number[] = new Array<number>(TRAY_SHIFT_MAX_SLOTS).fill(-1);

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

    // 托盘面板维持中性收纳区，回落 `back` 通道（盘面防溢出由相机平移边界承担）。
    // 方案 D：底槽外框 9s（实底暖木）+ 内框 9s（深胡桃凹槽）；[WXG-T-1472] 染色统一归口台面垫 `uiTint`。
    const uiFx = uiTintFxForSkin(snap.skinId);
    const isWarmDefault = snap.skinId === undefined || (skinById(snap.skinId)?.id ?? DEFAULT_SKIN_ID) === DEFAULT_SKIN_ID;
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
    } else if (isWarmDefault) {
        drawWoodFrame9s(
            builder, lay.panelX, panelBottom, lay.panelW, panelH,
            UI_CONTAINER.radiusPanel, 3, 12, 10, 0.35,
        );
    } else {
        builder.rect(lay.panelX, panelBottom, lay.panelW, panelH, {
            fill: uiFx.tokens.woodFrameTint,
            stroke: uiFx.tokens.woodWellTint,
            lineWidth: 2.5,
            radius: UI_CONTAINER.radiusPanel,
        });
    }
    const innerPadX = 10;
    const innerPadTop = 10;
    const innerPadBot = 10;
    const innerH = Math.max(40, panelH - innerPadTop - innerPadBot);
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
            fill: isWarmDefault ? PLAN_D_TRAY_INNER_BG : uiFx.tokens.woodWellTint,
            stroke: isWarmDefault ? WOOD_CONTROL_INK.confirmShadow : uiFx.tokens.woodFrameTint,
            lineWidth: 2,
            radius: 14,
        });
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
                const baseSize = waitingTrayTakeoffFlight(snap, idx) >= 0 ? socketFace : TRAY_SLOT;
                drawSocketTintBase(builder, lay.slotCenterX(col), lay.slotCenterY(row), baseSize, palette.traySlot);
            } else {
                const sf = snap.trayShiftActive && !snap.reduceMotion ? (snap.trayShiftFrom[idx] ?? -1) : -1;
                const shiftPending = sf >= 0 && sf !== idx && sf < snap.traySlots.length;
                const baseSize = isTraySlotIncomingHidden(snap, idx) || (shiftPending && waitingTrayTakeoffFlight(snap, idx) < 0) ? TRAY_SLOT : socketFace;
                drawSocketTintBase(builder, lay.slotCenterX(col), lay.slotCenterY(row), baseSize, palette.traySlot);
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
    let shiftedCount = 0;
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
                const takeoffIdx = waitingTrayTakeoffFlight(snap, idx);
                if (takeoffIdx >= 0) {
                    // `[WXG-T-1489]` 扫豆刷错峰等待起飞期间，原槽继续渲染静止珠体，直到刷子扫过才离槽。
                    const takeoffColor = snap.flightColors[takeoffIdx]!;
                    drawEmptySocket(
                        builder, cx, cy, palette, TRAY_SLOT, undefined, inks, false, trayInset,
                        trayFilledSocketOpts,
                    );
                    const tb = trayBeadDraft;
                    tb.size = TRAY_SLOT;
                    tb.targetColorIdx = takeoffColor;
                    tb.drawInset = trayInset;
                    tb.hideHole = isHolelessBeadStyle(snap.beadStyle);
                    tb.maskGauge = beadStyleHoleGauge(snap.beadStyle);
                    tb.lift = 0;
                    tb.liftX = 0;
                    tb.scale = 1;
                    tb.scaleX = 1;
                    tb.scaleY = 1;
                    tb.inks = inks;
                    tb.styleId = snap.beadStyle;
                    tb.shadowAlpha = undefined;
                    tb.contactAlpha = tb.contactWidth = tb.shadowDy = undefined;
                    tb.lodLayers = tb.dimMix = tb.forceVector = tb.flight = tb.melt = undefined;
                    drawFilledBead(builder, cx, cy, takeoffColor, tb);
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
        // [WXG-T-240/T-244] 所有有珠槽在珠之前补画坑底（格底回中性 palette.slot，孔区真透）。
        const incomingHidden = flightHidden || (!flightOwnsTarget && snap.trayLandCount > 0 && isTraySlotIncomingHidden(snap, idx));
        const shiftFrom = !incomingHidden && snap.trayShiftActive && !snap.reduceMotion ? (snap.trayShiftFrom[idx] ?? -1) : -1;
        const isShifting = shiftFrom >= 0 && shiftFrom !== idx && shiftFrom < snap.traySlots.length;
        const shiftTakeoffIdx = isShifting ? waitingTrayTakeoffFlight(snap, idx) : -1;
        if (isShifting) shiftedSlotsScratch[shiftedCount++] = idx;
        drawEmptySocket(
            builder, cx, cy, palette, TRAY_SLOT, undefined, inks, false, trayInset,
            (incomingHidden || (isShifting && shiftTakeoffIdx < 0)) ? trayEmptySocketOpts : trayFilledSocketOpts,
        );
        if (shiftTakeoffIdx >= 0) {
            // 留槽余豆延迟补位期间，原被扫珠仍在等待起飞 ⇒ 继续渲染原槽待起飞珠体直至刷子扫过离槽。
            const takeoffColor = snap.flightColors[shiftTakeoffIdx]!;
            const tb = trayBeadDraft;
            tb.size = TRAY_SLOT; tb.targetColorIdx = takeoffColor; tb.drawInset = trayInset;
            tb.hideHole = isHolelessBeadStyle(snap.beadStyle); tb.maskGauge = beadStyleHoleGauge(snap.beadStyle);
            tb.lift = tb.liftX = 0; tb.scale = tb.scaleX = tb.scaleY = 1; tb.inks = inks; tb.styleId = snap.beadStyle;
            tb.shadowAlpha = tb.contactAlpha = tb.contactWidth = tb.shadowDy = tb.lodLayers = tb.dimMix = tb.forceVector = tb.flight = tb.melt = undefined;
            drawFilledBead(builder, cx, cy, takeoffColor, tb);
        }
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
        if (!flightHidden && !isShifting) drawLiftShadowOn(builder, cx, cy, slot.colorIdx, inks, TRAY_SLOT, trayInset, lift);
        if (!tlHidden && !flightHidden && !isShifting) {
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
        // 深胡桃内槽底不再绘浅灰外圈白边；选中态以抬起 + 分离影 + 孔底透出表达。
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
    if (shiftedCount > 0) {
        const tb = trayBeadDraft;
        tb.size = TRAY_SLOT; tb.drawInset = trayInset; tb.hideHole = isHolelessBeadStyle(snap.beadStyle);
        tb.maskGauge = beadStyleHoleGauge(snap.beadStyle); tb.scale = tb.scaleX = tb.scaleY = 1;
        tb.inks = inks; tb.styleId = snap.beadStyle;
        tb.contactAlpha = tb.contactWidth = tb.shadowDy = tb.lodLayers = tb.dimMix = tb.forceVector = tb.flight = tb.melt = undefined;
        for (let k = 0; k < shiftedCount; k++) {
            const idx = shiftedSlotsScratch[k]!;
            const slot = snap.traySlots[idx]!;
            const from = snap.trayShiftFrom[idx]!;
            const t = Math.max(0, Math.min(1, snap.trayShiftProgress[idx] ?? 1));
            const inv = 1 - t;
            const e = 1 - inv * inv * inv;
            const fromRow = Math.floor(from / TRAY_COLS), fromCol = from % TRAY_COLS;
            const toRow = Math.floor(idx / TRAY_COLS), toCol = idx % TRAY_COLS;
            const fx0 = lay.slotCenterX(fromCol), fy0 = lay.slotCenterY(fromRow);
            const tx = lay.slotCenterX(toCol), ty = lay.slotCenterY(toRow);
            const dx = fx0 + (tx - fx0) * e;
            const hop = fromRow !== toRow ? Math.sin(Math.PI * e) * TRAY_SHIFT_HOP_ARC_PX : 0;
            const dy = fy0 + (ty - fy0) * e + hop;
            const sel = slot.state === 'selected';
            const lift = sel ? SELECT_LIFT_PX * liftEase(snap.liftProgress) : 0;
            const liftX = sel ? -lift * Math.tan((SELECT_LIFT_ANGLE * Math.PI) / 180) : 0;
            drawLiftShadowOn(builder, dx, dy, slot.colorIdx, inks, TRAY_SLOT, trayInset, lift);
            tb.targetColorIdx = slot.colorIdx; tb.lift = lift; tb.liftX = liftX;
            tb.shadowAlpha = sel ? SELECTED_SHADOW_ALPHA : undefined;
            drawFilledBead(builder, dx, dy, slot.colorIdx, tb);
        }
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
