/**
 * PlayPage — 对局页基础场景 View（ADR-0032 §5 / UI-41）。
 *
 * 职责：HUD、棋盘、缩放控件、托盘、展开钮、道具带，以及叠在其上的扫光 / 连击 VFX。
 * 棋盘**手势**仍归 `game/beads-game/`（本铁律不动，§1 非目标）；本文件只读快照出绘制指令。
 *
 * 层序与原 `buildBeadsView` 逐字一致（金样本十态对拍为门）：
 *   HUD → 棋盘 → 缩放 → 托盘 → 展开钮 → 道具带 → 扫光 → 连击
 * 结算 / 暂停 / 失败 / 冲刺结算 / 横幅仍由 `view-model.ts` 在 `drawPlayPage` 之后画
 * （§9-4：旧入口 `buildBeadsView` 保留为门面，直到最后一批）。
 *
 * 数据驱动：几何一律取 `config/tuning.ts` 的布局纯函数（与命中测试同源）；
 * 颜色取 `palette.ts`；本文件不持状态（L5）。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { DESIGN_W, liveVisibleXMaxVal, liveVisibleXMinVal } from '../config/tuning/layout.js';

import {
    DBG_HIDE_CARDS,
    DBG_HIDE_HUD,
    DBG_HIDE_TOPBAR,
    DBG_HIDE_TRAY,
} from '../config/debug-flags.js';
import { DIALOG_CONTENT_TEXTURES } from '../config/tuning/dialog.js';
import { WOOD_CONTROL_INK } from '../config/wood-palette.js';
import { DEFAULT_VFX_THEME, vfxThemeById } from '../config/vfx-themes.js';
import { skinById } from '../config/skins/registry.js';
import { drawTableMatSurface } from './table-mat-surface.js';
import type { BeadsSnapshot } from '../game/state.js';
import { comboPseudoShake } from '../systems/combo-vfx.js';
import { drawInRunGuideBubble } from './locate-vfx.js';
import { menuBitmapReady } from './meta-widgets.js';
import { withAlpha, type BeadInks, type BeadsPalette } from './palette.js';
import { batchPulseScale, curtainOverlayAlpha, curtainSlideFraction } from './scene-vfx.js';
import { drawFinaleFireworks } from './scene-vfx/finale-and-confetti.js';
import { drawComboVfx, drawFlights, drawTimeBonusFlies } from './play-page/draw-combo-vfx.js';
import { drawCameraNavigation, drawHud, drawLocateHintButton, drawOpeningTag, drawZoomControls } from './play-page/draw-hud.js';
import { drawPowerupBand, drawSweep } from './play-page/draw-powerup-band.js';
import { drawExpandButton, drawTray } from './play-page/draw-tray.js';
import { drawGrid } from './play-page/draw-grid.js';
import { drawGear as drawGearIcon } from './play-page/shared.js';
import { drawTutorialSpotlight } from './tutorial-spotlight.js';
import { drawAimOverlay } from './play-page/powerup/aim-overlay.js';
import { drawHourglassBurstFx, drawPowerupPlaque } from './play-page/powerup/vfx-burst.js';

export { hudTimerCy } from './play-page/shared.js';
export { drawHollowOutlinedText } from './play-page/draw-hud.js';

// #region entry-draw 入口渲染与入场帘幕
/** `[WXG-T-1342]` 对局页渲染选项（回放页复用同一场景；`gpuPowerupVfxActive` 为 true 时 2D 爆发图元退让给 GPU 导演）。 */
export interface PlayPageRenderOptions {
    readonly replayMode?: boolean;
    readonly gpuPowerupVfxActive?: boolean;
}

/**
 * 对局页基础场景一帧。
 *
 * 顺序 = 旧 `buildBeadsView` 的前半段（逐字未动）：G5 伪震屏全局变换 → 宿主底色 →
 * HUD → 棋盘 → 缩放 → 托盘 → 展开钮 → 道具带 → 扫光 → 连击。结算层由调用方续画。
 *
 * `[WXG-T-1342]` `options.replayMode === true`：跳过 `shakeS` 全局变换与对局专属 chrome
 * （HUD / 道具带 / 展开钮 / 相机导航 / 进关卷帘），背景/棋盘/飞豆/托盘/扫光/连击 VFX 原样复用；
 * 未传或非 true 时命令流与改前逐字节一致。
 */
export function drawPlayPage(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    palette: BeadsPalette,
    inks: BeadInks,
    /** 缩放控件是否可见（仅 PLAYING）——相位判断收在门面，本文件不比较 phase（守则 §20-3）。 */
    zoomControlsVisible: boolean,
    options?: PlayPageRenderOptions,
): void {
    const replayMode = options?.replayMode === true;
    const gpuPowerupVfxActive = options?.gpuPowerupVfxActive === true;
    // G5 连击 Lv2 伪震屏（`art-bible §7.3.5` 案 B · WXG-T-132）：整屏 scale 走框架
    // 全局变换通道，锚点 = 设计中心（=屏幕中心，letterbox/居中换算下恒重合）。
    // D1 整条关停；三角波两端 screenScale 恰为 1 ⇒ builder 不产变换位，静帧零开销。
    // 背景层**参与**变换（前置验证结论，ADR-0014 §1）⇒ 无需外扩补边。
    // `[WXG-T-1285 · spec §3.5]` J1-2 整盘**零位移**轻缩脉冲合并进同一变换槽：
    // `batchPulseScale` 只产 scale（结构性无 dx/dy，§3.8 零位移震屏），与伪震屏取
    // 较大者发**单次** setTransform（并发帧不叠乘、不闪烁）。静态帧两源恒 1 ⇒ 零漂移。
    const comboS = snap.comboVfxKind === 'pseudoShake' && snap.comboVfxProgress > 0 && !snap.reduceMotion
        ? comboPseudoShake(snap.comboVfxProgress).screenScale
        : 1;
    const batchS = batchPulseScale(snap.batchPulseProgress, snap.batchPulseTier, snap.reduceMotion);
    const shakeS = Math.max(comboS, batchS);
    if (!replayMode && shakeS !== 1) builder.setTransform(shakeS, DESIGN_W / 2, builder.height / 2);
    // [WXG-T-256] 统一底色：只发一个 token，由**宿主**铺满屏（canvas2d `fillRect`；Cocos 走珠下的
    // 第二块 Graphics）。视图层不再画背景层／容器板 ⇒ 「珠下」零图元，层序冲突消解。
    builder.setBackground(palette.background);
    // 宽屏（如 iPad / 折叠屏内屏）全屏铺满底色，不遮挡主菜单模糊底衬、零影响竖屏金样：
    const visXMin = liveVisibleXMinVal();
    const visXMax = liveVisibleXMaxVal();
    if (visXMin < 0 || visXMax > DESIGN_W) {
        builder.rect(visXMin, 0, visXMax - visXMin, builder.height, { fill: palette.background, back: true });
    }
    // `[WXG-T-1446]` 台面垫程序化桌面质感层（`back: true` ⇒ 恒落珠面之下；默认暖纸 `'none'` 零指令）。
    const activeSkin = skinById(snap.skinId);
    if (activeSkin && activeSkin.pattern !== 'none') {
        const matX = Math.min(0, visXMin);
        const matW = Math.max(DESIGN_W, visXMax) - matX;
        drawTableMatSurface(builder, activeSkin, matX, 0, matW, builder.height, true, false, 1, undefined, snap.matVariant);
    }
    // `[WXG-T-1086 · 用户 2026-11-26 实帧]` ⛔ HUD **不在盘面之前**画：旧顺序 HUD→盘面 ⇒ 盘面珠压在
    // 时间胶囊/帮助钮之上（截图里 `04:35` 被珠子遮住）。HUD 是常驻 UI，必须恒在最上层 ⇒ 移到末尾。
    // 托盘同理已在盘面之后（`drawTray` 在 `drawGrid` 后），本次只动 HUD。
    // `[WXG-T-1081]` ⛔ 这里**不加 `clip`**：裁剪会引入 `clip`/`unclip` 两条图元，触发 S3 封箱基准的
    // 「Δtotal 全部可归因」登记链（三层校验）与真机 blit→clipLayer 搬迁副作用，收益却只是盖住一个
    // 极罕见态（相机平移把盘面拖进托盘带）。该诉求由**相机平移边界**兜住（盘面底缘不得下探到
    // `PUZZLE_BAND.yMin` 之下），零图元、零层序风险。
    // `[WXG-T-1086 · 用户 2026-11-26 实帧「珠面被上下边缘裁剪，要求全屏幕不裁剪」]`
    // ⛔ **不裁剪盘面**：上一版用 `clip(PUZZLE_BAND)` 把盘面限死在自己带内去实现「底槽压珠」，
    // 代价是盘面上下被切出一条硬直线（用户实帧一眼看出）。盘面必须完整绘制、可越出屏幕，
    // 「底槽背景盖在珠面上面」改由**绘制顺序**承担（托盘面板与槽画在盘面之后，见 `drawTray` 段）。
    // `[WXG-T-1357 · spec §2.6]` 只读主题取档（未注册 id 回落 classic；热路径零分配）。
    // 经典态走既有 4 参调用（缺省 = `DEFAULT_VFX_THEME`，静态门锚定逐字不变）；非默认主题才传 `theme`。
    const theme = vfxThemeById(snap.vfxThemeId) ?? DEFAULT_VFX_THEME;
    if (theme.isClassic && !gpuPowerupVfxActive) {
        drawGrid(builder, snap, palette, inks);
    } else {
        drawGrid(builder, snap, palette, inks, theme, gpuPowerupVfxActive);
    }
    // `[WXG-T-1169 · 用户 2026-12-04 裁定]` 飞行层序按**目的地**拆两路：飞进珠面的槽
    //（tray→board / board→board）画在托盘面板**之前** ⇒ 越过托盘区被面板遮住（⛔ 不得骑在底槽上）；
    // 飞进托盘的槽（board→tray）画在托盘**之后** ⇒ 骑在面板上落进坑（见下方 `flightsTray`）。
    // 缩放控件条仍先于飞行珠（与旧序一致，珠飞越控件带不被控件盖）。
    // [WXG-T-1119/1121] 隐 HUD：总开关（HUD）一键关整组；细分位（托 / 卡 / 顶）各关一块
    // —— 真机读数显示 HUD ≈ 16.4ms，需要知道落在哪里（`debugInfo` 关时 `debugFlags` 恒 0）。
    const dbg = snap.debugFlags;
    const hudOff = (dbg & DBG_HIDE_HUD) !== 0;
    if (!hudOff) {
        drawZoomControls(builder, snap, palette, zoomControlsVisible); // 缩放控件条（盘面下方净空带，不遮珠）
    }
    // 飞入盘面格：托盘之下（调试开关不得让已隐藏目标失去可见性 ⇒ 门在 hudOff 之外）。
    drawFlights(builder, snap, inks, false);
    if (!hudOff && (dbg & DBG_HIDE_TRAY) === 0) {
        if (theme.isClassic) {
            drawTray(builder, snap, palette, inks);
        } else {
            drawTray(builder, snap, palette, inks, theme);
        }
        if (!replayMode) drawExpandButton(builder, snap, palette);
    }
    // [WXG-T-1149] 飞入托盘槽：盘/托之上、HUD 之下；空池直接早退 ⇒ 静态封箱零增量。
    drawFlights(builder, snap, inks, true);
    if (!hudOff) {
        // [WXG-T-1189] 禅意局隐藏道具带（Q2=A：禁用 + 不画，防误触额度/豆）。
        if (!replayMode && (dbg & DBG_HIDE_CARDS) === 0 && snap.mode !== 'zen') drawPowerupBand(builder, snap, palette);
        if (theme.isClassic) {
            drawSweep(builder, snap, theme, gpuPowerupVfxActive); // G3 道具生效扫光（§1.6.3）：叠在珠面上、面板与 HUD 之下
            if (!gpuPowerupVfxActive) drawComboVfx(builder, snap);
            else drawComboVfx(builder, snap, theme, gpuPowerupVfxActive);
            drawTimeBonusFlies(builder, snap);
            if (!replayMode && !gpuPowerupVfxActive && snap.confettiProgress > 0) drawFinaleFireworks(builder, snap);
        } else {
            drawSweep(builder, snap, theme, gpuPowerupVfxActive);
            drawComboVfx(builder, snap, theme, gpuPowerupVfxActive);
            drawTimeBonusFlies(builder, snap, theme);
            if (!replayMode && !gpuPowerupVfxActive && snap.confettiProgress > 0) drawFinaleFireworks(builder, snap, theme);
        }
        if (!replayMode && (dbg & DBG_HIDE_TOPBAR) === 0) {
            drawHud(builder, snap, palette); // `[WXG-T-1086]` 常驻 UI 恒在最上层（压在盘面珠 / 特效之上）
        }
        if (!replayMode) {
            if (!gpuPowerupVfxActive) drawHourglassBurstFx(builder, snap);
            drawAimOverlay(builder, snap, palette, inks);
            drawPowerupPlaque(builder, snap, theme);
        }
        if (!replayMode) drawCameraNavigation(builder, snap, palette, inks); // 导航钮压在最上层，不被盘面珠遮住
        if (!replayMode) drawLocateHintButton(builder, snap, palette); // `[WXG-T-1350]` 免费「寻珠指路」左胶囊（同层最上，0 文字）
        // `[WXG-T-1359 · spec §2.4]` 学徒阶开局 1.5s 轻飘暖木小标（顶栏下方，不占常驻位）。
        if (!replayMode) drawOpeningTag(builder, snap, palette);
        // `[WXG-T-1359 · spec §2.2/§2.4]` 局内首次引导轻气泡（盘面/托盘安全区）。
        if (!replayMode && snap.activeInRunGuideId >= 0 && snap.tutorialScene === '') {
            drawInRunGuideBubble(builder, snap.activeInRunGuideId, palette, snap.reduceMotion, snap.skinId);
        }
    }
    // `[WXG-T-1428 · spec §3.1]` Layer A 强引导遮罩层（遮罩 + 挖洞框 + 提示泡 + 跳过）：
    // 压过盘面 / 托盘 / HUD，位于进关卷帘之下；非引导期早退 ⇒ 静态帧零图元。
    if (!replayMode) drawTutorialSpotlight(builder, snap, palette);
    // `[WXG-T-1294 · spec §3.4]` 进关亚麻卷帘轻转场：最末层盖过盘面与 HUD（仅进行中且非 reduceMotion 才绘制）。
    if (!replayMode) drawLevelEnterCurtain(builder, snap);
}

/**
 * `[WXG-T-1294 · spec §3.4]` 进关亚麻卷帘对开转场（最末层）。双帘按
 * `curtainSlideFraction` 向两侧滑出、`curtainOverlayAlpha` 淡出；`BlitCommand` 无 `flipX`
 * ⇒ 双腿位图就绪时双帘对称 blit + 程序化中缝金珠滚边条，缺图走程序化暖燕麦亚麻兜底，
 * 零裸 hex、`reduceMotion` / 进度 0 零图元零命令。高度直接取实际画布高（逐机完整铺满）。
 */
function drawLevelEnterCurtain(builder: RenderModelBuilder, snap: BeadsSnapshot): void {
    if (!(snap.curtainProgress > 0) || snap.reduceMotion) return;
    const slide = curtainSlideFraction(snap.curtainProgress, snap.reduceMotion);
    const alpha = curtainOverlayAlpha(snap.curtainProgress, snap.reduceMotion);
    if (alpha <= 0) return;
    // `[2026-12-25]` 卷帘进独立容器（排在引导遮罩/前景容器之后 ⇒ 仍压在最上层，保持「引导层在卷帘之下」）。
    builder.beginContainer('levelCurtain');
    const halfW = DESIGN_W / 2;
    const fullH = builder.height;
    const offset = halfW * slide;
    const leftX = -offset;
    const rightX = halfW + offset;
    if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.curtainLinen)) {
        const blitOpts = alpha < 1 ? { alpha } : undefined;
        builder.blit(DIALOG_CONTENT_TEXTURES.curtainLinen, leftX, 0, halfW, fullH, blitOpts);
        builder.blit(DIALOG_CONTENT_TEXTURES.curtainLinen, rightX, 0, halfW, fullH, blitOpts);
    } else {
        const baseFill = withAlpha(WOOD_CONTROL_INK.linenBg, alpha);
        builder.rect(leftX, 0, halfW, fullH, { fill: baseFill });
        builder.rect(rightX, 0, halfW, fullH, { fill: baseFill });
        // 垂褶淡纹（每半帘 2 道对称竖纹，零位移零往复；轻量版）。
        const foldLight = withAlpha(WOOD_CONTROL_INK.warmCreamSub, alpha * 0.55);
        const foldInk = withAlpha(WOOD_CONTROL_INK.linenBorder, alpha * 0.45);
        for (let k = 0; k < 2; k++) {
            const fx = halfW * (0.28 + k * 0.34);
            builder.rect(leftX + fx, 0, 10, fullH, { fill: foldLight });
            builder.rect(leftX + fx + 10, 0, 4, fullH, { fill: foldInk });
            const rx = halfW - fx - 14;
            builder.rect(rightX + rx, 0, 10, fullH, { fill: foldLight });
            builder.rect(rightX + rx + 10, 0, 4, fullH, { fill: foldInk });
        }
    }
    // 中缝暖金滚边饰条（左右帘内缘对称收口；金珠滚边沿竖缝等距疏排，轻量不抢画面）。
    const trimW = 10;
    const trimLeft = halfW - offset - trimW;
    const trimRight = halfW + offset;
    const trimFill = withAlpha(WOOD_CONTROL_INK.goldAccent, alpha);
    const trimEdge = withAlpha(WOOD_CONTROL_INK.amberTabBorder, alpha * 0.9);
    const beadFill = withAlpha(WOOD_CONTROL_INK.confirmHighlight, alpha);
    builder.rect(trimLeft, 0, trimW, fullH, { fill: trimFill });
    builder.rect(trimRight, 0, trimW, fullH, { fill: trimFill });
    builder.rect(trimLeft + 3, 0, 4, fullH, { fill: trimEdge });
    builder.rect(trimRight + 3, 0, 4, fullH, { fill: trimEdge });
    for (let y = 48; y < fullH; y += 96) {
        builder.circle(halfW - offset - 5, y, 5, { fill: beadFill });
        builder.circle(halfW + offset + 5, y, 5, { fill: beadFill });
    }
    builder.endContainer();
}
// #endregion

/** F7② 8 齿齿轮（accent_purple，Ø48）：hub + 均匀齿线 + 中心孔（程序化，零资产），入口转发 shared 实现。 */
export function drawGear(builder: RenderModelBuilder, cx: number, cy: number, palette: BeadsPalette): void { drawGearIcon(builder, cx, cy, palette); }
