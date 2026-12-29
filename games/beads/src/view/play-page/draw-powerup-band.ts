/**
 * 对局页道具扫光与道具带绘制域（[WXG-T-1388 · Wave C1-R2] spec §3.2）：自 `view/play-page.ts` **逐字搬出**。
 *
 * 依赖红线（R-1-child-to-host）：⛔ 严禁 `import '../play-page.js'`；跨域共享纯工具一律走 `./shared.js`。
 * 热路径零分配（scratch 全模块级）、零裸 hex；命令流与 Base 逐字节等价。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { ALL_POWERUP_TILE_TEXTURES, ALL_POWERUP_TYPES, CONFETTI_GOLDEN_ANGLE, HOURGLASS_MAX_USES_PER_LEVEL, POWERUP_BADGE_GLYPH_EDGE, POWERUP_BADGE_INSET, POWERUP_BADGE_RADIUS, POWERUP_BADGE_SIZE, POWERUP_BRUSH_MOTE_COUNT, POWERUP_BRUSH_STRANDS, POWERUP_CARD_RADIUS, POWERUP_IRON_STEAM_COUNT, POWERUP_IRON_STEAM_RISE_PX, POWERUP_SIEVE_SPARKLE_COUNT, POWERUP_TYPES, SWEEP_ALPHAS, TRAY_COLS, MENU_TEXTURES, powerupCardRects, powerupLabelY, trayPreviewFits } from '../../config/tuning.js';
import type { BeadsSnapshot } from '../../game/state.js';
import { DIALOG_CONTENT_TEXTURES } from '../../config/tuning/dialog.js';
import { PLAY_PLAN_D_TOKENS, WOOD_CONTROL_INK } from '../../config/wood-palette.js';
import { DEFAULT_VFX_THEME, type VfxTheme } from '../../config/vfx-themes.js';
import { ALL_POWERUP_LABELS } from '../../systems/powerups.js';
import { drawStateRing } from '../bead-render.js';
import { menuBitmapReady } from '../meta-widgets.js';
import { BEAD_HIGHLIGHT_HEX, POWERUP_BADGE_GLYPH, POWERUP_INK_CAP, POWERUP_INK_MAGNET, POWERUP_INK_STAR, POWERUP_INK_STRAW, POWERUP_INK_WAND, withAlpha, type BeadsPalette } from '../palette.js';
import { SWEEP_LAYER_COUNT, brushStreamlinePointInto, ironPowerupEnvelopeInto, sweepCenterX, sweepQuad, type IronPowerupEnvelope } from '../scene-vfx.js';
import { arcPoints, starPoints, starPointsInto } from '../shape-utils.js';
import { UI_FONT, bodyFont } from '../ui-theme.js';
import { uiTintFxForSkin } from '../ui-tint-fx.js';
import { boardCenterX, boardCenterY, clipXmY, drawWoodFrame9s, flightTrayLayoutFor, PLAN_D_BRASS_RIVET, ringFitSize } from './shared.js';
import { drawIronBurstAccent, drawSieveBurstAccent, drawSwapArcs } from './powerup/vfx-burst.js';
import { drawPowerupCardCrisisGlow } from './powerup/aim-overlay.js';
const POWERUP_FX_RING_LINEWIDTH = 3; // [WXG-T-1424 · 裁定 B] 道具演出柔金环线宽（环尺寸经 ringFitSize 钳位）

// #region iron-sweep-scratch 烫熨扫光顶点缓存
// ───────────── 烫熨扫光带 / 星屑顶点 scratch（WXG-T-1164）─────────────────────

// `[WXG-T-1290 · spec §3.4]` 三道具专属演出 scratch（模块级复用，⛔ 不进 drawSweep 每帧新建）。
// 烫熨包络槽 / 扫豆刷采样点 / 压框矩形 / 热波多边形（裁切前 + 裁后） / 星屑顶点。
const ironFxScratch: IronPowerupEnvelope = { pressScale: 1, frameAlpha: 0, fillAlpha: 0, waveProgress: 0, waveAlpha: 0, steamProgress: 0 };
const brushPtScratch: { x: number; y: number } = { x: 0, y: 0 };
const cfxRect: number[] = new Array(8).fill(0);
const cfxWave: number[] = new Array(20).fill(0);
const cfxWaveClip: number[] = new Array(20).fill(0);
const cfxStar: number[] = new Array(16).fill(0);
// G3 白扫复用槽（`polygon()` 建令即拷贝 ⇒ 值语义；每层三层共用同一 8-float 数组逐层覆写）。
const sweepQuadScratch: number[] = new Array(8).fill(0);
const sweepPaint: { fill: string } = { fill: '' };

// #endregion
// 方案 D 9-slice 端帽由 `uiTintFxForSkin` 预建。
const POWERUP_ICON_BLIT_SIZE = 68;
// #region powerup-sweep-band 道具扫光与道具带
// ───────────────────────────── G3 道具生效扫光（assets-spec §1.6.3 · WXG-T-146）

/**
 * G3 `vfx_powerup_sweep`：道具生效斜切光带；`powerupFxKind` 非空时分流三道具专属演出。
 * `gpuPowerupVfxActive === true` 时退让 2D 爆发叠加图元，防与 GPU 导演双轨叠画。
 */
export function drawSweep(builder: RenderModelBuilder, snap: BeadsSnapshot, theme: VfxTheme = DEFAULT_VFX_THEME, gpuPowerupVfxActive = false): void {
    const kind = snap.powerupFxKind;
    if (kind !== '') {
        const p = snap.powerupFxProgress;
        if (p <= 0 || p >= 1) return; // 未起播 / 已到点 ⇒ 零图元
        if (kind === 'windowRestore') drawIronPowerupFx(builder, snap, p, theme, gpuPowerupVfxActive);
        else if (kind === 'randomRestore') drawSievePowerupFx(builder, snap, p, theme, gpuPowerupVfxActive);
        else drawBrushPowerupFx(builder, snap, p, theme, gpuPowerupVfxActive);
        return;
    }
    if (snap.sweepProgress <= 0 || snap.reduceMotion) return;
    const cx = sweepCenterX(snap.sweepProgress);
    const sweepHex = theme.isClassic ? BEAD_HIGHLIGHT_HEX : theme.vfxGlow;
    // 反序绘制：i = 2 广（α0.06）→ 1 中（0.10）→ 0 核心（0.14）⇒ 后画的更亮。
    // 复用模块级 `sweepQuadScratch` / `sweepPaint`（`polygon()` 建令即拷贝顶点 + `_paint` 拷贝字段）。
    for (let i = SWEEP_LAYER_COUNT - 1; i >= 0; i--) {
        sweepQuad(i, cx, sweepQuadScratch, snap.hudDy);
        sweepPaint.fill = withAlpha(sweepHex, SWEEP_ALPHAS[i]!);
        builder.polygon(sweepQuadScratch, sweepPaint, 8);
    }
}

/**
 * `[WXG-T-1290 · spec §3.4]` 烫熨（`windowRestore`）演出：窗口锚 6×6 暖铜圆角压框
 * （`1.08×→1.00×` 贴合 + 暖光底 α ≤ 0.16）+ 框内裁切 45° 暖热波（α ≤ 0.22）+ 5 枚
 * 确定性蒸汽微粒上飘。`reduceMotion` ⇒ 静态 1.00× 暖金柔框（包络内已置 0 热波/蒸汽）。
 * 全复用模块级 scratch（`ironFxScratch` / `cfxRect` / `cfxWave` / `cfxWaveClip`）；零裸 hex（`WOOD_CONTROL_INK`）。
 */
function drawIronPowerupFx(builder: RenderModelBuilder, snap: BeadsSnapshot, p: number, theme: VfxTheme, gpuPowerupVfxActive: boolean): void {
    const rows = snap.powerupIronRows;
    const cols = snap.powerupIronCols;
    if (rows <= 0 || cols <= 0 || snap.powerupIronRow < 0 || snap.powerupIronCol < 0) return;
    ironPowerupEnvelopeInto(p, snap.reduceMotion, ironFxScratch);
    const accentHex = theme.isClassic ? WOOD_CONTROL_INK.goldAccent : theme.vfxAccent;
    const fillHex = theme.isClassic ? WOOD_CONTROL_INK.amberTabTop : theme.vfxGlow;
    const waveHex = theme.isClassic ? WOOD_CONTROL_INK.amberTabBorder : theme.vfxSecondary;
    const cell = snap.gridCell;
    // y-up 窗口矩形（格心 ± 半格；row 小 = 上方 = y 大）。
    const cx0 = boardCenterX(snap, snap.powerupIronCol) - cell / 2;
    const cx1 = boardCenterX(snap, snap.powerupIronCol + cols - 1) + cell / 2;
    const cyTop = boardCenterY(snap, snap.powerupIronRow) + cell / 2;
    const cyBot = boardCenterY(snap, snap.powerupIronRow + rows - 1) - cell / 2;
    const w = cx1 - cx0;
    const h = cyTop - cyBot;
    const mcx = (cx0 + cx1) * 0.5;
    const mcy = (cyBot + cyTop) * 0.5;
    const sw = w * ironFxScratch.pressScale;
    const sh = h * ironFxScratch.pressScale;
    // 压框 + 暖光底（GPU 启用且非 reduceMotion 时退让 2D 内衬/热波/蒸汽，只留极轻校准外框，杜绝双轨重影）。
    const gpuClean = gpuPowerupVfxActive && !snap.reduceMotion;
    builder.rect(mcx - sw / 2, mcy - sh / 2, sw, sh, {
        fill: gpuClean ? undefined : withAlpha(fillHex, ironFxScratch.fillAlpha),
        stroke: withAlpha(accentHex, gpuClean ? ironFxScratch.frameAlpha * 0.55 : ironFxScratch.frameAlpha),
        lineWidth: gpuClean ? 2 : 3,
        radius: Math.round(cell * 0.28),
    });
    drawIronBurstAccent(builder, snap, p, accentHex, theme, gpuPowerupVfxActive);
    if (gpuClean) return;
    // 框内 45° 热波（`u = x − y` 半平面双裁 ∩ 矩形），仅在压合后窗（`waveAlpha > 0`）。
    const wa = ironFxScratch.waveAlpha;
    if (wa > 0.005) {
        const r = cfxRect;
        r[0] = cx0; r[1] = cyBot; r[2] = cx1; r[3] = cyBot; r[4] = cx1; r[5] = cyTop; r[6] = cx0; r[7] = cyTop;
        const bandW = (w > h ? w : h) * 0.5;
        const uMin = cx0 - cyTop;
        const uMax = cx1 - cyBot;
        const uc = uMin - bandW + ironFxScratch.waveProgress * (uMax - uMin + bandW);
        const n1 = clipXmY(r, 4, cfxWave, uc, true);
        const n2 = clipXmY(cfxWave, n1, cfxWaveClip, uc + bandW, false);
        if (n2 > 2) {
            builder.polygon(cfxWaveClip, { fill: withAlpha(waveHex, wa) }, n2 * 2);
        }
    }
    // 蒸汽：`STEAM_COUNT` 枚暖乳微粒自窗心一带等距上飘，α 单峰 `sin(π·sp)` 0 往复。
    const sp = ironFxScratch.steamProgress;
    if (sp > 0 && sp < 1) {
        const steamEnv = Math.sin(Math.PI * sp);
        const count = POWERUP_IRON_STEAM_COUNT;
        for (let i = 0; i < count; i++) {
            const gx = count > 1 ? i / (count - 1) : 0.5;
            const sx = cx0 + w * (0.2 + 0.6 * gx);
            const sy = mcy + sh * 0.1 + sp * POWERUP_IRON_STEAM_RISE_PX;
            builder.circle(sx, sy, cell * 0.09, { fill: withAlpha(WOOD_CONTROL_INK.warmCreamSub, 0.5 * steamEnv) });
        }
    }
}

/**
 * `[WXG-T-1290 · spec §3.4]` 筛豆（`randomRestore`）演出：`solverCell*` 点名格暖竹金柔环
 * + Phase B 落座窗 `SPARKLE_COUNT` 枚黄金角确定性微星屑。`reduceMotion` ⇒ 纯静态柔环（无星屑）。
 * 格内微晃 / 高拱跳落经 `drawGrid` 的 `draft.liftX` / `draft.lift` 通道叠加（见该函数）。
 */
function drawSievePowerupFx(builder: RenderModelBuilder, snap: BeadsSnapshot, p: number, theme: VfxTheme, gpuPowerupVfxActive: boolean): void {
    const rm = snap.reduceMotion;
    const env = rm ? 1 : Math.sin(Math.PI * (p < 0 ? 0 : p > 1 ? 1 : p));
    if (env <= 0.005) return;
    const n = snap.solverCellCount;
    const accentHex = theme.isClassic ? WOOD_CONTROL_INK.goldAccent : theme.vfxAccent;
    drawSieveBurstAccent(builder, snap, p, accentHex, theme, gpuPowerupVfxActive);
    if (n <= 0) return;
    const sparkHex = theme.isClassic ? WOOD_CONTROL_INK.amberTabBorder : theme.vfxGlow;
    for (let k = 0; k < n; k++) {
        drawStateRing(builder, boardCenterX(snap, snap.solverCellCols[k]!), boardCenterY(snap, snap.solverCellRows[k]!),
            ringFitSize(snap.gridCell * 1.06, POWERUP_FX_RING_LINEWIDTH, snap.gridPitch), accentHex, env, POWERUP_FX_RING_LINEWIDTH);
    }
    if (rm) return;
    const sparkle = Math.sin(Math.PI * (p < 0 ? 0 : p > 1 ? 1 : p));
    const rr = snap.gridCell * 0.7;
    for (let i = 0; i < POWERUP_SIEVE_SPARKLE_COUNT; i++) {
        const k = i % n;
        const bx = boardCenterX(snap, snap.solverCellCols[k]!);
        const by = boardCenterY(snap, snap.solverCellRows[k]!);
        const ang = (i * CONFETTI_GOLDEN_ANGLE * Math.PI) / 180;
        starPointsInto(cfxStar, bx + Math.cos(ang) * rr, by + Math.sin(ang) * rr, snap.gridCell * 0.16, 4, i * CONFETTI_GOLDEN_ANGLE);
        builder.polygon(cfxStar, { fill: withAlpha(sparkHex, 0.7 * sparkle) }, 16);
    }
}

/**
 * `[WXG-T-1290 · spec §3.4]` 扫豆刷（`trayRestore`）演出：自 `powerupBrushFromSlot` 起槽扫向
 * 盘面 `(powerupBrushToRow, powerupBrushToCol)` 格心的 `STRANDS` 束暖金流线弧段 + `MOTE_COUNT`
 * 枚随行微粒。`reduceMotion` ⇒ 目标簇一瞬静态柔金环。全复用 `brushPtScratch`（`brushStreamlinePointInto` 写点）。
 */
function drawBrushPowerupFx(builder: RenderModelBuilder, snap: BeadsSnapshot, p: number, theme: VfxTheme, gpuPowerupVfxActive = false): void {
    const from = snap.powerupBrushFromSlot, toRow = snap.powerupBrushToRow, toCol = snap.powerupBrushToCol;
    if (from < 0 || toRow < 0 || toCol < 0) return;
    const rm = snap.reduceMotion;
    const env = rm ? 1 : Math.sin(Math.PI * (p < 0 ? 0 : p > 1 ? 1 : p));
    if (env <= 0.005) return;
    const accentHex = theme.isClassic ? WOOD_CONTROL_INK.goldAccent : theme.vfxAccent;
    const moteHex = theme.isClassic ? WOOD_CONTROL_INK.amberTabBorder : theme.vfxGlow;
    const x1 = boardCenterX(snap, toCol);
    const y1 = boardCenterY(snap, toRow);
    drawSwapArcs(builder, snap, p, accentHex);
    if (rm) {
        drawStateRing(builder, x1, y1, ringFitSize(snap.gridCell * 1.06, POWERUP_FX_RING_LINEWIDTH, snap.gridPitch), accentHex, 1, POWERUP_FX_RING_LINEWIDTH);
        return;
    }
    // GPU 启用时由 `dispatchTrayRestore` 渲染 3 束贝塞尔麦穗丝带与星芒，2D 侧完整让位。
    if (gpuPowerupVfxActive) return;
    const unlockedRows = Math.ceil(snap.traySlots.length / TRAY_COLS);
    const rows = unlockedRows + (snap.trayCanExpand && trayPreviewFits(unlockedRows) ? 1 : 0);
    const lay = flightTrayLayoutFor(rows);
    const x0 = lay.slotCenterX(from % TRAY_COLS);
    const y0 = lay.slotCenterY(Math.floor(from / TRAY_COLS));
    const strands = POWERUP_BRUSH_STRANDS;
    const steps = 6;
    for (let s = 0; s < strands; s++) {
        let prevX = x0;
        let prevY = y0;
        for (let i = 1; i <= steps; i++) {
            brushStreamlinePointInto(i / steps, s, x0, y0, x1, y1, brushPtScratch);
            builder.line(prevX, prevY, brushPtScratch.x, brushPtScratch.y, accentHex, 2, 0.55 * env);
            prevX = brushPtScratch.x;
            prevY = brushPtScratch.y;
        }
    }
    const motes = POWERUP_BRUSH_MOTE_COUNT;
    const mid = (strands - 1) * 0.5;
    for (let i = 0; i < motes; i++) {
        let mt = p - i * 0.06;
        if (mt < 0) mt = 0;
        else if (mt > 1) mt = 1;
        brushStreamlinePointInto(mt, mid, x0, y0, x1, y1, brushPtScratch);
        builder.circle(brushPtScratch.x, brushPtScratch.y, snap.gridCell * 0.1, { fill: withAlpha(moteHex, 0.6 * env) });
    }
}
// ──────────────────────────────────────────────────────── powerup band

/** S6 道具带：暖木外框 + 亚麻内衬；几何取自 `powerupCardRects()` 与命中测试同源。 */
export function drawPowerupBand(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    palette: BeadsPalette,
): void {
    // `[WXG-T-1359 / WXG-T-1361]` 禅意模式隐藏全栏；道具栏隐藏期（L01–L03）整段跳过；默认 true 零漂移。
    if (snap.mode === 'zen' || !snap.powerupBarVisible) return;
    const uiFx = uiTintFxForSkin(snap.skinId);
    const fourSlots = snap.hourglassSlotEnabled;
    const rects = powerupCardRects(fourSlots);
    const types = fourSlots ? ALL_POWERUP_TYPES : POWERUP_TYPES;
    for (let i = 0; i < rects.length; i++) {
        const { x, bottom, w, h } = rects[i]!;
        const type = types[i];
        if (!type) continue;
        const count = snap.powerupInventoryMode
            ? (snap.powerupInventory[type] ?? 0)
            : (type === 'hourglass' ? 0 : snap.powerupFreeUses[type]);
        const hasStock = count > 0;
        const hourglassUsedOut = type === 'hourglass' && snap.hourglassUsedThisLevel >= HOURGLASS_MAX_USES_PER_LEVEL;
        const iconDim = hourglassUsedOut ? 0.45 : 1;

        // 方案 D 道具卡：L2 灰阶木框乘 woodFrameTint + 独立亚麻内衬 woodLinenTint + 四角 L1 黄铜铆钉。
        drawPowerupCardCrisisGlow(builder, snap, type, x, bottom, w, h);
        if (menuBitmapReady(MENU_TEXTURES.powerupCard9s)) {
            builder.blit(MENU_TEXTURES.powerupCard9s, x, bottom, w, h, {
                fx: uiFx.powerupCard,
            });
            builder.rect(x + 10, bottom + 10, w - 20, h - 20, {
                fill: uiFx.tokens.woodLinenTint,
                radius: 14,
            });
            const rv = 7;
            const rvStroke = WOOD_CONTROL_INK.confirmStroke;
            builder.circle(x + rv, bottom + h - rv, 2.6, { fill: PLAN_D_BRASS_RIVET, stroke: rvStroke, lineWidth: 1 });
            builder.circle(x + w - rv, bottom + h - rv, 2.6, { fill: PLAN_D_BRASS_RIVET, stroke: rvStroke, lineWidth: 1 });
            builder.circle(x + rv, bottom + rv, 2.6, { fill: PLAN_D_BRASS_RIVET, stroke: rvStroke, lineWidth: 1 });
            builder.circle(x + w - rv, bottom + rv, 2.6, { fill: PLAN_D_BRASS_RIVET, stroke: rvStroke, lineWidth: 1 });
        } else {
            drawWoodFrame9s(builder, x, bottom, w, h, POWERUP_CARD_RADIUS, 2.5, 10, 8, 0.30);
            builder.rect(x + 10, bottom + 10, w - 20, h - 20, {
                fill: uiFx.tokens.woodLinenTint,
                stroke: withAlpha(WOOD_CONTROL_INK.linenBorder, 0.9),
                lineWidth: 1.5,
                radius: 14,
            });
        }

        // 用尽时不置灰、也不在卡底叠「已用完」胶囊；4 槽模式按卡宽缩放图标，3 槽原值不变保金样。
        const iconTex = ALL_POWERUP_TILE_TEXTURES[type];
        const iconSize = fourSlots
            ? Math.min(POWERUP_ICON_BLIT_SIZE, Math.round(w * 0.56))
            : POWERUP_ICON_BLIT_SIZE;
        if (menuBitmapReady(iconTex)) {
            builder.blit(
                iconTex,
                x + w / 2 - iconSize / 2,
                bottom + h / 2 + 6 - iconSize / 2,
                iconSize,
                iconSize,
                iconDim < 1 ? { alpha: iconDim } : undefined,
            );
        } else {
            drawPowerupGlyph(builder, i, x + w / 2, bottom + h / 2 + 6, iconDim);
        }

        // 右上角角标：有库存时深棕金边数字角标；0 库存时老三件沿用广告/红 0，沙漏不显广告角标（仅红 0）。
        const badgeSize = POWERUP_BADGE_SIZE + 2;
        const badgeX = x + w - POWERUP_BADGE_INSET - badgeSize - 4;
        const badgeY = bottom + h - POWERUP_BADGE_INSET - badgeSize - 4;
        if (hasStock) {
            builder.beginContainer('powerupBadge');
            builder.rect(badgeX, badgeY, badgeSize, badgeSize, {
                fill: WOOD_CONTROL_INK.walnutInset,
                stroke: WOOD_CONTROL_INK.contentBorder,
                lineWidth: 2,
                radius: POWERUP_BADGE_RADIUS + 2,
            });
            builder.text(badgeX + badgeSize / 2, badgeY + badgeSize / 2, `${count}`, {
                fill: WOOD_CONTROL_INK.confirmText,
                font: UI_FONT.cell,
                align: 'center',
                baseline: 'middle',
            });
            builder.endContainer();
        } else if (type !== 'hourglass' && snap.powerupAdUsable) {
            if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.adIcon)) {
                builder.blit(DIALOG_CONTENT_TEXTURES.adIcon, badgeX, badgeY, badgeSize, badgeSize);
            } else {
                builder.rect(badgeX, badgeY, badgeSize, badgeSize, {
                    fill: palette.adBadge,
                    radius: POWERUP_BADGE_RADIUS + 2,
                });
                const bx = badgeX + badgeSize / 2;
                const by = badgeY + badgeSize / 2;
                const edge = POWERUP_BADGE_GLYPH_EDGE;
                builder.polygon(
                    [bx - edge / 2, by - edge / 2, bx - edge / 2, by + edge / 2, bx + edge / 2, by],
                    { fill: POWERUP_BADGE_GLYPH },
                );
            }
        } else {
            builder.beginContainer('powerupBadge');
            builder.rect(badgeX, badgeY, badgeSize, badgeSize, {
                fill: palette.danger,
                stroke: WOOD_CONTROL_INK.contentBorder,
                lineWidth: 2,
                radius: POWERUP_BADGE_RADIUS + 2,
            });
            builder.text(badgeX + badgeSize / 2, badgeY + badgeSize / 2, '0', {
                fill: WOOD_CONTROL_INK.confirmText,
                font: UI_FONT.cell,
                align: 'center',
                baseline: 'middle',
            });
            builder.endContainer();
        }

        // `[WXG-T-1362 · spec §2.3-2]` 4 槽道具卡 Lv2/Lv3 左上角标（Lv1 零绘制）：对称右上角库存角标内缩
        // `POWERUP_BADGE_INSET + 4`，必须包入 `powerupBadge` 容器（Cocos 真机压过 `powerupCard9s` 木牌层）。
        const lv = snap.powerupLevels[type] ?? 1;
        if (lv >= 2) {
            const lvBadgeW = 44;
            const lvBadgeH = POWERUP_BADGE_SIZE;
            const lvBadgeX = x + POWERUP_BADGE_INSET + 4;
            const lvBadgeY = bottom + h - POWERUP_BADGE_INSET - 4 - lvBadgeH;
            builder.beginContainer('powerupBadge');
            builder.rect(lvBadgeX, lvBadgeY, lvBadgeW, lvBadgeH, {
                fill: WOOD_CONTROL_INK.goldAccent,
                stroke: WOOD_CONTROL_INK.contentBorder,
                lineWidth: 2,
                radius: POWERUP_BADGE_RADIUS + 2,
            });
            builder.text(lvBadgeX + lvBadgeW / 2, lvBadgeY + lvBadgeH / 2, `Lv${lv}`, {
                fill: WOOD_CONTROL_INK.walnutInset,
                font: UI_FONT.badge,
                align: 'center',
                baseline: 'middle',
            });
            builder.endContainer();
        }

        // 卡下方标签：随主题深字（对比度锁定，不置灰）。
        builder.text(x + w / 2, powerupLabelY(), ALL_POWERUP_LABELS[type], {
            fill: uiFx.tokens.tintDarkText,
            font: bodyFont(snap.largeText, 'sub'),
            align: 'center',
            baseline: 'middle',
        });
    }
}

/**
 * 三图标的程序化绘制（§1.4 的形状定义，64×64 参考框）。`dim` 为 1 时原色，
 * 小于 1 时整体降不透明度（次数用尽态）。
 *
 * ⚠️ 已登记偏差：§1.4 写「卡 176×150 + **卡下方**标签 28px」，而
 * `POWERUP_BAND` 只有 152 高（§3.1）——两条规格无法同时成立。本轮**不改卡尺寸**，
 * 图标按现卡（150×110）缩放绘制，冲突留给主理人裁定（见本台账 backlog）。
 */
function drawPowerupGlyph(
    builder: RenderModelBuilder,
    index: number,
    cx: number,
    cy: number,
    dim: number,
): void {
    const ink = (hex: string): string => withAlpha(hex, dim);
    // §1.4 的图标形状定义在 64×64 参考框内；本卡高 110 ⇒ 1:1 取用即可（留白充足）。
    const u = (v: number): number => v;

    if (index === 0) {
        // 魔法棒：6×40 斜置 −45° + 顶端五角星 r=12（§1.4 #1）。
        const len = u(40);
        const half = u(3);
        const a = (-45 * Math.PI) / 180;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const rot = (px: number, py: number): [number, number] => [
            cx + px * ca - py * sa,
            cy + px * sa + py * ca,
        ];
        const p = [
            rot(-len / 2, -half),
            rot(len / 2, -half),
            rot(len / 2, half),
            rot(-len / 2, half),
        ].flat();
        builder.polygon(p, { fill: ink(POWERUP_INK_WAND) });
        const [tipX, tipY] = rot(len / 2 + u(2), 0);
        builder.polygon(starPoints(tipX, tipY, u(12), 5, 90), { fill: ink(POWERUP_INK_STAR) });
        return;
    }

    if (index === 1) {
        // 扫帚：柄 5×34 斜置 −30° + 扇形刷毛 + 3 条分缝线（§1.4 #2）。
        const len = u(34);
        const half = u(2.5);
        const a = (-30 * Math.PI) / 180;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const rot = (px: number, py: number): [number, number] => [
            cx + px * ca - py * sa,
            cy + py * ca + px * sa,
        ];
        const p = [
            rot(-len / 2, -half),
            rot(len / 2, -half),
            rot(len / 2, half),
            rot(-len / 2, half),
        ].flat();
        builder.polygon(p, { fill: ink(POWERUP_INK_STRAW) });
        // 刷毛：以柄下端为顶点的倒三角扇，附 3 条分缝线。
        const [bx, by] = rot(-len / 2, 0);
        const spread = u(15);
        const drop = u(14);
        builder.polygon([bx - spread, by, bx + spread, by, bx, by - drop], {
            fill: ink(POWERUP_INK_STAR),
        });
        for (let k = -1; k <= 1; k++) {
            builder.line(bx, by, bx + (k * spread * 2) / 3, by - drop, ink(POWERUP_INK_STRAW), u(1));
        }
        return;
    }

    if (index === 3) {
        // `[WXG-T-1361 · B1=A]` 定格沙漏矢量兜底：胡桃木上下框 + 青瓷玻璃腰 + 暖金沙堆（零分配）。
        const halfW = u(15);
        const halfH = u(20);
        // 上下青瓷玻璃锥体
        builder.polygon([cx - halfW + 2, cy + halfH - 4, cx + halfW - 2, cy + halfH - 4, cx, cy], {
            fill: ink(PLAY_PLAN_D_TOKENS.celadonMist),
            stroke: ink(PLAY_PLAN_D_TOKENS.celadonRim),
            lineWidth: 2,
        });
        builder.polygon([cx, cy, cx - halfW + 2, cy - halfH + 4, cx + halfW - 2, cy - halfH + 4], {
            fill: ink(PLAY_PLAN_D_TOKENS.celadonMist),
            stroke: ink(PLAY_PLAN_D_TOKENS.celadonRim),
            lineWidth: 2,
        });
        // 暖金沙堆（上少下多）+ 中央细流
        builder.polygon([cx - u(7), cy + u(9), cx + u(7), cy + u(9), cx, cy + u(1)], {
            fill: ink(PLAY_PLAN_D_TOKENS.celadonSand),
        });
        builder.polygon([cx, cy - u(6), cx - u(10), cy - halfH + 5, cx + u(10), cy - halfH + 5], {
            fill: ink(PLAY_PLAN_D_TOKENS.celadonSand),
        });
        builder.line(cx, cy + u(1), cx, cy - u(6), ink(PLAY_PLAN_D_TOKENS.celadonSand), u(1.5));
        // 胡桃木上下横框
        builder.rect(cx - halfW - 2, cy + halfH - 5, (halfW + 2) * 2, 6, {
            fill: ink(WOOD_CONTROL_INK.confirmBg),
            stroke: ink(WOOD_CONTROL_INK.confirmStroke),
            lineWidth: 1.5,
            radius: 3,
        });
        builder.rect(cx - halfW - 2, cy - halfH - 1, (halfW + 2) * 2, 6, {
            fill: ink(WOOD_CONTROL_INK.confirmBg),
            stroke: ink(WOOD_CONTROL_INK.confirmStroke),
            lineWidth: 1.5,
            radius: 3,
        });
        return;
    }

    // 磁铁：U 形（外弧 r=18 / 内弧 r=8，开口向上）+ 两极端帽（§1.4 #3）。
    const outer = u(18);
    const inner = u(8);
    const ring = [
        ...arcPoints(cx, cy, outer, 180, 360),
        ...arcPoints(cx, cy, inner, 360, 180),
    ];
    builder.polygon(ring, { fill: ink(POWERUP_INK_MAGNET) });
    builder.rect(cx - outer, cy + u(2), outer - inner, u(6), { fill: ink(POWERUP_INK_CAP), radius: u(2) });
    builder.rect(cx + inner, cy + u(2), outer - inner, u(6), { fill: ink(POWERUP_INK_CAP), radius: u(2) });
}
// #endregion
