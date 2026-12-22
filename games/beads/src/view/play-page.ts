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
import { nineSliceFx, type RenderModelBuilder } from '@wxgame/framework';
import {
    AD_HINT_TEXT_Y,
    ASSIST_BADGE,
    BEAD_CELL,
    BEAD_DRAW_INSET,
    BEAD_DRAW_INSET_SMALL,
    BEAD_SIZE_SMALL,
    COLOR_WAVE_COL_DELAY_MS,
    COLOR_WAVE_FLASH_MS,
    COLOR_WAVE_GLAZE_ALPHA,
    COLOR_WAVE_LIFT_PX,
    COLOR_WAVE_LOCK_RING_ALPHA,
    COLOR_WAVE_MS,
    COLOR_WAVE_RING_ALPHA,
    COLOR_WAVE_RING_LINEWIDTH,
    COLOR_WAVE_SWEEP_MS,
    DANGER_PULSE_MS,
    DENIED_RING_LINEWIDTH,
    DESIGN_H,
    DESIGN_W,
    EXPAND_BTN_GLYPH_EDGE,
    EXPAND_BTN_LABEL,
    EXPAND_BTN_LABEL_W,
    EXPAND_FREE_BTN_LABEL,
    EXPAND_BTN_RADIUS,
    FOCUS_BLOCK_RING_ALPHA_MAX,
    FOCUS_BLOCK_RING_ALPHA_MIN,
    FOCUS_BLOCK_RING_ALPHA_STATIC,
    FOCUS_RING_LINEWIDTH,
    FOCUS_RING_PERIOD_MS,
    FLIGHT_ARC_DIST_RATIO,
    FLIGHT_ARC_MAX_PX,
    FLIGHT_ARC_MIN_PX,
    FLIGHT_KIND_BOARD_TO_BOARD,
    FLIGHT_KIND_BOARD_TO_TRAY,
    FLIGHT_KIND_TRAY_TO_BOARD,
    FLIGHT_POOL_MAX,
    GEAR_HOLE_R,
    GEAR_HUB_R,
    GEAR_TEETH,
    GEAR_TEETH_R0,
    GEAR_TEETH_R1,
    GEAR_TEETH_W,
    FOCUS_RING_STYLES,
    GROUP_LAND_DROP_PX,
    HINT_PULSE_MS,
    HINT_STYLE_TIER,
    IDLE_HINT_STYLES,
    type HintStyleTier,
    // `[WXG-T-1350]` 复建寻珠胶囊（视觉矩形 + 同源热区）与 smart 轻环 320ms 窗。
    LOCATE_HINT_RECT,
    LOCATE_PULSE_MS,
    // `[WXG-T-1359]` 主动寻珠独立三拍时间轴：抠窗暗罩窗 + α 峰值。
    LOCATE_ACTIVE_CUTOUT_START_MS,
    LOCATE_ACTIVE_CUTOUT_END_MS,
    LOCATE_CUTOUT_MAX_ALPHA,
    MENU_PLACEMENT,
    MENU_TEXTURES,
    MENU_TOPBAR_ICON_D,
    MENU_TOPBAR_VISUAL_D,
    MENU_TOPBAR_X,
    PANORAMA_RECT,
    ALL_POWERUP_TILE_TEXTURES,
    ALL_POWERUP_TYPES,
    HOURGLASS_MAX_USES_PER_LEVEL,
    HOURGLASS_THAW_WARN_S,
    POWERUP_BADGE_GLYPH_EDGE,
    POWERUP_BADGE_INSET,
    POWERUP_BADGE_RADIUS,
    POWERUP_BADGE_SIZE,
    POWERUP_CARD_RADIUS,
    POWERUP_TYPES,
    POWERUP_BRUSH_MOTE_COUNT,
    POWERUP_BRUSH_STRANDS,
    POWERUP_IRON_STEAM_COUNT,
    POWERUP_IRON_STEAM_RISE_PX,
    POWERUP_SIEVE_SPARKLE_COUNT,
    PUZZLE_BAND,
    SAFE_EDGE_MARGIN,
    SELECT_LIFT_ANGLE,
    SELECT_LIFT_PX,
    SWEEP_ALPHAS,
    TIMER_CAPSULE,
    TIMER_CAPSULE_SHADOW_DY,
    TOUCH_MIN,
    TRAY_COLS,
    TRAY_DOT_ALPHA_MAX,
    TRAY_DOT_ALPHA_STATIC,
    TRAY_DOT_RADIUS_PX,
    TRAY_FULL_PULSE_MS,
    TRAY_SLOT,
    UI_CONTAINER,
    WAVE_BEAD_LOD_LAYERS,
    CONFETTI_GOLDEN_ANGLE,
    FLIGHT_TRAIL_ALPHAS,
    FLIGHT_TRAIL_LAG_STEP,
    FLIGHT_TRAIL_MIN_DIST_CELLS,
    FLIGHT_TRAIL_RADIUS_RATIOS,
    FLIGHT_TRAIL_STEPS,
    IMPACT_SPARK_BIG_COUNT,
    IMPACT_SPARK_MED_COUNT,
    CONFETTI_W,
    IRON_BULGE_RATIO,
    IRON_PAPER_BASE_ALPHA,
    IRON_PAPER_EDGE_ALPHA,
    IRON_PEEL_DRIFT_PX,
    IRON_SHEEN_ALPHA,
    IRON_SPARKLE_COUNT,
    IRON_STEAM_COUNT,
    IRON_STEAM_CYCLES,
    IRON_STEAM_RISE_PX,
    IRON_STEAM_R_PX,
    SWEEP_WIDTHS,
    TILE_BLEED,
    WRONG_FADE_IN_MS,
    WRONG_FADE_OUT_MS,
    WRONG_FX_MS,
    WRONG_HOLD_MS,
    WRONG_SHAKE_PX,
    FLOW_FEVER_RIM_PERIOD_MS,
    TIMER_BOUNCE_SCALE_MAX,
    // [WXG-T-1286] 连击三档重做 / 工艺飘字：45° 斜扫 α 上限、飘字锚上移量、可视带钳制。
    COMBO_SWEEP_ALPHA_MAX,
    COMBO_TOAST_OFFSET_Y,
    HUD_BAND,
    TRAY_BAND,
    colorWaveColDelayMs,
    expandButtonLayout,
    powerupCardRects,
    powerupLabelY,
    solverSequenceMs,
    trayLayout,
    trayPreviewFits,
    ZOOM_CONTROLS_VISIBLE,
    zoomControlLayout,
} from '../config/tuning.js';
import type { BeadsSnapshot } from '../game/state.js';
import {
    BEAD_CARD,
    SELECTED_SHADOW_ALPHA,
    drawDebugCellOutline,
    drawEmptySocket,
    drawFilledBead,
    drawGhostSymbol,
    drawLiftBeadShadow,
    drawLockedBead,
    drawSocketTintBase,
    drawStateRing,
    drawTargetTile,
    fillPopEnvelope,
    socketTintArmActive,
    type EmptySocketTintOptions,
    type FillPopEnvelope,
    type FilledBeadOptions,
    type TargetTileOptions,
} from './bead-render.js';
import { drawBoardOutline, drawBoardRimHalo } from './bead-outline.js';
import {
    BEAD_HIGHLIGHT_HEX,
    // `[WXG-T-1350 · E6]` 托盘珠体族不随肤：微光点描边走珠面域固定墨（同 `TRAY_DOT_INK`），
    // ⛔ 不用随肤的 `palette.shadowInk`（违 EP12-S8 ④ 珠体族逐字节不变）。
    BEAD_SHADOW_HEX,
    DEMO_BEAD_INKS,
    EXPAND_BTN_TEXT,
    POWERUP_BADGE_GLYPH,
    POWERUP_INK_CAP,
    POWERUP_INK_MAGNET,
    POWERUP_INK_STAR,
    POWERUP_INK_STRAW,
    POWERUP_INK_WAND,
    TRAY_DOT_INK,
    beadColorOf,
    cueInkOf,
    endpointOf,
    withAlpha,
    type BeadInks,
    type BeadsPalette,
} from './palette.js';
import { ALL_POWERUP_LABELS } from '../systems/powerups.js';
import { comboBurst, comboPseudoShake, comboPulseEnvelope, comboStarCount, comboStarInto, comboToastEnvelopeInto, comboToastText, type ComboStarSample, type ComboToastSample } from '../systems/combo-vfx.js';
import {
    batchPulseScale,
    brushStreamlinePointInto,
    flightArcScale,
    groupLandDropDy,
    groupLandOffsetMs,
    groupLandPerBeadMs,
    colorWavePulse,
    deniedPressScale,
    impactRingEnvelope,
    impactSquashEnvelope,
    ironCellFuseProgress,
    ironFinaleEnvelope,
    ironPowerupEnvelopeInto,
    sieveHopLiftPx,
    sieveRattleOffsetX,
    type IronPowerupEnvelope,
    type ImpactRingState,
    type ImpactSquashState,
    neighborRippleScale,
    curtainOverlayAlpha,
    curtainSlideFraction,
    trayExpandDisplayHeight,
    trayExpandRowAlpha,
    type IronFinaleState,
    liftEase,
    liftStaggerPhase,
    locatePulseScreenRadius,
    sandwichRingWidths,
    solverBeadProgress,
    solverHintAlpha,
    timeFlyPointInto,
    timerBounceScale,
    type TimeFlyPoint,
    SWEEP_LAYER_COUNT,
    sweepCenterX,
    sweepQuad,
    urgentClockEnvelope,
    waveEnvelope,
    waveWindowMs,
} from './scene-vfx.js';
import type { WaveEnvelope } from './scene-vfx.js';
import { drawSafeGuideLines } from './debug-layer.js';
// `[WXG-T-1119/1121]` 性能归因开关位（只让视图少画，⛔ 不参与玩法 / 命中）。
import {
    DBG_HIDE_BEADS,
    DBG_HIDE_BOARD,
    DBG_HIDE_CARDS,
    DBG_HIDE_HUD,
    DBG_HIDE_TOPBAR,
    DBG_HIDE_TRAY,
} from '../config/debug-flags.js';
import { UI_FONT, bodyFont, formatTime } from './ui-theme.js';
import { drawButton, drawDashedRect } from './ui-widgets.js';
import { arcPoints, starPoints, starPointsInto } from './shape-utils.js';
// `[WXG-T-1247]`（spec §3.2-5）：对局页看广告角标统一 —— `adIcon` 位图腿（缺图腿逐字不动 ⇒ `play` 金样零漂移）。
import { menuBitmapReady } from './meta-widgets.js';
import { DIALOG_CONTENT_TEXTURES } from '../config/tuning/dialog.js';
import { PLAY_PLAN_D_TOKENS, WOOD_CONTROL_INK } from '../config/wood-palette.js';
import { resolveBeadIronGlazeAlpha, resolveBeadMaterialImpact, resolveBeadSettleGlint } from '../config/bead-material-feedback.js';
// `[WXG-T-1357 · spec §2.6]` 程序化光效主题 / 托盘皮肤注册表（只读数据表，0 PNG）。
import {
    DEFAULT_VFX_THEME,
    GOLD_STARDUST_FLASH_MAX_MS,
    vfxThemeById,
    type VfxTheme,
} from '../config/vfx-themes.js';
// `[WXG-T-1359 · spec §2.2]` 对局侧表现件（纯绘制，零状态）。
import {
    drawEndgameMultiGlow,
    drawInRunGuideBubble,
    drawLocateCutoutOverlay,
    drawLocateFirefly,
    drawOffscreenDirectionBadge,
} from './locate-vfx.js';

// #region entry-draw 入口渲染与入场帘幕
/** `[WXG-T-1342]` 对局页渲染选项（回放页复用同一场景，仅关掉对局专属 chrome）。 */
export interface PlayPageRenderOptions {
    readonly replayMode?: boolean;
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
    if (theme.isClassic) {
        drawGrid(builder, snap, palette, inks);
    } else {
        drawGrid(builder, snap, palette, inks, theme);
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
        drawSweep(builder, snap); // G3 道具生效扫光（§1.6.3）：叠在珠面上、面板与 HUD 之下
        if (theme.isClassic) {
            drawComboVfx(builder, snap);
        } else {
            drawComboVfx(builder, snap, theme);
        }
        drawTimeBonusFlies(builder, snap);
        if (!replayMode && (dbg & DBG_HIDE_TOPBAR) === 0) {
            drawHud(builder, snap, palette); // `[WXG-T-1086]` 常驻 UI 恒在最上层（压在盘面珠 / 特效之上）
        }
        if (!replayMode) drawCameraNavigation(builder, snap, palette, inks); // 导航钮压在最上层，不被盘面珠遮住
        if (!replayMode) drawLocateHintButton(builder, snap, palette); // `[WXG-T-1350]` 免费「寻珠指路」左胶囊（同层最上，0 文字）
        // `[WXG-T-1359 · spec §2.4]` 学徒阶开局 1.5s 轻飘暖木小标（顶栏下方，不占常驻位）。
        if (!replayMode) drawOpeningTag(builder, snap, palette);
        // `[WXG-T-1359 · spec §2.2/§2.4]` 局内首次引导轻气泡（盘面/托盘安全区）。
        if (!replayMode && snap.activeInRunGuideId >= 0) {
            drawInRunGuideBubble(builder, snap.activeInRunGuideId, palette, snap.reduceMotion);
        }
    }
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
}
// #endregion
// #region iron-sweep-scratch 烫熨扫光顶点缓存
// ───────────── 烫熨扫光带 / 星屑顶点 scratch（WXG-T-1164）─────────────────────

/** 四角星 8 顶点 = 16 float（`number[]` 保 double 精度，`starPointsInto` 头注）。 */
const ironStarPts: number[] = new Array(16).fill(0);
// `[WXG-T-1357 · spec §2.6]` `gold-stardust` 金箔星尘 6 枚四角星顶点 scratch（模块级复用零分配）。
const goldStardustStarPts: number[] = new Array(16).fill(0);
const GOLD_STARDUST_SPARK_COUNT = 6;
const ironBandRect: number[] = new Array(8).fill(0);
const ironBandMid: number[] = new Array(20).fill(0);
const ironBandOut: number[] = new Array(20).fill(0);
// [WXG-T-1164 · T-Fix-03 / WXG-T-1353] 烫熨包络 scratch（模块级复用，⛔ 不进 drawGrid 每帧新建；
// `ironFinaleEnvelope` 无条件覆写全 9 字段 ⇒ 静态帧亦无跨帧粘连）。
const ironStateScratch: IronFinaleState = {
    active: false,
    stage: 0,
    elapsedMs: 0,
    sweepProgress: 0,
    paperAlpha: 0,
    paperDropProgress: 0,
    peelProgress: 0,
    liftScale: 1,
    sparkleProgress: 0,
};
// `[WXG-T-1285 · spec §3.5]` J1-1 冲击包络 scratch（模块级复用，⛔ 不进 drawGrid 每帧新建）；
// `impactSquashEnvelope` / `impactRingEnvelope` 每次调用全字段覆写 ⇒ 无跨帧残值（T-Fix-03 判例）。
const impactScratch: ImpactSquashState = { scaleX: 1, scaleY: 1, flashAlpha: 0 };
const impactRingScratch: ImpactRingState = { radiusRatio: 0, alpha: 0 };
// `[WXG-T-1290 · spec §3.4]` 三道具专属演出 scratch（模块级复用，⛔ 不进 drawSweep 每帧新建）。
// 烫熨包络槽 / 扫豆刷采样点 / 压框矩形 / 热波多边形（裁切前 + 裁后） / 星屑顶点。
const ironFxScratch: IronPowerupEnvelope = {
    pressScale: 1,
    frameAlpha: 0,
    fillAlpha: 0,
    waveProgress: 0,
    waveAlpha: 0,
    steamProgress: 0,
};
const brushPtScratch: { x: number; y: number } = { x: 0, y: 0 };
const cfxRect: number[] = new Array(8).fill(0);
const cfxWave: number[] = new Array(20).fill(0);
const cfxWaveClip: number[] = new Array(20).fill(0);
const cfxStar: number[] = new Array(16).fill(0);

/** 半平面 `x − y ≥ c`（`ge = false` 取 `≤`）裁剪凸多边形，写 `out` 返回顶点数（Sutherland–Hodgman）。 */
function clipXmY(src: number[], n: number, out: number[], c: number, ge: boolean): number {
    let m = 0;
    for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const ax = src[i * 2]!;
        const ay = src[i * 2 + 1]!;
        const bxp = src[j * 2]!;
        const byp = src[j * 2 + 1]!;
        const da = ax - ay - c;
        const db = bxp - byp - c;
        const ina = ge ? da >= 0 : da <= 0;
        const inb = ge ? db >= 0 : db <= 0;
        if (ina) {
            out[m * 2] = ax;
            out[m * 2 + 1] = ay;
            m++;
        }
        if (ina !== inb) {
            // 符号相异 ⇒ `da − db ≠ 0`，无除零。
            const t = da / (da - db);
            out[m * 2] = ax + (bxp - ax) * t;
            out[m * 2 + 1] = ay + (byp - ay) * t;
            m++;
        }
    }
    return m;
}

/** 盘面矩形 ∩ 45° 光带 `u ∈ [uc, uc + bandW]`（`u = x − y`）：顶点写 `ironBandOut`，返回顶点数。 */
function ironBandQuad(x0: number, y0: number, w: number, h: number, uc: number, bandW: number): number {
    const r = ironBandRect;
    r[0] = x0;
    r[1] = y0;
    r[2] = x0 + w;
    r[3] = y0;
    r[4] = x0 + w;
    r[5] = y0 + h;
    r[6] = x0;
    r[7] = y0 + h;
    const n1 = clipXmY(r, 4, ironBandMid, uc, true);
    return clipXmY(ironBandMid, n1, ironBandOut, uc + bandW, false);
}
// #endregion

// #region nav-zoom-controls 全景胶囊与缩放控件
// ───────────── 全景/返回胶囊 + 屏外方向徽章（WXG-T-1148 S3 / WXG-T-1359）────────

function drawCameraNavigation(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    palette: BeadsPalette,
    inks: BeadInks,
): void {
    if (snap.panoramaMode === 0 && !snap.offscreenArrowVisible) return;
    if (snap.panoramaMode !== 0) {
        const r = PANORAMA_RECT;
        const label = snap.panoramaMode === 2 ? '返回' : '全景';
        if (menuBitmapReady(MENU_TEXTURES.btnCancel9s)) {
            builder.blit(MENU_TEXTURES.btnCancel9s, r.x - 2, r.y - 2, r.w + 4, r.h + 4, {
                fx: nineSliceFx(48, 36),
            });
            builder.text(r.x + r.w / 2, r.y + r.h / 2 + 2, label, {
                fill: WOOD_CONTROL_INK.cancelText,
                font: UI_FONT.hudSmall,
                align: 'center',
                baseline: 'middle',
            });
        } else if (menuBitmapReady(MENU_TEXTURES.btnPaper)) {
            builder.blit(MENU_TEXTURES.btnPaper, r.x, r.y, r.w, r.h, {
                fx: nineSliceFx(24, 24),
            });
            builder.text(r.x + r.w / 2, r.y + r.h / 2, label, {
                fill: WOOD_CONTROL_INK.cancelText,
                font: UI_FONT.hudSmall,
                align: 'center',
                baseline: 'middle',
            });
        } else {
            drawButton(builder, palette, r.x, r.y, r.w, r.h, 'paper', 16, label, UI_FONT.hudSmall);
        }
    }
    if (!snap.offscreenArrowVisible) return;
    // `[WXG-T-1359 · spec §2.2]` 暖纸白圆形徽章 + 目标色圆点 + 外缘方向指针（替旧裸三角）。
    drawOffscreenDirectionBadge(
        builder,
        snap.offscreenArrowX,
        snap.offscreenArrowY,
        snap.offscreenArrowAngle,
        snap.offscreenArrowColorIdx,
        snap.ghostSymbol,
        palette,
        inks,
        snap.reduceMotion,
    );
}

/** `[WXG-T-1359 · spec §2.4]` 学徒阶开局 1.5s 轻飘暖木小标（顶栏下方，不占常驻位）。 */
function drawOpeningTag(builder: RenderModelBuilder, snap: BeadsSnapshot, palette: BeadsPalette): void {
    const p = snap.openingTagProgress;
    const text = snap.openingTagText;
    // `[WXG-T-1359 · T-Fix-05]` 非激活期 `openingTagText` 恒为 `''`；首帧 `p === 0` 也要绘。
    if (text === '') return;
    const w = Math.min(560, Math.max(220, text.length * 24 + 64));
    const h = 46;
    const x = (DESIGN_W - w) / 2;
    const drift = snap.reduceMotion ? 0 : p * 16;
    const y = PUZZLE_BAND.yMax + 12 + drift;
    const fade = snap.reduceMotion ? 1 : (p > 0.8 ? (1 - p) / 0.2 : 1);
    if (fade <= 0) return;
    builder.rect(x, y - 3, w, h, { fill: palette.shadowInk, radius: h / 2, alpha: 0.28 * fade });
    builder.rect(x, y, w, h, {
        fill: palette.woodFace,
        stroke: palette.woodEdge,
        lineWidth: 2,
        radius: h / 2,
        alpha: fade,
    });
    builder.rect(x + 16, y + h - 7, w - 32, 3, {
        fill: palette.woodSheen,
        radius: 1.5,
        alpha: 0.55 * fade,
    });
    builder.text(DESIGN_W / 2, y + h / 2 + 1, text, {
        fill: palette.woodText,
        font: UI_FONT.cell,
        align: 'center',
        baseline: 'middle',
        alpha: fade,
    });
}

/** `[WXG-T-1359 · spec §2.2]` 学徒 1 阶残局提示格四角微发光角标（D1 静态）。 */
function drawApprenticeEndgameCornerMarks(
    builder: RenderModelBuilder,
    cx: number,
    cy: number,
    cell: number,
    palette: BeadsPalette,
    pulseClock: number,
    reduceMotion: boolean,
): void {
    const breathe = reduceMotion ? 0 : Math.sin((pulseClock / 1200) * Math.PI * 2);
    const alpha = reduceMotion ? 0.65 : 0.65 + 0.2 * breathe;
    const offset = cell * 0.34;
    const r = Math.max(2, cell * 0.07);
    const ink = withAlpha(palette.hintBlue, alpha);
    builder.circle(cx - offset, cy - offset, r, { fill: ink });
    builder.circle(cx + offset, cy - offset, r, { fill: ink });
    builder.circle(cx - offset, cy + offset, r, { fill: ink });
    builder.circle(cx + offset, cy + offset, r, { fill: ink });
}

// ───────────── 棋盘缩放控件（盘面下方净空带 · `zoomControlLayout` 与命中同源）

/**
 * [1:1][适配][slider] 控件条 + 当前倍率读数。仅 PLAYING 绘制（面板期由 scrim 盖住）。
 * 整条**落在盘带下方的净空带**（零遮珠、零抢托盘，不变量钉在 `tests/tuning.test.ts`）；
 * 视觉在 88 热区内缩（72×56 胶囊 / 12px 轨道），文字 28px（§3.8 E1 下限）；knob 位置 =
 * 快照 `zoomSliderT`、倍率 = `camZoom`（均为 game 侧派生值，视图不持状态，L5）。
 */
function drawZoomControls(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    palette: BeadsPalette,
    visible: boolean,
): void {
    // `[WXG-T-462]` 控件条整条隐藏（用户裁定）；`visible` 相位腿保留（面板期 scrim 口径不动）。
    if (!visible || !ZOOM_CONTROLS_VISIBLE) return;
    const zc = zoomControlLayout();
    const midY = zc.track.y + zc.track.h / 2;
    const drawBtn = (r: { x: number; y: number; w: number; h: number }, label: string): void => {
        const vw = 72;
        const vh = 56;
        builder.rect(r.x + (r.w - vw) / 2, r.y + (r.h - vh) / 2, vw, vh, {
            // [WXG-T-268 P-1] 缩放钮改读纸面板族（panel/panelBorder），不再消费 slot/slotBorder
            // （risks.md P-1 跨用收编；tokens.md §1：slot 族仅托盘槽邻接，控件改纸色）。
            fill: palette.panel,
            stroke: palette.panelBorder,
            lineWidth: 2,
            radius: 16,
        });
        builder.text(r.x + r.w / 2, midY, label, {
            fill: palette.text,
            font: UI_FONT.hudSmall,
            align: 'center',
            baseline: 'middle',
        });
    };
    drawBtn(zc.reset, '1:1');
    drawBtn(zc.fit, '适配');

    // 轨道：底槽 + 已选段 + knob。
    const trackH = 12;
    builder.rect(zc.track.x, midY - trackH / 2, zc.track.w, trackH, {
        // [WXG-T-268 P-1] 滑轨轨道同批收编 → 纸面板族（注释同上）。
        fill: palette.panel,
        stroke: palette.panelBorder,
        lineWidth: 2,
        radius: trackH / 2,
    });
    const t = Math.max(0, Math.min(1, snap.zoomSliderT));
    const knobX = zc.track.x + zc.track.w * t;
    if (t > 0) {
        builder.rect(zc.track.x, midY - trackH / 2, knobX - zc.track.x, trackH, {
            fill: palette.accentPrimary,
            radius: trackH / 2,
        });
    }
    builder.circle(knobX, midY, 22, {
        fill: palette.panel,
        stroke: palette.accentPrimary,
        lineWidth: 4,
    });
    builder.text(zc.track.x + zc.track.w + 12, midY, `${snap.camZoom.toFixed(2)}×`, {
        fill: palette.text,
        font: UI_FONT.hudSmall,
        align: 'left',
        baseline: 'middle',
    });
}
// #endregion
// #region hud HUD 绘制
// ───────────────────────────────────────────────────────────────────── HUD

/**
 * 三角波呼吸：以 `clock` 为单调时基、`period` 为周期，在 `[lo, hi]` 间往返。
 * 相位起点不影响观感（连续循环），频率与幅度才是规格锁定项（hint 1.67Hz、告急 1Hz）。
 */
function breathe(clock: number, period: number, lo: number, hi: number): number {
    const p = (clock % period) / period; // 0..1
    const tri = p < 0.5 ? p * 2 : 2 - p * 2; // 0→1→0
    return lo + (hi - lo) * tri;
}

/** GAP-03/04 `hint` 呼吸 α：0.5↔1.0 @600ms；D1 减弱动效 → 静态描边（α=1）。 */
function hintAlpha(clock: number, reduce: boolean): number {
    return reduce ? 1 : breathe(clock, HINT_PULSE_MS, 0.5, 1);
}

/**
 * [2026-12-20 用户裁定] 闲置提示环（双档实现，默认 `'A'`，一键切 `'B'`）：
 * - 白衬（`palette.panel`）+ 加粗 `palette.hintBlue` 主环 + 柔和呼吸（D1 退静态）。
 * - `'B'` 档额外叠一圈单向淡出外扩脉冲框（≤3Hz，零分配）。
 */
function drawIdleHintRing(
    builder: RenderModelBuilder,
    cx: number,
    cy: number,
    size: number,
    palette: BeadsPalette,
    clock: number,
    reduce: boolean,
    tier: HintStyleTier = HINT_STYLE_TIER,
): void {
    const style = IDLE_HINT_STYLES[tier];
    const b = reduce ? style.alphaStatic : breathe(clock, style.periodMs, style.alphaMin, style.alphaMax);
    const s = size * style.sizeScale;
    drawStateRing(builder, cx, cy, s, palette.panel, style.haloAlphaScale * b, style.haloLineWidth);
    drawStateRing(builder, cx, cy, s, palette.hintBlue, b, style.mainLineWidth);
    if (style.pulseEnabled && !reduce) {
        const p = ((clock % style.pulsePeriodMs) + style.pulsePeriodMs) % style.pulsePeriodMs / style.pulsePeriodMs;
        const ease = 1 - (1 - p) * (1 - p);
        const rs = size * (1.02 + style.pulseExpand * ease);
        const ra = style.pulseAlphaMax * (1 - p);
        drawStateRing(builder, cx, cy, rs, palette.hintBlue, ra, style.pulseLineWidth);
    }
}

/**
 * [2026-12-20 用户裁定] 落子提示环（选中同色可落空格，双档实现，默认 `'A'`，一键切 `'B'`）：
 * - 柔和同色内衬填充 + 暖白外衬 + 加粗 `focusInk` 主环（浅色珠在暖纸底上清晰可辨）。
 * - `'B'` 档叠轻微外扩缩放（D1 退静态）。
 */
function drawFocusTargetRing(
    builder: RenderModelBuilder,
    cx: number,
    cy: number,
    size: number,
    focusInk: string,
    palette: BeadsPalette,
    clock: number,
    reduce: boolean,
    tier: HintStyleTier = HINT_STYLE_TIER,
): void {
    const style = FOCUS_RING_STYLES[tier];
    const a = reduce ? style.alphaStatic : breathe(clock, style.periodMs, style.alphaMin, style.alphaMax);
    const span = Math.max(0.001, style.alphaMax - style.alphaMin);
    const norm = (a - style.alphaMin) / span;
    const s = reduce
        ? size * (style.sizeScale + (style.sizePulseGain > 0 ? style.sizePulseGain * 0.67 : 0))
        : size * (style.sizeScale + style.sizePulseGain * norm);
    const fillSize = size * style.fillScale;
    const fillRadius = Math.round(fillSize * BEAD_CARD.radius);
    builder.rect(cx - fillSize / 2, cy - fillSize / 2, fillSize, fillSize, {
        fill: withAlpha(focusInk, style.fillAlpha * a),
        radius: fillRadius,
    });
    drawStateRing(builder, cx, cy, s, palette.panel, style.haloAlphaScale * a, style.haloLineWidth);
    drawStateRing(builder, cx, cy, s, focusInk, a, style.mainLineWidth);
}

/**
 * [WXG-T-1173 · spec §3.5] 闲置提示环命中判定（快照 `idleHint*` 已由投影只写**在带** pick，
 * view 无脑画环；托盘 pick 恒 `row/col = -1`、只认 `slot`）。定长 ≤ 3 线性扫，零分配。
 */
function idleRingForBoard(snap: BeadsSnapshot, row: number, col: number): boolean {
    for (let i = 0; i < snap.idleHintCount; i++) {
        if (snap.idleHintRows[i] === row && snap.idleHintCols[i] === col) return true;
    }
    return false;
}

function idleRingForTray(snap: BeadsSnapshot, slot: number): boolean {
    for (let i = 0; i < snap.idleHintCount; i++) {
        if (snap.idleHintSlots[i] === slot) return true;
    }
    return false;
}

/** GAP-10 告急 α 脉冲：0.6↔1.0 @1000ms；D1 减弱动效 → 静态红字（α=1）。 */
function dangerAlpha(clock: number, reduce: boolean): number {
    return reduce ? 1 : breathe(clock, DANGER_PULSE_MS, 0.6, 1);
}

/** [WXG-T-1146] 0 空格「挡路豆」外沿轻提示 α：同周期、波段更轻；D1 → 静态。 */
function focusBlockRingAlpha(clock: number, reduce: boolean): number {
    return reduce ? FOCUS_BLOCK_RING_ALPHA_STATIC : breathe(clock, FOCUS_RING_PERIOD_MS, FOCUS_BLOCK_RING_ALPHA_MIN, FOCUS_BLOCK_RING_ALPHA_MAX);
}

// [WXG-T-1206] 旧 `trayDotAlpha`（0.55↔0.95 @1200ms 呼吸）已删：托盘微光点反转回**常态静态**
// （`TRAY_DOT_ALPHA_STATIC` 固定档，零闪烁；告警期强化另走 `trayFullAlertProgress` 包络）。

/**
 * `wrong` danger 描边**单次脉冲** α 包络（ux-spec §5:180，WXG-T-102/BD-29）：
 * 淡入 `WRONG_FADE_IN_MS`（ease-out）→ 峰值保持 `WRONG_HOLD_MS` → 淡出
 * `WRONG_FADE_OUT_MS`（ease-in），三段合计 `WRONG_FX_MS`＝200ms。一次 fx 窗口内
 * **单峰**：α 极值点 = 1（不往复）⇒ 配合 game 侧 `WRONG_FX_RESTART_GATE_MS` 重启门，
 * 有效闪烁 ≤2 次/秒（`systems-index §3.8`）。
 *
 * `p` = `wrongProgress` 归一化进度 0..1；按**毫秒分段**（分段常量取自 `config/tuning`），
 * 纯函数、零分配（无闭包 / 无中间集合）——`buildRenderModel` 每帧可达路径。
 */
function wrongFlashAlpha(p: number): number {
    const ms = p * WRONG_FX_MS;
    if (ms <= 0) return 0;
    if (ms < WRONG_FADE_IN_MS) {
        const t = ms / WRONG_FADE_IN_MS; // 0..1
        return t * (2 - t); // ease-out（进入）
    }
    const holdEnd = WRONG_FADE_IN_MS + WRONG_HOLD_MS;
    if (ms < holdEnd) return 1; // 峰值保持
    const t = (ms - holdEnd) / WRONG_FADE_OUT_MS; // 0..1
    return t >= 1 ? 0 : 1 - t * t; // ease-in（退出）
}

/**
 * BD-10 满槽告警描边 α 呼吸：0.6↔1.0 @`TRAY_FULL_PULSE_MS`（幅度沿用告急同族，
 * 不新造第三档）；D1 减弱动效 → 退为**静态描边**（α=1，描边本身保留）。
 */
function trayFullAlpha(clock: number, reduce: boolean): number {
    return reduce ? 1 : breathe(clock, TRAY_FULL_PULSE_MS, 0.6, 1);
}

// [WXG-T-256 · 用户 2026-10-05 拍板] F8 三层背景（§1.8）与 F2/F3 拼图容器板 + 暖光 band
//（§1.7 B1–B6）**整块退役**：界面统一为单层底色（`palette.background`，由宿主铺满屏），
// 盘面直接坐在底色上 ⇒ 「珠下」不再有随 `camZoom` 重算几何的图元，S5′-3 层序冲突随之消解
//（裁定正本 = ADR-0030 §5.2 裁②′）。连带：B6 完成贴纸一并消失；`PLATE_*` / `GLOW_BAND_*` /
// `BG_DEPTH_ALPHA` / `BG_LIFT_RECT` / `BG_CORE_RECT` 与 `BG_DEPTH_HEX` / `BG_LIFT_HEX` /
// `GLOW_WARM_HEX` 同批退役（⛔ 不留空转常量）。

/** 安全区标定线已随 UI-24 搬入 `debug-layer.ts`（本文件只保留调用）。 */

// 方案 D 暖木作坊风颜色单源在 `config/wood-palette.ts` 的 `PLAY_PLAN_D_TOKENS`（与 Figma
// `770:131` / `770:309` / `777:119..121` 同源，不入主色表；色值不落视图文件的依据见该文件注）。
const PLAN_D_BRASS_RIVET = PLAY_PLAN_D_TOKENS.brassRivet;
const PLAN_D_TRAY_INNER_BG = PLAY_PLAN_D_TOKENS.trayInnerBg;
const PLAN_D_HOLLOW_STROKE = PLAY_PLAN_D_TOKENS.hollowStroke;
const PLAN_D_HOLLOW_FILL = PLAY_PLAN_D_TOKENS.hollowFill;
const PLAN_D_URGENT_WOOD_BG = PLAY_PLAN_D_TOKENS.urgentWoodBg;
const PLAN_D_URGENT_HIGHLIGHT = PLAY_PLAN_D_TOKENS.urgentHighlight;
const PLAN_D_URGENT_STROKE = PLAY_PLAN_D_TOKENS.urgentStroke;
const PLAN_D_URGENT_GLOW = PLAY_PLAN_D_TOKENS.urgentGlow;
/** 闹钟图标面（米黄实体）——⛔ 在绘制函数里写字面色。 */
const PLAN_D_CLOCK_ICON_FILL = PLAY_PLAN_D_TOKENS.clockIconFill;
/** 告急态计时读数（象牙白实体）。 */
const PLAN_D_URGENT_TIMER_TEXT = PLAY_PLAN_D_TOKENS.urgentTimerText;
/** 未解锁预览行渐变蒙版基色（深胡桃，与 `PLAN_D_TRAY_INNER_BG` 同族更深一档）。 */
const PLAN_D_PREVIEW_MASK = PLAY_PLAN_D_TOKENS.previewMask;

// 方案 D 9-slice 端帽（源图 @2x 像素口径）。
const TRAY_OUTER_SLICE = nineSliceFx(64, 64);
const TRAY_INNER_SLICE = nineSliceFx(48, 48);
const POWERUP_CARD_SLICE = nineSliceFx(56, 56);
const POWERUP_ICON_BLIT_SIZE = 68;
// 未解锁预览行自上而下的渐变蒙版（4 段横带）。模块级派生一次 ⇒ 零每帧分配；
// 色值走 `withAlpha`（本仓唯一 rgba 出口），⛔ 手拼 rgba 串。
const PREVIEW_GRADIENT_ALPHAS = [0.22, 0.36, 0.5, 0.64] as const;
/** `[WXG-T-1350 · M1]` 落座 `surface-sheen` 斜掠高光四边形 scratch（8 float，热路径零分配）。 */
const glintSheenPts: number[] = new Array(8).fill(0);
/** `[WXG-T-1350 · E1]` smart 源轻细环闪过窗（320ms，`locatePulseProgress` 归一后 ≤ 320/700）。 */
const LOCATE_SMART_RING_MS = 320;
const PREVIEW_GRADIENT_BANDS = PREVIEW_GRADIENT_ALPHAS.map((a) => withAlpha(PLAN_D_PREVIEW_MASK, a));

/** 方案 D 9-slice 实底暖木外框：渐变/双层暖木底 + 顶高光 + 深胡桃描边 + 四角固定黄铜铆钉。 */
function drawWoodFrame9s(
    builder: RenderModelBuilder,
    x: number,
    y: number,
    w: number,
    h: number,
    radius: number,
    strokeWidth: number,
    rivetSize: number,
    rivetInset: number,
    shadowAlpha: number,
): void {
    builder.rect(x, y - 3, w, h, {
        fill: withAlpha(WOOD_CONTROL_INK.btnDropShadow, shadowAlpha),
        radius,
    });
    builder.rect(x, y, w, h, {
        fill: WOOD_CONTROL_INK.confirmBg,
        stroke: WOOD_CONTROL_INK.confirmStroke,
        lineWidth: strokeWidth,
        radius,
    });
    builder.rect(x + 14, y + h - 7, Math.max(0, w - 28), 3, {
        fill: withAlpha(WOOD_CONTROL_INK.confirmHighlight, 0.55),
        radius: 1.5,
    });
    const r = rivetSize / 2;
    const cxL = x + rivetInset + r;
    const cxR = x + w - rivetInset - r;
    const cyB = y + rivetInset + r;
    const cyT = y + h - rivetInset - r;
    builder.circle(cxL, cyT, r, { fill: PLAN_D_BRASS_RIVET, stroke: WOOD_CONTROL_INK.confirmStroke, lineWidth: 1 });
    builder.circle(cxR, cyT, r, { fill: PLAN_D_BRASS_RIVET, stroke: WOOD_CONTROL_INK.confirmStroke, lineWidth: 1 });
    builder.circle(cxL, cyB, r, { fill: PLAN_D_BRASS_RIVET, stroke: WOOD_CONTROL_INK.confirmStroke, lineWidth: 1 });
    builder.circle(cxR, cyB, r, { fill: PLAN_D_BRASS_RIVET, stroke: WOOD_CONTROL_INK.confirmStroke, lineWidth: 1 });
}

/** 方案 D 镂空描边文字（无底板，奶油高光外描边 + 深胡桃暗色填充）。 */
export function drawHollowOutlinedText(
    builder: RenderModelBuilder,
    cx: number,
    cy: number,
    text: string,
    font: string,
): void {
    builder.text(cx - 2, cy, text, { fill: PLAN_D_HOLLOW_STROKE, font, align: 'center', baseline: 'middle' });
    builder.text(cx + 2, cy, text, { fill: PLAN_D_HOLLOW_STROKE, font, align: 'center', baseline: 'middle' });
    builder.text(cx, cy - 2, text, { fill: PLAN_D_HOLLOW_STROKE, font, align: 'center', baseline: 'middle' });
    builder.text(cx, cy + 2, text, { fill: PLAN_D_HOLLOW_STROKE, font, align: 'center', baseline: 'middle' });
    builder.text(cx, cy, text, {
        fill: PLAN_D_HOLLOW_FILL,
        font,
        align: 'center',
        baseline: 'middle',
        shadow: {
            color: withAlpha(WOOD_CONTROL_INK.contentTextShadow, 0.35),
            offsetX: 0,
            offsetY: -2,
            blur: 2,
        },
    });
}

/** 顶部闹钟胶囊垂直中心：小游戏真机有 safeTop/capsuleBottom 时紧贴安全区域 top 下方，静态基线回落齿轮同高。 */
export function hudTimerCy(snap: BeadsSnapshot): number {
    const gearCy = DESIGN_H + snap.hudDy - MENU_PLACEMENT.safeGap - TOUCH_MIN / 2;
    if (!(snap.safeTop > 0 || snap.capsuleBottom > 0)) return gearCy;
    const screenH = DESIGN_H + snap.hudDy + snap.capsuleBottom;
    const safeTopLimit = screenH - (snap.safeTop > 0 ? snap.safeTop : 0) - MENU_PLACEMENT.safeGap;
    return safeTopLimit - TIMER_CAPSULE.h / 2;
}

/**
 * `[WXG-T-1350 · spec §3.3]` 复建免费「寻珠指路」左胶囊：纸质底（`drawButton` 纸钮）+ 纯矢量准星
 *（1 圆 + 4 短刻度细 rect，`palette.hintBlue`，**0 文字**）。冷却期（`locateHintCooldown > 0`）图元 α 降 0.4
 *并在胶囊底部绘 3px 冷却弧条（宽 = `w × (1 − cd)`，`withAlpha(hintBlue, 0.7)`）；`reduceMotion` 零自主动画
 *（同口径）。几何与命中同源 `LOCATE_HINT_RECT`（热区 `LOCATE_HINT_HIT_RECT` 由其派生，⛔ 第二套坐标）。
 * 可见门 = 投影布尔 `showLocateHint`（仅 playing 且流改器启用；默认 `false` ⇒ 金样零漂移），另避烫熨演出期。
 */
function drawLocateHintButton(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    palette: BeadsPalette,
): void {
    if (!snap.showLocateHint) return;
    if (snap.waveProgress > 0 || snap.ironFused) return; // 烫熨演出期让位（同 drawGrid `ironOn` 门）
    const r = LOCATE_HINT_RECT;
    drawButton(builder, palette, r.x, r.y, r.w, r.h, 'paper', 16, '', UI_FONT.hudSmall);
    const cd = Math.max(0, Math.min(1, snap.locateHintCooldown));
    const a = cd > 0 ? 0.4 : 1;
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    const rad = 10;
    const g0 = rad + 3; // 刻度线内端（距圆心）
    const tick = 5; // 刻度线长
    builder.circle(cx, cy, rad, { stroke: withAlpha(palette.hintBlue, a), lineWidth: 2 });
    // 4 短刻度线（上下左右；Y 向上 ⇒ 上刻度在 +y）。细 rect 即细线，零分配。
    builder.rect(cx - 1.5, cy + g0, 3, tick, { fill: withAlpha(palette.hintBlue, a) });
    builder.rect(cx - 1.5, cy - g0 - tick, 3, tick, { fill: withAlpha(palette.hintBlue, a) });
    builder.rect(cx - g0 - tick, cy - 1.5, tick, 3, { fill: withAlpha(palette.hintBlue, a) });
    builder.rect(cx + g0, cy - 1.5, tick, 3, { fill: withAlpha(palette.hintBlue, a) });
    if (cd > 0) {
        builder.rect(r.x, r.y, r.w * (1 - cd), 3, { fill: withAlpha(palette.hintBlue, 0.7) });
    }
}

function drawHud(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    palette: BeadsPalette,
): void {
    // 左上角设置按钮与主界面位置规则一致：x = MENU_TOPBAR_X.settings + TOUCH_MIN/2 (58)，
    // 顶缘距胶囊底 MENU_PLACEMENT.safeGap (12)。
    const gearCx = MENU_TOPBAR_X.settings + TOUCH_MIN / 2;
    const gearCy = DESIGN_H + snap.hudDy - MENU_PLACEMENT.safeGap - TOUCH_MIN / 2;
    const timerCy = hudTimerCy(snap);

    // `[WXG-T-1291 · spec §3.5-1]` 飞钟到点倒计时胶囊居中弹跳：progress 为 0 / reduceMotion
    // ⇒ bs === 1，后续所有几何与旧式逐字节一致（静态 play 金样零漂移）。
    const bs = timerBounceScale(snap.timerBounceProgress, snap.reduceMotion);
    // `[WXG-T-1350 · U1]` 告急闹钟两段递进包络（!urgentVisual ⇒ 恒等 ⇒ 静态帧零漂移）：
    // 预警 1.10×/±6°、冲刺 1.14×/±10° + 数字暖红；模型无 rotate ⇒ `angleRad` 驱动指针旋转 + 胶囊轻摆。
    const m2Frozen = snap.hourglassFreezeRemainingSec > 0;
    let uScale = 1;
    let uAngle = 0;
    let uTintSprint = false;
    if (!m2Frozen && snap.urgentVisual) {
        const env = urgentClockEnvelope(snap.remaining, true, snap.urgentSprint, snap.pulseClock, snap.reduceMotion);
        uScale = env.scale;
        uAngle = env.angleRad;
        uTintSprint = env.tintSprint;
    }
    const ts = bs * uScale;
    const swayX = uAngle !== 0 ? Math.sin(uAngle) * 6 : 0;
    const capW = TIMER_CAPSULE.w * ts;
    const capH = TIMER_CAPSULE.h * ts;
    const capLeft = DESIGN_W / 2 - capW / 2 + swayX;
    const capBottom = timerCy - capH / 2;
    const capRadius = TIMER_CAPSULE.radius * ts;
    if (bs > 1) {
      const bounceT = (bs - 1) / (TIMER_BOUNCE_SCALE_MAX - 1);
      builder.rect(capLeft - 5 * bs, capBottom - 5 * bs, capW + 10 * bs, capH + 10 * bs, {
        fill: withAlpha(WOOD_CONTROL_INK.goldAccent, 0.35 * Math.min(1, bounceT)),
        radius: capRadius + 5,
        back: true,
      });
    }

    if (snap.mode === 'zen') {
        if (menuBitmapReady(MENU_TEXTURES.hudTimerWood)) {
            builder.blit(MENU_TEXTURES.hudTimerWood, capLeft, capBottom, capW, capH);
        } else {
            builder.rect(capLeft, capBottom - TIMER_CAPSULE_SHADOW_DY, capW, capH, {
                fill: withAlpha(WOOD_CONTROL_INK.btnDropShadow, 0.35),
                radius: capRadius,
            });
            builder.rect(capLeft, capBottom, capW, capH, {
                fill: WOOD_CONTROL_INK.confirmBg,
                stroke: WOOD_CONTROL_INK.confirmStroke,
                lineWidth: 2.5,
                radius: capRadius,
            });
            builder.rect(capLeft + 18 * bs, capBottom + capH - 6, capW - 36 * bs, 3, {
                fill: withAlpha(WOOD_CONTROL_INK.confirmHighlight, 0.6),
                radius: 1.5,
            });
        }
        builder.text(DESIGN_W / 2, timerCy, '禅意模式', {
            fill: WOOD_CONTROL_INK.confirmText,
            font: UI_FONT.hud,
            align: 'center',
            baseline: 'middle',
        });
    } else {
        const a = snap.urgent ? dangerAlpha(snap.pulseClock, snap.reduceMotion) : 1;
        const timerTex = snap.urgent ? MENU_TEXTURES.hudTimerUrgent : MENU_TEXTURES.hudTimerWood;
        if (snap.urgent) {
            // 告急态：外圈珊瑚红警示光晕（back: true 沉到木牌位图之下，不盖住木牌）
            builder.rect(capLeft - 5, capBottom - 5, capW + 10, capH + 10, {
                fill: withAlpha(PLAN_D_URGENT_GLOW, 0.42 * a),
                radius: capRadius + 5,
                back: true,
            });
        }
        if (menuBitmapReady(timerTex)) {
            builder.blit(timerTex, capLeft, capBottom, capW, capH);
        } else {
            if (!snap.urgent) {
                builder.rect(capLeft, capBottom - TIMER_CAPSULE_SHADOW_DY, capW, capH, {
                    fill: withAlpha(WOOD_CONTROL_INK.btnDropShadow, 0.38),
                    radius: capRadius,
                });
            }
            builder.rect(capLeft, capBottom, capW, capH, {
                fill: snap.urgent ? PLAN_D_URGENT_WOOD_BG : WOOD_CONTROL_INK.confirmBg,
                stroke: snap.urgent ? PLAN_D_URGENT_STROKE : WOOD_CONTROL_INK.confirmStroke,
                lineWidth: 2.5,
                radius: capRadius,
            });
            builder.rect(capLeft + 18 * ts, capBottom + capH - 6, capW - 36 * ts, 3, {
                fill: withAlpha(snap.urgent ? PLAN_D_URGENT_HIGHLIGHT : WOOD_CONTROL_INK.confirmHighlight, snap.urgent ? 0.65 : 0.6),
                radius: 1.5,
            });
            const rivetStroke = snap.urgent ? PLAN_D_URGENT_STROKE : WOOD_CONTROL_INK.confirmStroke;
            builder.circle(capLeft + 14 * ts, timerCy, 3.5 * ts, { fill: PLAN_D_BRASS_RIVET, stroke: rivetStroke, lineWidth: 1 });
            builder.circle(capLeft + capW - 14 * ts, timerCy, 3.5 * ts, { fill: PLAN_D_BRASS_RIVET, stroke: rivetStroke, lineWidth: 1 });
        }

        const timerColor = uTintSprint
            ? WOOD_CONTROL_INK.dangerText
            : snap.urgent
                ? PLAN_D_URGENT_TIMER_TEXT
                : WOOD_CONTROL_INK.confirmText;
        const icx = capLeft + 44 * ts;
        const iconFill = withAlpha(PLAN_D_CLOCK_ICON_FILL, a);
        const iconStroke = withAlpha(WOOD_CONTROL_INK.confirmTextShadow, a);
        const iconR = 13 * ts;
        // 时钟矢量放在独立容器内，确保容器 Graphics 排在木牌位图（BlitLayerUI）之上。
        // `[WXG-T-1350 · U1]` 告急摇晃：模型无 rotate ⇒ 指针端点绕钟心按 `uAngle` 旋转（±6°/±10°）。
        const cosA = uAngle !== 0 ? Math.cos(uAngle) : 1;
        const sinA = uAngle !== 0 ? Math.sin(uAngle) : 0;
        const minLen = iconR * 0.55;
        const hourLen = iconR * 0.42;
        builder.beginContainer('hudClock');
        builder.circle(icx, timerCy, iconR, { fill: iconFill, stroke: iconStroke, lineWidth: 2.5 });
        builder.line(icx, timerCy, icx - sinA * minLen, timerCy + cosA * minLen, iconStroke, 3);
        builder.line(icx, timerCy, icx + cosA * hourLen, timerCy + sinA * hourLen, iconStroke, 3);
        if (m2Frozen) {
            // `[WXG-T-1361 · M2 / T-Fix-01]` 冻结态移入 `hudClock` 容器内，防真机 `BlitLayerUI`（`hudTimerWood`）遮挡。
            builder.rect(capLeft, capBottom, capW, capH, {
                fill: withAlpha(PLAY_PLAN_D_TOKENS.celadonMist, 0.22),
                stroke: withAlpha(PLAY_PLAN_D_TOKENS.celadonRim, 0.55),
                lineWidth: 2,
                radius: capRadius,
            });
            if (!snap.reduceMotion) {
                const sandBaseX = capLeft + 26 * ts;
                const sandSpanY = capH - 18 * ts;
                const sandTopY = capBottom + capH - 9 * ts;
                for (let s = 0; s < 3; s++) {
                    const phase = (snap.phaseElapsed * 0.55 + s * 0.33) % 1;
                    const sx = sandBaseX + s * (capW - 52 * ts) * 0.5;
                    const sy = sandTopY - phase * sandSpanY;
                    const sAlpha = Math.sin(phase * Math.PI) * 0.85;
                    if (sAlpha > 0.05) {
                        builder.circle(sx, sy, 2.5, {
                            fill: withAlpha(PLAY_PLAN_D_TOKENS.celadonSand, sAlpha),
                        });
                    }
                }
            }
        }
        builder.endContainer();

        builder.text(DESIGN_W / 2 + swayX + 20 * ts, timerCy, formatTime(snap.remaining), {
            fill: timerColor,
            font: UI_FONT.stat,
            align: 'center',
            baseline: 'middle',
            alpha: a,
            shadow: {
                color: withAlpha(WOOD_CONTROL_INK.confirmTextShadow, 0.75),
                offsetX: 0,
                offsetY: -2,
                blur: 2,
            },
        });
    }

    // 左上角设置按钮：优先复用主界面同源圆木底 + 设置图标，缺图腿绘暖木圆底 + 齿轮
    const circleTex = MENU_TEXTURES.btnCircle;
    const iconTex = MENU_TEXTURES.iconSettings;
    if (menuBitmapReady(circleTex)) {
        const r = MENU_TOPBAR_VISUAL_D / 2;
        builder.blit(circleTex, gearCx - r, gearCy - r, MENU_TOPBAR_VISUAL_D, MENU_TOPBAR_VISUAL_D);
    } else {
        const r = MENU_TOPBAR_VISUAL_D / 2;
        builder.circle(gearCx, gearCy, r, {
            fill: WOOD_CONTROL_INK.confirmBg,
            stroke: WOOD_CONTROL_INK.confirmStroke,
            lineWidth: 2.5,
        });
    }
    if (menuBitmapReady(iconTex)) {
        const id = MENU_TOPBAR_ICON_D;
        builder.blit(iconTex, gearCx - id / 2, gearCy - id / 2, id, id);
    } else {
        drawGear(builder, gearCx, gearCy, palette);
    }

    // 闹钟面板下方镂空展示关标（`[WXG-T-1254]` 用户令）：「第X-X关 大关名 小关名」
    // （X = 大关序号 / 大关内序号；大关名 = `ARCS[].title`，投影层算好走 snapshot ⇒ 视图 ⛔ 查表）。
    // 无大关归属（dev 导入关 / 测试关）⇒ 回退全局序「第X/Y关」。
    const levelBase =
        snap.mode === 'sprint'
            ? `STAGE ${snap.stageIndex + 1}`
            : snap.mode === 'daily'
                ? '每日挑战'
                : snap.mode === 'zen'
                    ? '禅意模式'
                    : snap.arcSeq > 0
                        ? `第${snap.arcSeq}-${snap.levelInArc}关 ${snap.arcTitle}`
                        : `第${snap.levelIndex + 1}/${snap.levelCount}关`;
    // `[WXG-T-1270]` 从容一局关标后缀（仅普通关 + 从容规则进行中；真源 = `BeadsGame._calmMode`）。
    const calmSuffix = snap.mode === 'normal' && snap.calmMode ? ' · 从容一局' : '';
    const levelText = snap.levelName ? `${levelBase} ${snap.levelName}${calmSuffix}` : `${levelBase}${calmSuffix}`;
    const infoY = timerCy - TIMER_CAPSULE.h / 2 - 22;
    drawHollowOutlinedText(builder, DESIGN_W / 2, infoY, levelText, UI_FONT.levelCellName);

    // `[WXG-T-1353 · M5 / T-Fix-01]` 3px 暖木嵌金完成度进度条脱离闹钟胶囊：
    // 独立锚定关标下方（infoY - 22，基准 y=1202..1205，距关标描边底缘 1210 留 5px 净空；
    // 固定坐标不吃 U1 摇晃/缩放，距 PUZZLE_BAND.yMax=1120 余 82px，D1 / 常态静态）。
    if (snap.mode !== 'zen') {
        const m5Done = Math.min(1, Math.max(0, 1 - snap.remainingUnplaced / Math.max(1, snap.fillableTotal)));
        const m5BarX = 36;
        const m5BarW = DESIGN_W - 72;
        const m5BarY = infoY - 22;
        builder.rect(m5BarX, m5BarY, m5BarW, 3, {
            fill: withAlpha(WOOD_CONTROL_INK.confirmStroke, 0.5),
            radius: 1.5,
        });
        if (m5Done > 0) {
            builder.rect(m5BarX, m5BarY, m5BarW * m5Done, 3, {
                fill: WOOD_CONTROL_INK.goldAccent,
                radius: 1.5,
            });
        }
    }

    // Sprint-only HUD block: score + multiplier + combo
    if (snap.mode === 'sprint') {
        builder.text(DESIGN_W - 30, timerCy, `SCORE ${snap.score}`, {
            fill: WOOD_CONTROL_INK.linenText,
            font: bodyFont(snap.largeText, 'hudSmall'),
            align: 'right',
            baseline: 'middle',
        });
        if (snap.streak >= 2) {
            builder.text(DESIGN_W / 2, infoY - 30, `×${snap.multiplier}  COMBO ${snap.streak}`, {
                fill: palette.accentPrimary,
                font: UI_FONT.hud,
                align: 'center',
                baseline: 'middle',
            });
        }
    }

    // `[WXG-T-1291 · spec §3.5-2]` 暖木心流胶囊：仅普通关连击激活时滑出（锚在闹钟胶囊正下方 10px）。
    drawFlowComboCapsule(builder, snap, timerCy);

    // EP15-S2：托管徽标（`ux/bot-replay §3.4`：132×56 顶部居中、非按钮、零热区）。
    if (snap.assist === 'bot') {
        const badge = ASSIST_BADGE;
        builder.rect(badge.x, badge.bottom, badge.w, badge.h, {
            fill: palette.panel,
            stroke: palette.panelBorder,
            lineWidth: UI_CONTAINER.strokePanel,
            radius: badge.h / 2,
        });
        builder.text(badge.x + badge.w / 2, badge.bottom + badge.h / 2, '托管中', {
            fill: palette.text,
            font: bodyFont(snap.largeText, 'hudSmall'),
            align: 'center',
            baseline: 'middle',
        });
    }

    // `[WXG-T-295 续]` 安全区标定线（设置 Debug 开关）：H = 1334 基准 + 高屏增量 + 胶囊底。
    if (snap.debugGuides) {
        // `snap.capsuleBottom` 存的是**避让量**（胶囊底缘 + `SAFE_EDGE_MARGIN`）⇒ 划线回退边距，
        // 与主菜单 `drawSafeGuides` 的 `H − btTopY − SAFE_EDGE_MARGIN` 同口径。
        drawSafeGuideLines(
            builder,
            DESIGN_H + snap.hudDy + snap.capsuleBottom,
            snap.safeTop,
            Math.max(0, snap.capsuleBottom - SAFE_EDGE_MARGIN),
            snap.safeBottom,
        );
    }
}

/** `[WXG-T-1291 · spec §3.5-2]` 暖木心流胶囊几何（188×34，锚在闹钟胶囊正下方 10px 净空）。 */
const FLOW_CAPSULE_W = 188;
const FLOW_CAPSULE_H = 34;
const FLOW_CAPSULE_GAP = 10;
const FLOW_CAPSULE_BADGE_W = 54;
const FLOW_CAPSULE_BAR_H = 5;
const FLOW_CAPSULE_FONT = 'bold 18px sans-serif';
const FLOW_CAPSULE_BADGE_FONT = 'bold 17px sans-serif';
const FLOW_CAPSULE_BADGE_TEXT_X_OFFSET = 12;

/**
 * `[WXG-T-1291 · spec §3.5-2]` 暖木心流胶囊：暗胡桃木底 + 锻金描边 + 左侧倍率徽标
 * （×1.5 / ×2.5 / ×4 / ×5）+ 右侧「连击 ×N」+ 底部 5px 实时收缩熔金进度条。
 * 仅 `mode === 'normal' && flowComboTier >= 1 && flowComboWindowRatio > 0` 绘制，
 * 其余（静态默认帧 / 冲刺 / 禅意 / 每日）**零图元**；`reduceMotion` 静态无闪动。
 */
function drawFlowComboCapsule(builder: RenderModelBuilder, snap: BeadsSnapshot, timerCy: number): void {
    if (snap.mode !== 'normal' || snap.flowComboTier < 1 || snap.flowComboWindowRatio <= 0) return;
    const ratio = Math.max(0, Math.min(1, snap.flowComboWindowRatio));
    const x = DESIGN_W / 2 - FLOW_CAPSULE_W / 2;
    const y = timerCy - TIMER_CAPSULE.h / 2 - FLOW_CAPSULE_GAP - FLOW_CAPSULE_H;
    const cy = y + FLOW_CAPSULE_H / 2;
    // 暗胡桃木底 + 锻金描边（`[WXG-T-1291 · spec §3.5-8]` K-253 双腿：Lv1–Lv2 暖木 9-slice /
    // Lv3–Lv4 锻金 9-slice；缺图走程序化暗胡桃木圆角）。
    const capsuleTex = snap.flowComboTier >= 3
        ? DIALOG_CONTENT_TEXTURES.comboPlaqueGold
        : DIALOG_CONTENT_TEXTURES.comboPlaqueWood;
    if (menuBitmapReady(capsuleTex)) {
        builder.blit(capsuleTex, x, y, FLOW_CAPSULE_W, FLOW_CAPSULE_H, {
            fx: snap.flowComboTier >= 3 ? FLOW_PLAQUE_GOLD_SLICE : FLOW_PLAQUE_WOOD_SLICE,
        });
    } else {
        builder.rect(x, y, FLOW_CAPSULE_W, FLOW_CAPSULE_H, {
            fill: withAlpha(WOOD_CONTROL_INK.walnutInset, 0.94),
            stroke: WOOD_CONTROL_INK.goldAccent,
            lineWidth: 2,
            radius: FLOW_CAPSULE_H / 2,
        });
    }
    // 左侧倍率徽标（×1.5 / ×2.5 / ×4 / ×5，零字符串分配查档）。
    const badgeX = x + 7;
    const badgeY = y + (FLOW_CAPSULE_H - 22) / 2;
    builder.rect(badgeX, badgeY, FLOW_CAPSULE_BADGE_W, 22, {
        fill: WOOD_CONTROL_INK.confirmBg,
        stroke: WOOD_CONTROL_INK.amberTabBorder,
        lineWidth: 1.5,
        radius: 11,
    });
    const mult = snap.flowComboMultiplier;
    const multLabel = mult >= 5 ? '×5' : mult >= 4 ? '×4' : mult >= 2.5 ? '×2.5' : '×1.5';
    builder.text(badgeX + FLOW_CAPSULE_BADGE_W / 2, cy, multLabel, {
        fill: WOOD_CONTROL_INK.goldAccent,
        font: FLOW_CAPSULE_BADGE_FONT,
        align: 'center',
        baseline: 'middle',
    });
    // 右侧「连击 ×N」。
    builder.text(x + FLOW_CAPSULE_W - FLOW_CAPSULE_BADGE_TEXT_X_OFFSET, cy + 1, `连击 ×${snap.flowComboStreak}`, {
        fill: WOOD_CONTROL_INK.contentText,
        font: FLOW_CAPSULE_FONT,
        align: 'right',
        baseline: 'middle',
    });
    // 底部 5px 实时收缩熔金进度条（reduceMotion 静态同终值）。
    const trackW = FLOW_CAPSULE_W - 20;
    const trackX = x + 10;
    const trackY = y + 4;
    builder.rect(trackX, trackY, trackW, FLOW_CAPSULE_BAR_H, {
        fill: withAlpha(WOOD_CONTROL_INK.walnutInsetBorder, 0.45),
        radius: FLOW_CAPSULE_BAR_H / 2,
    });
    const fillW = trackW * ratio;
    if (fillW > 0) {
        builder.rect(trackX, trackY, fillW, FLOW_CAPSULE_BAR_H, {
            fill: WOOD_CONTROL_INK.goldAccent,
            radius: FLOW_CAPSULE_BAR_H / 2,
        });
    }
}

/** F7② 8 齿齿轮（accent_purple，Ø48）：hub + 均匀齿线 + 中心孔（程序化，零资产）。
 * ⚙ 导出口径（2026-10-13 顶栏实装）：主菜单左上设置钮共用本函数 ⇒ 两屏齿轮画法单源（入口语义仍不合并，§5.1b 收口 ③）。 */
export function drawGear(builder: RenderModelBuilder, cx: number, cy: number, palette: BeadsPalette): void {
    for (let i = 0; i < GEAR_TEETH; i++) {
        const deg = ((i * 360) / GEAR_TEETH + 22.5) * (Math.PI / 180); // 半齿偏移避免针朝正上
        const cos = Math.cos(deg);
        const sin = Math.sin(deg);
        builder.line(cx + GEAR_TEETH_R0 * cos, cy + GEAR_TEETH_R0 * sin, cx + GEAR_TEETH_R1 * cos, cy + GEAR_TEETH_R1 * sin, palette.accentPurple, GEAR_TEETH_W);
    }
    builder.circle(cx, cy, GEAR_HUB_R, { fill: palette.accentPurple });
    builder.circle(cx, cy, GEAR_HOLE_R, { fill: palette.panel });
}
// #endregion

// #region flying-beads 飞行珠顶层绘制
// ────────────────────────────────────────────── TODO-FLOW-04 飞行珠顶层绘制

/** 视图只缓存布局派生物（⛔ 不持游戏状态）；容量不变时复用同一对象与闭包。 */
let flightTrayRows = -1;
let flightTrayLayout = trayLayout(1);
const flightDraft: { -readonly [K in keyof FilledBeadOptions]: FilledBeadOptions[K] } = {
  targetColorIdx: 0,
  size: BEAD_CELL,
  inks: DEMO_BEAD_INKS,
  styleId: '',
  drawInset: BEAD_DRAW_INSET,
  hideHole: false,
  maskGauge: 'holed',
  dimMix: 0,
  lift: 0,
  liftX: 0,
  scale: 1,
};
const flightPopScratch: FillPopEnvelope = {
  scale: 1,
  contactAlpha: 0,
  contactWidth: 0,
  shadowAlpha: 0,
  shadowDy: 0,
};

function flightTrayLayoutFor(rows: number): typeof flightTrayLayout {
  if (rows !== flightTrayRows) {
    flightTrayRows = rows;
    flightTrayLayout = trayLayout(rows);
  }
  return flightTrayLayout;
}

function boardCenterX(snap: BeadsSnapshot, col: number): number {
  return snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * col;
}

function boardCenterY(snap: BeadsSnapshot, row: number): number {
  return snap.gridTop - snap.gridCell / 2 - snap.gridPitch * row;
}

function flightIndexForBoard(snap: BeadsSnapshot, row: number, col: number): number {
  if (snap.flightCount <= 0) return -1;
  for (let i = 0; i < FLIGHT_POOL_MAX; i++) {
    const kind = snap.flightKinds[i];
    // `[WXG-T-1162 · TODO-UX-03 H2]` 盘→托飞行 `toRow/toCol = -1`（`feedback-fx::pushBoardToTray`），
    // 本就不可能匹配有效盘格 ⇒ 显式跳过，与 `drawGrid` 循环前的落盘包围盒短路口径一致。
    if (kind === 0 || kind === FLIGHT_KIND_BOARD_TO_TRAY) continue;
    if (snap.flightToRows[i] === row && snap.flightToCols[i] === col) return i;
  }
  return -1;
}

function flightIndexForTray(snap: BeadsSnapshot, slot: number): number {
  if (snap.flightCount <= 0) return -1;
  for (let i = 0; i < FLIGHT_POOL_MAX; i++) {
    if (snap.flightKinds[i] === FLIGHT_KIND_BOARD_TO_TRAY && snap.flightSlots[i] === slot) return i;
  }
  return -1;
}

function onScreen(x: number, y: number, size: number, height: number): boolean {
  const half = size / 2;
  return x >= -half && x <= DESIGN_W + half && y >= -half && y <= height + half;
}

/**
 * [WXG-T-1149 · TODO-FLOW-04] 三路径飞行珠。只读快照推导几何；盘/托目标在飞行期由
 * `drawGrid` / `drawTray` 隐藏，到达后本函数不再画珠，目标格接 `flightPopProgress` 的 fillPop。
 * 独立容器让 tint blit 落 `BlitLayerUI`（默认通道之后）⇒ 真机上也是顶层，不靠命令序猜层序。
 *
 * `[WXG-T-1169 · 用户 2026-12-04 裁定]` 按目的地拆两路（同函数 `toTray` 过滤）：
 * - `toTray=false`（容器 `flights`，画在 `drawTray` **前**）：tray→board / board→board
 *   ⇒ 托盘面板（后画的 Graphics）恒遮住越区飞行段（真机 graphics > blit 通道序，T-1081 判例）；
 * - `toTray=true`（容器 `flightsTray`，画在 `drawTray` **后**）：board→tray ⇒ 骑在面板上落进坑。
 * `[WXG-T-1182 · P2-A]` toTray 路改为**本路有活跃珠才成对**开容器（预扫见下）⇒ 纯 tray→board
 * 帧省 2 条空容器命令；toGrid 路无容器不变。`beadCellSet` 排除与 S7 存在性断言不破坏；
 * 静态金样帧 `flightCount === 0` 早退 ⇒ `CONTAINER_EXPECT` 不变。
 */
function drawFlights(builder: RenderModelBuilder, snap: BeadsSnapshot, inks: BeadInks, toTray: boolean): void {
  if (snap.flightCount <= 0 || snap.reduceMotion) return;
  const unlockedRows = Math.ceil(snap.traySlots.length / TRAY_COLS);
  const rows = unlockedRows + (snap.trayCanExpand && trayPreviewFits(unlockedRows) ? 1 : 0);
  const lay = flightTrayLayoutFor(rows);
  const sizeSmall = snap.beadSize === BEAD_SIZE_SMALL;
  // `[WXG-T-1154 · P0-6]` 容器门不得挂 `socketTintArmActive()`（原门使 `carrier=off`
  // 矢量臂飞行珠留在 `tray` 之下被托盘遮挡）；静态金样帧 `flightCount === 0` 在上方
  // 早退 ⇒ 不产生任何 container/containerEnd 命令，`CONTAINER_EXPECT` 不变。
  // `[WXG-T-1169]` 仅 toTray 路开容器（`flightsTray`，容器子树在默认通道之后 ⇒ 真机也压过
  // 托盘面板）；toGrid 路**不开容器** ⇒ 珠 blit 走默认通道，恒被托盘面板（Graphics）遮住
  //（矢量臂 = 命令序，tint 臂 = 通道序，双臂一致）。
  // `[WXG-T-1182 · P2-A]` 开容器前预扫本路活跃珠（判定与下方循环体过滤 L770/L772 逐字
  // 同口径；标量循环 + break，零分配）；零活跃 ⇒ 整路不发任何命令（含容器对）。
  if (toTray) {
    let active = false;
    for (let i = 0; i < FLIGHT_POOL_MAX; i++) {
      if (snap.flightKinds[i] === FLIGHT_KIND_BOARD_TO_TRAY && snap.flightProgress[i]! < 1) { active = true; break; }
    }
    if (!active) return;
    builder.beginContainer('flightsTray');
  }
  flightDraft.flight = true; // 模块级共享槽，本函数唯一消费者 ⇒ 置一次即可
  for (let i = 0; i < FLIGHT_POOL_MAX; i++) {
    const kind = snap.flightKinds[i]!;
    if (kind === 0) continue; // 物理槽空洞 ≠ 活跃序列前缀
    // `[WXG-T-1169]` 目的地过滤：本函数只画本路 kind。
    if ((kind === FLIGHT_KIND_BOARD_TO_TRAY) !== toTray) continue;
    const progress = snap.flightProgress[i]!;
    if (progress >= 1) continue; // 已触底 ⇒ 目标格自己画 + fillPop
    const colorIdx = snap.flightColors[i]!;
    let fromX: number;
    let fromY: number;
    let toX: number;
    let toY: number;
    let fromSize: number;
    let toSize: number;
    // 弧线凸向（+1 = 下凸）：盘→盘两格都在珠面，下凸会把珠子压进底槽面板上方
    //（[WXG-T-1169] 后 toGrid 路虽已走面板之下通道，下凸弧仍会穿珠面自身 ⇒ 保持上凸抛物线）。
    let arcSign = 1;

    if (kind === FLIGHT_KIND_BOARD_TO_TRAY) {
      fromX = boardCenterX(snap, snap.flightFromCols[i]!);
      fromY = boardCenterY(snap, snap.flightFromRows[i]!);
      const slot = snap.flightSlots[i]!;
      toX = lay.slotCenterX(slot % TRAY_COLS);
      toY = lay.slotCenterY(Math.floor(slot / TRAY_COLS));
      fromSize = snap.gridCell;
      toSize = TRAY_SLOT;
      if (!onScreen(fromX, fromY, fromSize, builder.height)) {
        // `[BUGFIX 2026-12-05 · 用户报「移动豆子超过20颗时部分豆子直接出现在空槽」]`
        // 屏外起点 ⇒ **钳到屏幕边缘后照常飞入**（旧口径把起点钉死在目标槽 ⇒ 整段
        // 飞行期静止画在槽上，读作「没飞直接变过去」；钳边后轨迹起点可见、无窜入感）。
        const half = fromSize / 2;
        fromX = Math.min(Math.max(fromX, half), DESIGN_W - half);
        fromY = Math.min(Math.max(fromY, half), builder.height - half);
      }
    } else if (kind === FLIGHT_KIND_TRAY_TO_BOARD) {
      const slot = snap.flightSlots[i]!;
      fromX = lay.slotCenterX(slot % TRAY_COLS);
      fromY = lay.slotCenterY(Math.floor(slot / TRAY_COLS));
      toX = boardCenterX(snap, snap.flightToCols[i]!);
      toY = boardCenterY(snap, snap.flightToRows[i]!);
      fromSize = TRAY_SLOT;
      toSize = snap.gridCell;
      // 屏外目标 ⇒ 瞬落。仍发目标珠命令：相机移入后不会留下“目标被隐藏、飞行已跳过”的空洞。
      if (!onScreen(toX, toY, toSize, builder.height)) {
        flightDraft.targetColorIdx = colorIdx;
        flightDraft.size = toSize;
        flightDraft.inks = inks;
        flightDraft.styleId = snap.beadStyle;
        flightDraft.drawInset = sizeSmall ? BEAD_DRAW_INSET_SMALL : BEAD_DRAW_INSET;
        flightDraft.hideHole = sizeSmall;
        flightDraft.maskGauge = sizeSmall ? 'holeless' : 'holed';
        flightDraft.dimMix = 0;
        flightDraft.lift = 0;
        flightDraft.liftX = 0;
        flightDraft.scale = 1;
        drawFilledBead(builder, toX, toY, colorIdx, flightDraft);
        continue;
      }
    } else if (kind === FLIGHT_KIND_BOARD_TO_BOARD) {
      fromX = boardCenterX(snap, snap.flightFromCols[i]!);
      fromY = boardCenterY(snap, snap.flightFromRows[i]!);
      toX = boardCenterX(snap, snap.flightToCols[i]!);
      toY = boardCenterY(snap, snap.flightToRows[i]!);
      fromSize = snap.gridCell;
      toSize = snap.gridCell;
      arcSign = -1; // [BUGFIX] 盘→盘弧线向上凸（⛔ 下凸穿越底槽区域）
      if (!onScreen(fromX, fromY, fromSize, builder.height)) {
        // `[BUGFIX 2026-12-05]` 屏外起点同盘→托口径：钳到屏幕边缘飞入（旧 22px 头顶
        // 瞬现下落读作「直接出现在空槽」）。
        const half = fromSize / 2;
        fromX = Math.min(Math.max(fromX, half), DESIGN_W - half);
        fromY = Math.min(Math.max(fromY, half), builder.height - half);
      }
    } else {
      continue;
    }

    const eased = 1 - (1 - progress) * (1 - progress);
    const x = fromX + (toX - fromX) * eased;
    const y = fromY + (toY - fromY) * eased;
    const dx = toX - fromX;
    const dy = toY - fromY;
    const arc = Math.max(FLIGHT_ARC_MIN_PX, Math.min(FLIGHT_ARC_MAX_PX, Math.hypot(dx, dy) * FLIGHT_ARC_DIST_RATIO));
    const size = fromSize + (toSize - fromSize) * eased;
    // `[WXG-T-1285 · spec §3.5]` J4-1 高度透视缩放：只乘尺寸（`flightDraft.size`），
    // 抛物线中心 `(x, y + arcSign × sin(πp) × arc)` 逐像素不变 ⇒ 兼容既有飞行几何断言；
    // `reduceMotion` 已在函数头早退 ⇒ 包络恒 1 分支结构性不可达（防御零成本）。
    const arcS = flightArcScale(progress, snap.reduceMotion);
    flightDraft.targetColorIdx = colorIdx;
    flightDraft.size = size * arcS;
    flightDraft.inks = inks;
    flightDraft.styleId = snap.beadStyle;
    flightDraft.drawInset = sizeSmall ? BEAD_DRAW_INSET_SMALL : BEAD_DRAW_INSET;
    flightDraft.hideHole = sizeSmall;
    flightDraft.maskGauge = sizeSmall ? 'holeless' : 'holed';
    flightDraft.dimMix = 0;
    flightDraft.lift = 0;
    flightDraft.liftX = 0;
    flightDraft.scale = 1;
    // `[WXG-T-1285 · spec §3.5]` J4-1 中长距 3 节零分配微光尾迹（`drawFilledBead` 之前 ⇒
    // 主珠压尾迹之上）：`t = progress − (step + 1) × FLIGHT_TRAIL_LAG_STEP`，同式 eased 弧线
    // 回放；短距（`< FLIGHT_TRAIL_MIN_DIST_CELLS × gridCell`）零尾迹圆点。墨 = 珠色
    // `lit` 端点（⛔ 零裸 hex）；`reduceMotion` 期本函数头部已整路早退 ⇒ 条件恒可满足。
    if (Math.hypot(dx, dy) >= FLIGHT_TRAIL_MIN_DIST_CELLS * snap.gridCell) {
        const trailInk = endpointOf(inks, colorIdx).lit;
        for (let st = 0; st < FLIGHT_TRAIL_STEPS; st++) {
            const t = progress - (st + 1) * FLIGHT_TRAIL_LAG_STEP;
            if (t <= 0) continue;
            const te = 1 - (1 - t) * (1 - t);
            builder.circle(
                fromX + dx * te,
                fromY + dy * te + arcSign * Math.sin(Math.PI * t) * arc,
                size * FLIGHT_TRAIL_RADIUS_RATIOS[st]!,
                { fill: withAlpha(trailInk, FLIGHT_TRAIL_ALPHAS[st]!) },
            );
        }
    }
    drawFilledBead(builder, x, y + arcSign * Math.sin(Math.PI * progress) * arc, colorIdx, flightDraft);
  }
  if (toTray) builder.endContainer();
}
// #endregion

// #region grid 棋盘网格绘制
// ────────────────────────────────────────────────────────────────────── grid

/**
 * `[WXG-T-1350 · E3]` 折线虚线段（RenderModel 无 dash 描边 ⇒ 沿线按 4 长 / 3 隙切段发 `line`；零分配）。
 */
function drawDashedLine(
    builder: RenderModelBuilder,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    stroke: string,
    lineWidth: number,
): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (!(len > 0)) return;
    const ux = dx / len;
    const uy = dy / len;
    let t = 0;
    while (t < len) {
        const e = Math.min(len, t + 4);
        builder.line(x1 + ux * t, y1 + uy * t, x1 + ux * e, y1 + uy * e, stroke, lineWidth);
        t += 7;
    }
}

function drawGrid(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    palette: BeadsPalette,
    inks: BeadInks,
    theme: VfxTheme = DEFAULT_VFX_THEME,
): void {
    // G1 `vfx_fill_pop`（WXG-T-128）：包络槽在**循环外**建一次（整帧共用，同一时刻至多一颗珠在落座）。
    const pop: FillPopEnvelope = {
        scale: 1,
        contactAlpha: 0,
        contactWidth: 0,
        shadowAlpha: 0,
        shadowDy: 0,
    };
    // G4 `vfx_complete_wave`（WXG-T-146）：同样**循环外**建槽，逐列覆写。
    // D1（`reduceMotion`）= 整条关停（§1.6.4）：合法性 = 结算面板本身即信息通道（A6）。
    // [WXG-T-1164] 旧 G4 逐列弹跳（`waveT` / `waveWindow`）**退役**：过关窗改挂 3 段式烫熨
    // 演出（`ironFinaleEnvelope` 消费同一条 `waveProgress`，分母 = 激活窗长）；`wave` 槽保留
    // 给单色齐备提示（`cwT`）—— 与 ux-spec §5「过关庆祝」行、assets-spec §1.6.4 指针注同批。
    const wave: WaveEnvelope = { scale: 1, dy: 0, active: false };
    // `[WXG-T-1164 · TODO-AV-01]` 烫熨演出状态（循环外建槽，热路径零分配；包络每帧全字段覆写）。
    // **静态默认门**：`waveProgress === 0 && !ironFused` ⇒ `ironOn = false` ⇒ 下游全走原分支，
    // 命令流逐字节不变（封箱 / 金样红线 S4-3）。
    const ironOn = snap.waveProgress > 0 || snap.ironFused;
    const ironState = ironStateScratch;
    // 无条件调用（[T-Fix-03]）：`waveProgress ≤ 0` 分支由包络自身把全字段归零，
    // 与模块级 scratch 组合 ⇒ 静态帧零分配且无跨帧残值。
    ironFinaleEnvelope(snap.waveProgress, snap.reduceMotion, ironState);
    const boardScale = ironState.active ? ironState.liftScale : 1;
    const boardW = snap.gridPitch * (snap.gridCols - 1) + snap.gridCell;
    const boardH = snap.gridPitch * (snap.gridRows - 1) + snap.gridCell;
    const boardX0 = snap.gridLeft;
    const boardY0 = snap.gridTop - boardH;
    const boardCx = boardX0 + boardW / 2;
    const boardCy = snap.gridTop - boardH / 2;
    // [T-244 十六批] 单色齐备提示（用户令「某色全部对齐 ⇒ 该色珠子从左到右跳一次」，十七批改紧，
    // 十八批按用户裁定拆成三档表达对比）：~~**不新建曲线** —— 三档都走 `waveEnvelope` 同一条单峰包络~~
    //（[WXG-T-1211 二十一批] 改判：`pulse` 单峰另走 `colorWavePulse` 快起慢落，`jump`/G4 仍共用
    //  `waveEnvelope` 本体逐字不变，K-053 旧口径留档），只换入参 + 一个**参与集**判定（珠色 == 主角色）。
    // `jump` 复用 `waveWindowMs`（与 G4 同式），`pulse` 用定长闪窗（十九批：光带横穿）；
    // 错峰量一律 = 列号 ⇒ 「从左到右」沿用 G4 语义。
    // D1（`reduceMotion`）分档：`jump` 走位移 ⇒ 与 G4 同口径整条关停；`pulse` 只走 α ⇒
    //   **不关停**（G2′ 相 A 纯 α 通道同判例），但取消往复 ⇒ 窗口内静态亮（下方 `cwFlash`）。
    const cue = snap.colorCueMode;
    // [T-244 二十批] 乘数 = 通道全长，与 `FeedbackFx._colorWaveTotalMs()` **必须同值**（否则光带被加速或尾列扫不到）。
    const cwTotalMs = cue === 'pulse' ? COLOR_WAVE_SWEEP_MS : COLOR_WAVE_MS;
    const cwT =
        snap.colorWaveProgress > 0 && (cue === 'pulse' || !snap.reduceMotion)
            ? snap.colorWaveProgress * cwTotalMs
            : -1;
    const cwWindow = waveWindowMs(snap.gridCols, COLOR_WAVE_MS, COLOR_WAVE_COL_DELAY_MS);
    // [T-244 十九批] `pulse` 档另算错峰：光带**横穿用时与单珠闪烁窗都钉死**（= `COLOR_WAVE_TRAVEL/FLASH_MS`），
    // 错峰量按列数派生 ⇒ 扫过去的节奏不随大盘尺寸变（十七那套闪烁窗 ≫ 错峰 ⇒ 读成「一起亮」）。
    const cwFlashDelay = colorWaveColDelayMs(snap.gridCols);
    const cwColor = snap.colorWaveColorIdx;
    // G2′ `vfx_solver_restore`（WXG-T-150 / §1.6.2a）：快照只给单调标量 ⇒ 绝对毫秒
    // 由**单一真源公式** `solverSequenceMs(count)` 还原（不在本文件重列公式）。
    // ⚠️ 相 A 不受 `reduceMotion` 关停（纯 α 通道，§1.6.2a D1 行）；相 B 的曲线退化
    // 已包在 `fillPopEnvelope` 里。`solverT < 0` = 本帧无序列。
    const solverN = snap.solverCellCount;
    const solverT = solverN > 0 && snap.solverProgress > 0 ? snap.solverProgress * solverSequenceMs(solverN) : -1;
    const solverHintA = solverT > 0 ? solverHintAlpha(solverT) : 0;
    // EP11-S5 行4 右格：**豆径档只读一次**（循环外派生，⛔ 不进逐珠分支重算）。
    // 作用域 = 网格珠珠体（含已填态）+ 托盘珠（2026-11-17 起随档，见 `drawTray`）；
    // 风格 id 与内缩基准/孔开关均在本函数下发。
    const sizeSmall = snap.beadSize === BEAD_SIZE_SMALL;
    const beadDrawInset = sizeSmall ? BEAD_DRAW_INSET_SMALL : BEAD_DRAW_INSET;
    // `[WXG-T-1285 · spec §3.5]` 材质弹性档（循环外一次派生，热路径零分配）：
    // `pearl` 冲击环走 `WOOD_CONTROL_INK.goldAccent` 暖金墨，其余珠面走珠色 `lit` 端点。
    const impactRingGold = resolveBeadMaterialImpact(snap.beadStyle).ringGoldTint;
    // `[WXG-T-1350 · M1]` 落座 120ms 材质分流微光档（循环外一次派生，热路径零分配）。
    const settleGlint = resolveBeadSettleGlint(snap.beadStyle);
    // `[WXG-T-1353 · M4]` 烫豆融釉罩 α 峰值（循环外一次派生，热路径零分配）。
    const ironGlazeMax = resolveBeadIronGlazeAlpha(snap.beadStyle);
    /**
     * `[WXG-T-254 / ADR-0030 S5′-2]` **L0 底 tile** 开关（盘面族专用；托盘槽 ⛔ 不传）。
     *
     * 命中时 `drawTargetTile` 一条 blit 同时承担 B0 与格面槽 ⇒ 本格**不再**调
     * `drawEmptySocket`。档位与珠/槽**同一把尺**（`sizeSmall` ⇒ 无孔档），⛔ 不新增推导。
     * 本框在循环外建一次（旧写法每格新建两个同形字面量 ⇒ 顺手收掉）。
     */
    const tileOpts: { -readonly [K in keyof TargetTileOptions]: TargetTileOptions[K] } = { maskGauge: sizeSmall ? 'holeless' : 'holed', styleId: snap.beadStyle };
    /**
     * `[WXG-T-1162 · TODO-UX-03 H1]` **filled 珠体草稿槽**（与同函数 `tileOpts` 同作用域，
     * 循环外建一次）。旧写法每个 filled 格新建一份 `FilledBeadOptions` 字面量 ⇒ 48×48 满盘
     * 每帧至多 2,304 个对象（年轻代 churn，实测视图 GC 13~14 次/120 帧）。本槽逐格无条件覆写
     * 全部常驻字段 + 显式复位全部条件字段 ⇒ 零跨格串漏（S4 守卫），产出命令流与 Base 逐字节等价
     * （`bead-render` 对本槽字段一律值判定，`undefined` 经 `JSON.stringify` 不落键）。
     */
    const beadDraft: { -readonly [K in keyof FilledBeadOptions]: FilledBeadOptions[K] } = {
        targetColorIdx: 0,
        size: snap.gridCell,
        inks,
        styleId: snap.beadStyle,
        drawInset: beadDrawInset,
        hideHole: sizeSmall,
        maskGauge: sizeSmall ? 'holeless' : 'holed',
        dimMix: 0,
        lift: undefined,
        liftX: undefined,
        scale: undefined,
        contactAlpha: undefined,
        contactWidth: undefined,
        shadowAlpha: undefined,
        shadowDy: undefined,
        lodLayers: undefined,
        forceVector: undefined,
    };
    /**
     * [WXG-T-1146 TODO-FLOW-01 · 计划 §3.3] **Focus Dim 双向视觉桥**：选中锚的主角色派生
     * 全部在循环外算一次（L5：只读快照；循环内只覆写 `tileOpts.dimMix` 一个整型槽）。
     * 无锚 ⇒ `activeColorIdx = -1` ⇒ `dimMix = 0` 且两个环门全关 ⇒ **静态默认帧零图元漂移**
     *（封箱红线）。退让只走 tint `fx.dim` 乘暗（`WXG-T-1172`，合成结果 ×(1−dim)、形状 alpha 不动），
     *  ⛔ 不叠 `Graphics` 遮罩矩形（48×48 大盘 ~2000/帧）、⛔ 不混色进 `fx.base`（图集键数）。
     * [WXG-T-1176] **Focus Dim 已退役**（用户裁定 A）：`dimMix` 源头恒 0，乘暗腿休眠；`dimOn`/`focusInk`
     *  仍作呼吸环/挡路环门，选中强调交给环 + 抬起阴影，不再大面积明暗往返。
     */
    const activeColor = snap.activeColorIdx;
    const dimOn = activeColor > 0;
    // [WXG-T-1176] Focus Dim 退役（用户裁定 A）：抬起不再压暗邻珠，防大面积明暗闪烁；
    // dim 基建休眠保留，恢复 = 还原本行旧表达式
    // `dimOn ? FOCUS_DIM_MIX * (snap.reduceMotion ? 1 : snap.focusDimProgress) : 0`。
    const dimMix = 0;
    // 同色呼吸环 / 挡路豆轻提示的墨（主角色 `lit` 端点，循环外一次派生）。
    const focusInk = dimOn ? endpointOf(inks, activeColor).lit : '';
    const blockCueOn =
        // `[WXG-T-1154 · P1-1]` `activeColor <= 30`：越界色号 `1 << n` 回绕 ⇒ 误开挡路提示。
        // [WXG-T-1206 · spec §3.4-3] ~~`snap.traySelected >= 0 &&`~~ **单侧门已撤**（K-053 划线留档）：
        // 托盘选中与盘面选中两种形态下，0 空格时均透视占据目标格的「挡路豆」。
        dimOn && activeColor <= 30 && (snap.emptyColorMask & (1 << activeColor)) === 0;
    const blockRingA = blockCueOn ? focusBlockRingAlpha(snap.pulseClock, snap.reduceMotion) : 0;
    // [WXG-T-1173 · spec §3.5] 闲置锁存帧：蓝环与同色呼吸环不同时给（呼吸环优先）。
    const idleLatched = snap.idleHintCount > 0;
    /**
     * 抬起量的等比因子（**盘面与托盘同一式**，T-244 十三批④）⇒ 理据与负面后果见
     * `selectLiftScale` 函数注（本行不再重列，⛔ 两处各写一遍就是本批要收掉的东西）。
     */
    const liftScale = selectLiftScale(snap);
    // 组内错峰的名序基准（`boardGroupRows` 已是 game 侧消费序，锚在序首）；颗数 ≤ 1 ⇒ 0 = 无错峰。
    const groupLastRank = snap.boardGroupCount - 1;
    // `[WXG-T-1119]` 归因开关：逐帧只读快照，⛔ 不参与布局/命中。覆层关着时 `debugFlags === 0`
    // ⇒ 两个位恒 false，与旧路径逐字节等价（金样零漂移由「关覆层」前提保证）。
    const dbg = snap.debugFlags;
    const hideBoard = (dbg & DBG_HIDE_BOARD) !== 0;
    const hideBeads = (dbg & DBG_HIDE_BEADS) !== 0;
    // `[WXG-T-1106 · 用户 2026-11-27 令]`「描边应该与珠子底图整体绘制，再绘制珠槽和珠面」：
    // 盘面剪影描边画在**格循环之前**，且每次 `polygon` 打 `back: true`（底图通道）。
    // ⚠ 真机复验：`graphics` 恒在 blit 之上（珠 / 底 tile 是 tint blit）⇒ **命令先后不决定层序**，
    //   真正把描边压到珠面下面的是 `back`（宿主 `backGraphics` = 节点树最底）；
    //   位置放前只是让 canvas2d 腿 / 封箱命令序也读作「底图先画」，⛔ 别据此以为改位置能修观感。
    // [WXG-T-1164] 段3 轻抬（`boardScale > 1`）⇒ 剪影描边**不随缩放**会露出底框 ⇒ 演出抬升期跳过，
    // 落回 1.00（定型态）即恢复。静态门：`boardScale === 1` ⇒ 与旧路径逐字节等价。
    // `[WXG-T-1350 · U1 / T-Fix-01]` 告急宽光晕必须**先于 `drawBoardOutline` 与珠体命令**发出，
    // 且 `drawBoardRimHalo` 为纯描边（无 fill）：`Canvas2DRenderer` 按命令线性序绘制、不按 `back` 重排，
    // 后发或带 fill 会把珊瑚红填色盖在珠面之上（一轮盲审 P0）。`back: true` 守 Cocos 真机层序；
    // 门控与 `drawComboVfx` 共用盘缘优先级与呼吸 α 公式（放大态 U 型框另在 `drawComboVfx` 绘）。
    // [WXG-T-1353 · M4] 拍 4 轻抬（`boardScale > 1`）⇒ 暖棕投影 + 剪影描边同缩放（零闪烁脱节）。
    if (!hideBoard) {
        const m2RimOn = snap.hourglassFreezeRemainingSec > 0;
        if (boardScale <= 1 && snap.panoramaMode === 0) {
            if (m2RimOn) {
                drawBoardRimHalo(builder, snap, PLAY_PLAN_D_TOKENS.celadonRim, 4, 8, celadonRimAlpha(snap));
            } else if (snap.urgentVisual) {
                drawBoardRimHalo(builder, snap, PLAN_D_URGENT_GLOW, 6, 18, urgentRimAlpha(snap));
            }
        }
        if (ironState.active && ironState.stage === 4 && !snap.reduceMotion && boardScale > 1) {
            const liftShadowW = boardW * boardScale;
            const liftShadowH = boardH * boardScale;
            const liftOffset = (boardScale - 1) * 120;
            builder.rect(boardCx - liftShadowW / 2 + liftOffset * 0.35, boardCy - liftShadowH / 2 - liftOffset, liftShadowW, liftShadowH, {
                fill: withAlpha(palette.shadowInk, 0.14),
                radius: 8,
                back: true,
            });
        }
        drawBoardOutline(builder, snap, palette.shadowInk, boardScale);
    }
    /**
     * `[WXG-T-1162 · TODO-UX-03 H2]` **落盘飞行包围盒短路**：旧写法每个 filled 格调一次
     * `flightIndexForBoard`（内部线性扫满 32 槽）⇒ 48×48 满盘 × 32 = 每帧至多 73,728 次数组读，
     * 即便 32 槽全是盘→托（目标不在盘面）也逐格全扫。本段仅在 `flightCount > 0` 时**一次**扫
     * 32 槽（至多 32 次整数读），统计**落盘飞行**（`kind !== 0 && kind !== BOARD_TO_TRAY &&
     * toRow >= 0 && toCol >= 0`）的数量与目标行列包围盒 ⇒ 循环内先做 4 次标量比较再短路。
     * 全为栈上标量（零分配），数学语义与全扫 100% 等价（`flightIndexForBoard` 同步过滤
     * `BOARD_TO_TRAY`，其 `toRow < 0` 本就不可能匹配有效盘格）。
     */
    let boardFlightCount = 0;
    let bfMinR = 0;
    let bfMaxR = -1;
    let bfMinC = 0;
    let bfMaxC = -1;
    if (snap.flightCount > 0) {
        for (let k = 0; k < FLIGHT_POOL_MAX; k++) {
            const kind = snap.flightKinds[k]!;
            if (kind === 0 || kind === FLIGHT_KIND_BOARD_TO_TRAY) continue;
            const tr = snap.flightToRows[k]!;
            const tc = snap.flightToCols[k]!;
            if (tr < 0 || tc < 0) continue;
            boardFlightCount++;
            if (tr < bfMinR || boardFlightCount === 1) bfMinR = tr;
            if (tr > bfMaxR) bfMaxR = tr;
            if (tc < bfMinC || boardFlightCount === 1) bfMinC = tc;
            if (tc > bfMaxC) bfMaxC = tc;
        }
    }
    // `[WXG-T-1359 · spec §2.2]` 残局多点提示（idleHintCount > 1）：珠面之前（back: true）柔和暖纸亮晕。
    if (snap.idleHintCount > 1) {
        for (let h = 0; h < snap.idleHintCount; h++) {
            if (snap.idleHintSlots[h]! >= 0) continue;
            const hr = snap.idleHintRows[h]!;
            const hc = snap.idleHintCols[h]!;
            if (hr < 0 || hc < 0) continue;
            const gx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * hc;
            const gy = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * hr;
            drawEndgameMultiGlow(builder, gx, gy, snap.gridCell, palette, snap.pulseClock, snap.reduceMotion);
        }
    }
    for (let i = 0; i < snap.gridRows; i++) {
        for (let j = 0; j < snap.gridCols; j++) {
            const cell = snap.cells[i * snap.gridCols + j]!;
            if (cell.void) continue; // outside the pattern shape — background
            const cx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * j;
            const cy = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * i;
            // 格心**离屏**剔除（保留原丁-3 的性能骨架，但窗口从「盘带」换成「整屏」）：
            // [WXG-T-262 五续裁 v1.67] 用户裁定「上下不限制展示区域，只限制手势区域」⇒
            // **带内可视窗剔除退役**，溢出行照画（层序现状：盘面盖 HUD、被托盘面板盖）。
            // ADR-0015 §2.2 丁-3 的「25 < 30/94 不压 HUD/托盘」承重核算随之作废——被替代的
            // 是它的**动机**（免掉带裁剪），判据仍守「格心」⛔ 不得改格缘。
            // 手势区不变：带外屏位属 HUD/托盘路由区，点不中（input-control §2.1 带级次序）。
            // 恒等档所有格心都在屏内 ⇒ 零剔除，封箱快照逐位仍不变。
            if (
                cy < -snap.gridCell ||
                cy > builder.height + snap.gridCell ||
                cx < -snap.gridPitch ||
                cx > DESIGN_W + snap.gridPitch
            ) {
                continue;
            }

            // GAP-04 `wrong` 态：被拒格整层水平抖动（±px，200ms 内摆 2 次）。
            const isWrong = i === snap.wrongRow && j === snap.wrongCol && snap.wrongProgress > 0;
            // D1 减弱动效：错误抖动 → 位移归零，红描边改静态画出（见下方 flash）。
            const dx =
                isWrong && !snap.reduceMotion
                    ? WRONG_SHAKE_PX * Math.sin(snap.wrongProgress * Math.PI * 4)
                    : 0;
            const bx = cx + dx;
            // [WXG-T-1173 · spec §3.5] 本格是否为已锁存闲置组代表珠（投影只写在带 pick）。
            const idleBoard = idleLatched && idleRingForBoard(snap, i, j);

            if (cell.state === 'locked') {
                // Locked bead: flat locked fill + 45° hatch (§1.2) — no highlight, no symbol.
                // G7 轻压（WXG-T-152 / §1.6.7）：locked 无垫 ⇒ scale 走 `size` 形参即安全通道
                //（只缩不胀 ⇒ 零重叠）；D1 退为 1px `slot_border` 静态环（game 侧 120ms 清）。
                const deniedP = deniedProgressAt(snap, i, j);
                // `[WXG-T-1119]` 锁珠同样是珠体 ⇒ 隐珠一并跳过；反馈环保留（属语义层，不属 blit 负载）。
                if (!hideBeads) {
                    drawLockedBead(
                        builder,
                        bx,
                        cy,
                        palette,
                        deniedP > 0 && !snap.reduceMotion ? snap.gridCell * deniedPressScale(deniedP) : snap.gridCell,
                    );
                }
                if (deniedP > 0 && snap.reduceMotion) {
                    drawStateRing(builder, bx, cy, snap.gridCell, palette.slotBorder, 1, DENIED_RING_LINEWIDTH);
                }
                continue;
            }

            if (cell.state === 'empty') {
                // B0 连续目标色底图（v1.5-r8）：与 filled 分支同一块 `edge` 图元 ⇒ 有豆/无豆一张图。
                // 边长传 `snap.gridPitch` = 缩放后的实际格距（ADR-0020 附录 A 甲案 / WXG-T-206）。
                // [WXG-T-242 · 2026-10-04 美术裁定（art-director review）] B0 底图用 **`cx` 不吃 `dx`**。
                //
                // 病灶（**可算的几何缺陷**，非主观观感）：`drawTargetTile` 的边长 = `gridPitch` = 32
                // （`bead-render` 再外扩 `TILE_BLEED 0.5` ⇒ 半宽 **16.5**），而相邻格心距恰为 32
                // ⇒ B0 是**设计上无缝相接的连续马赛克**。抖 ±3 时：坑心左移 3 ⇒ 该格右沿 `32i+13.5`
                // 而右邻左沿 `32i+15.5` ⇒ **露 2px 白缝**（缝底是白板）；`sin` 一个周期各露一次
                // ⇒ 200ms 内 2 周期共 **4 次 2px 亮缝开关**。⚠ `TILE_BLEED` 的全部意义就是盖 1px AA 缝，
                // 2px 已超出它的余量 ⇒ 玩家读作「**地皮在抖**」而非「这一格被拒」。
                //
                // 裁定：**位移属于格内对象（坑 + 红环 + 文字），不属于跨格连续层（B0）**。
                // 验算：坑外沿半宽 13 ⇒ 坑心 +3 ⇒ 右沿 16 < 16.5 ✓（用尽 0.5px 重叠余量、绝不越入邻格）。
                // ⛔ **封箱零影响**：静息态 `wrongProgress = 0` ⇒ `isWrong = false` ⇒ `dx = 0` ⇒ `bx ≡ cx`
                //   ⇒ fixture 逐字节不变，无需重录 / 归因复评。
                // ⚠ 1043 的 filled 分支同样用 `bx`，**但不改** —— wrong 只在 `state === 'empty'` 可达
                //   （`placement.ts` 的 `mismatch` 判例 + 红环只画在 empty 分支）⇒ 那里 `dx` 恒 0。
                // [WXG-T-254] **wrong 抖动的本格不合并**：坑已住在底图里 ⇒ 吃不到 `dx` 就丢了这个部件。
                // 合并后若把 tile 也推到 `bx`，就是 T-242 要修的「地皮在抖」（露 2px 白缝）⇒
                // 该格（同屏最多 1 格、≤200ms）退回两条的旧路径，其余格照旧一条。
                tileOpts.dimMix = dimMix > 0 && cell.colorIdx !== activeColor ? dimMix : 0;
                const tileMerged = hideBoard ? false : drawTargetTile(
                    builder, cx, cy, cell.colorIdx, inks, snap.gridPitch, isWrong ? undefined : tileOpts,
                );
                // 空格 = 在这张底图上**挖洞**（pit 内缩 + 暗缘 + 下受光）；自带的亮 `base` 外块
                // 由 `tilePainted = true` 跳过。旧注释里的“E4 幽灵符号”已随 WXG-T-130 降档移除。
                // 坑外廓按「同格有豆时的珠体绘制边长」退一圈（用户裁定：坑恒小于珠、有豆时看不到坑）
                // ⇒ 珠体内缩基准与 `drawFilledBead` 同一把尺（满豆 / 小豆档共用 `beadDrawInset`）。
                // `[WXG-T-226 EP12-S4]` tint 臂档位驱动：与 `beadDrawInset` **同一把尺**
                // （`sizeSmall` ⇒ 无孔档），⛔ 不新增推导。托盘槽（`TRAY_SLOT`）**恒矢量**（§3.6）。
                // ⛔ `styleId` 必须与 `drawFilledBead` 同源（`snap.beadStyle`）：不传 ⇒ 恒用
                // `DEFAULT_BEAD_STYLE_ID` 的 mask，而**珠**用的是当前风格 ⇒ 换风格时「珠是新风格、槽是默认风格」
                // ⇒ 又一次「有珠 / 无珠不是一张图」。默认档下两者同值 ⇒ 本条对封箱**零影响**（可证）。
                if (!hideBoard && !tileMerged) {
                    drawEmptySocket(builder, bx, cy, palette, snap.gridCell, cell.colorIdx, inks, true, beadDrawInset, tileOpts);
                }
                // [WXG-T-434] E4 幽灵符号（设置开关 `snap.ghostSymbol`，默认关）。
                // ⛔ 必须挂在 `tileMerged` **之外**：tint 臂合并 B0 时整条 `drawEmptySocket`
                // 都不调用，挂进去会让「开 tint ⇒ 开关失效」。画在坑底中心、α 0.32。
                if (snap.ghostSymbol) {
                    drawGhostSymbol(builder, bx, cy, snap.gridCell, cell.colorIdx, inks);
                }
                // GAP-03/04 引导：单一目标格 `hint` 蓝描边呼吸（叠加优先级：外描边 > E2 > E1）。
                // 载体④（ux-spec v1.30）同一通道：满槽色拒时投影把 hint 指回可直填格，
                // 故⛔ 不门 `snap.onboarding`（无提示时 `hintRow = -1`，坐标从不为负 ⇒ 天然不命中）。
                // [WXG-T-1173 · spec §3.5] 该格若会画同色呼吸环（已选中且目标色 = 主角色）⇒ 跳过蓝环；
                // 门只取 `dimOn && cell.colorIdx === activeColor`（= 下方呼吸环的成立条件）：
                // 闲置锁存与选中互斥（选中即清锁存），叠上 `idleLatched` 会成死代码（T-Fix-01）。
                // 闲置静止环另走 `idleHint*` 通道（见下方 `idleBoard`）。
                // [WXG-T-1153 划线] 旧 Step 2 外扩脉冲示意环 `drawOnboardingTapRipple` 已删，呼吸蓝环保留。
                if (
                    i === snap.hintRow && j === snap.hintCol &&
                    !(dimOn && cell.colorIdx === activeColor)
                ) {
                    drawStateRing(builder, bx, cy, snap.gridCell, palette.hintBlue, hintAlpha(snap.pulseClock, snap.reduceMotion));
                }
                // [WXG-T-1146 §3.3] 选中锚同色的可填空格呼吸环（[2026-12-20] 双档 A/B 增强）；
                // 与 `hint` 蓝环**并行不互掉**（前者说「能落」，后者说「先落这」）；无选中不画。
                if (dimOn && cell.colorIdx === activeColor) {
                    drawFocusTargetRing(builder, bx, cy, snap.gridCell, focusInk, palette, snap.pulseClock, snap.reduceMotion, snap.hintStyleTier);
                }
                // [WXG-T-1173 · spec §3.5] 闲置代表珠 = 空格（边缘情形）⇒ 同画闲置提示环（[2026-12-20] 双档 A/B）。
                if (idleBoard) {
                    drawIdleHintRing(builder, bx, cy, snap.gridCell, palette, snap.pulseClock, snap.reduceMotion, snap.hintStyleTier);
                }
                // GAP-04 `wrong`：danger 描边**单次脉冲**（与抖动同格同帧，WXG-T-102/BD-29）。
                if (isWrong) {
                    // D1 减弱动效：单次脉冲 → 静态红描边（α 恒 1，**0 往复**；200ms 由 game 侧清除）。
                    const flash = snap.reduceMotion ? 1 : wrongFlashAlpha(snap.wrongProgress);
                    drawStateRing(builder, bx, cy, snap.gridCell, palette.danger, flash);
                }
                // BD-16（WXG-T-097）一次性轻提示：落在被点的**可落空格**格心（ux-spec §5）。
                // 只在 empty 分支画 ⇒ 天然满足 `input-control §8-5`（锁定/已填格零反馈帧）。
                if (
                    snap.tapHintText &&
                    snap.tapHintAnchor === 'cell' &&
                    i === snap.tapHintRow &&
                    j === snap.tapHintCol
                ) {
                    builder.text(bx, cy, snap.tapHintText, {
                        fill: withAlpha(palette.text, 0.9),
                        font: bodyFont(snap.largeText, 'sub'),
                        align: 'center',
                        baseline: 'middle',
                    });
                }
                continue;
            }

            // Filled bead — v1.5-r5 垫色显缝：珠色用 beadColorIdx（错位珠 ≠ 底色 ⇒
            // 「歪在垫上」可视化），垫 = colorIdx 底色（L11，WXG-T-142）。
            // G1 落座回弹（WXG-T-128）：单格、相位由 game 侧单调标量驱动（L5 ⇒ 视图不持状态）。
            //   ⛔ scale 只进珠体：`padColorIdx` 走 `outer`、**不参与 scale**（§1.6.1 层序死结论）。
            const isPop = i === snap.placeRow && j === snap.placeCol && snap.placeProgress > 0;
            // 单色 `jump` 档波浪**先算**：本列正在弹跳时让 G1 落座回弹让位 —— 两者不叠加，
            // 否则重叠窗口（≤120ms）会产出「波浪 scale + 落座 α/宽比」的错配帧。
            // [T-244 十六批] 单色提示的**参与集**：本格珠色 == 主角色才参与。
            // 珠色取法与下方 `drawFilledBead` / `drawLiftShadowOn` 逐字同参（`beadColorIdx || colorIdx`）；
            // G4 不在场时才走（game 侧已挡 `isComplete` ⇒ 两者不同帧）。
            const cwHere = cwT > 0 && (cell.beadColorIdx || cell.colorIdx) === cwColor;
            // [T-244 十八批] `pulse` 档的单峰 α（0 = 本帧不画）；`jump` 档不碰它。
            let cwFlash = 0;
            if (cwHere && cue === 'jump') {
                waveEnvelope(j, cwT, cwWindow, wave, COLOR_WAVE_COL_DELAY_MS, COLOR_WAVE_LIFT_PX);
            } else if (cwHere && cue === 'pulse') {
                // [WXG-T-1211 二十一批] 改 `colorWavePulse` **直算**（不再借 `waveEnvelope` 帧内粘槽 ⇒
                //   结构性消除旧写法「pulse 覆写 jump 槽」的串色缺口，快起慢落单峰、峰 p=0.25）。
                // 旧口径留档（K-053）：跳高参传 1 借 `out.dy` 归一 `sin(πp)`；窗口 = `COLOR_WAVE_FLASH_MS`
                //   （不走 `waveWindowMs`：其 `WAVE_WINDOW_MIN_MS = 240` 下限会把短闪窗兜回 240）。
                const tau = cwT - cwFlashDelay * j;
                cwFlash = tau > 0 && tau < COLOR_WAVE_FLASH_MS
                    ? (snap.reduceMotion ? 1 : colorWavePulse(tau / COLOR_WAVE_FLASH_MS))
                    : 0;
            }
            // ⚠ 槽是**帧内粘性**的（`wave` 每帧只建一次、逐列覆写）⇒ 不参与的格必须把 `active`
            //   排除在外，否则上一列留下的 `true` 会串到邻色珠上（实测白跳 +3dp）。
            //   G4 全场时每格都被覆写 ⇒ 旧写法从未暴露这个缺口。
            // [T-244 十八批] 旧 `pulse` 档也覆写同一个槽 ⇒ 按档收紧到 `cue === 'jump'`；
            //   [WXG-T-1211 二十一批] `pulse` 改 `colorWavePulse` 直算后**不再进本槽**（本判据只剩 `jump`）。
            const isWave = cwHere && cue === 'jump' && wave.active;
            const popActive = isPop && !isWave;
            // G2′ 相 B：本格若是落座格 ⇒ 走**逐颗队列**通道（每颗一份完整 120ms 包络、
            // 由 `SOLVER_STAGGER_MS` 错位起播），与 G1 单槽互斥（game 侧已保证不重叠）。
            const solverStep = solverLandStep(snap, i, j);
            const solverPopP = solverStep >= 0 && solverT > 0 ? solverBeadProgress(solverT, solverStep) : 0;
            // [T-244 七批] 组落座：`step` = **落珠序号** ⟹ 每颗等差错峰（80ms 预算内均分，总时长恒 200ms）。
            // 「由近及远」由 `planGroupFill` 填充序保证（被点格 + BFS）。
            // 优先级最前：组归位是本格最新事件（同帧与 G1/solver 互斥由 game 侧保证）。
            // `[WXG-T-1162 · TODO-UX-03 H2]` 包围盒短路：仅当本格落在落盘飞行目标行列包围盒内才
            // 调 `flightIndexForBoard`（否则 `-1`）⇒ 与逐格全扫 100% 等价（ux03 S2 逐条对拍钉死）。
            const flightIdx =
                boardFlightCount > 0 && i >= bfMinR && i <= bfMaxR && j >= bfMinC && j <= bfMaxC
                    ? flightIndexForBoard(snap, i, j)
                    : -1;
            const flightOwnsTarget = flightIdx >= 0;
            const flightHidden = flightOwnsTarget && snap.flightProgress[flightIdx]! < 1 && !snap.reduceMotion;
            const glStep = flightOwnsTarget ? -1 : groupLandStep(snap, i, j);
            // [T-244 七批] maxOrder = 末项序号（序号非递减 ⟹ 末项即最大）⟹ 错峰在 80ms 预算内等差分配
            const glMaxOrder = snap.groupLandCount > 0 ? snap.groupLandSteps[snap.groupLandCount - 1]! : 0;
            const glT = glStep >= 0 ? snap.groupLandElapsedMs - groupLandOffsetMs(glStep, glMaxOrder) : -1;
            // 环 0（= 被点格本身）**永不隐藏** ⟹ 「距离 0 = 零延迟」的正确实现（单颗放置的
            // 起播帧照常画珠 ⟹ 与原 G1 单槽同帧等价 ⟹ 封箱基准不变）。
            const glHidden = glStep > 0 && glT <= 0;
            const glPopP = glStep >= 0 && glT > 0 && glT < groupLandPerBeadMs(glMaxOrder) ? glT / groupLandPerBeadMs(glMaxOrder) : 0;
            const flightPopP = flightOwnsTarget ? snap.flightPopProgress[flightIdx]! : 0;
            const popProgress = flightPopP > 0 ? flightPopP : glPopP > 0 ? glPopP : solverPopP > 0 ? solverPopP : popActive ? snap.placeProgress : 0;
            if (popProgress > 0) fillPopEnvelope(popProgress, snap.reduceMotion, pop);
            // WXG-T-148 用户反馈 ②：board 锚珠抬起（lift 沿用托盘 selected 语义，垫不
            // 参与 lift ⇒ 珠上移露垫 = 抬起读数）；③④ 锚 = 8 邻接连通错位珠组 ⇒ 组内全格统一抬起。
            // （原反馈 ①「错位珠恒亮白环」经真机首验用户裁定移除，见 WXG-T-165。）
            let inGroup = false;
            let groupRank = 0;
            for (let k = 0; k < snap.boardGroupCount; k++) {
                if (snap.boardGroupRows[k] === i && snap.boardGroupCols[k] === j) {
                    inGroup = true;
                    groupRank = k; // 名序 = 错峰相位源（不重算 BFS）
                    break;
                }
            }
            // `[WXG-T-1162 · TODO-UX-03 H1]` 复用循环外 `beadDraft`（旧写法此处每格新建字面量）。
            // 逐格**无条件覆写全部常驻字段** + **显式复位全部条件字段为 `undefined`** ⇒ 零跨格串漏
            //（S4 守卫）。默认档（`facet-4` + `full`）下 `bead-render` 三分支均落到与改前同值路径
            // ⇒ 封箱基准逐字节不变（由 seal / ux03 测试守）。
            const draft = beadDraft;
            draft.targetColorIdx = cell.colorIdx;
            draft.size = snap.gridCell;
            draft.inks = inks;
            draft.styleId = snap.beadStyle;
            draft.drawInset = beadDrawInset;
            draft.hideHole = sizeSmall;
            draft.maskGauge = sizeSmall ? 'holeless' : 'holed';
            // [WXG-T-1146 → WXG-T-1172] 非目标**珠色**的珠体退让走 tint 臂 `fx.dim` 乘暗
            //（判定用珠色 `beadColorIdx || colorIdx`，⛔ 不是底色；矢量/烘焙臂零消费）。
            draft.dimMix = dimMix > 0 && (cell.beadColorIdx || cell.colorIdx) !== activeColor ? dimMix : 0;
            draft.lift = undefined;
            draft.liftX = undefined;
            draft.scale = undefined;
            // `[WXG-T-1285 · spec §3.5]` J1-1 非均匀缩放通道逐格显式复位（K-245 防跨格串漏）；
            // `undefined` 经值判定等效 1 ⇒ 静态帧与旧码逐字节一致。
            draft.scaleX = undefined;
            draft.scaleY = undefined;
            // [WXG-T-1177] 熔度通道逐格复位（⛔ 跨格/跨关串漏，S4-④）。
            draft.melt = undefined;
            draft.contactAlpha = undefined;
            draft.contactWidth = undefined;
            draft.shadowAlpha = undefined;
            draft.shadowDy = undefined;
            draft.lodLayers = undefined;
            draft.forceVector = undefined;
            // §5 抬起斜坡值单独存 `groupLift`：下方的分离影要用它，而 `draft.lift`
            // 随后可能被 G4 波浪覆写（同格重叠窗口 ⇒ 读 draft.lift 会让影在波峰处消失）。
            // D1(`reduceMotion`) ⇒ 直接归 1：无斜坡、无错峰、无回弹（静态到位），与其余动效同口径。
            const groupLift = inGroup
                ? SELECT_LIFT_PX *
                liftScale *
                (snap.reduceMotion
                    ? 1
                    : liftEase(liftStaggerPhase(snap.liftProgress, groupRank, groupLastRank)))
                : 0;
            if (inGroup) {
                // §5 v1.5-r16：200ms 斜坡 = ease-in-out 升 + 一次回弹（`scene-vfx::liftEase`），
                // 组内逐颗错峰（`liftStaggerPhase`，名序 = 快照里的消费序，本层不重算 BFS）。
                draft.lift = groupLift;
                // §5 斜上 15°（2026-09-27 用户拍板）：珠往左上偏，阴影自然往右下（光向一致）。
                draft.liftX = -groupLift * Math.tan((SELECT_LIFT_ANGLE * Math.PI) / 180);
                draft.shadowAlpha = SELECTED_SHADOW_ALPHA;
            }
            // `[WXG-T-1294 · spec §3.4]` 取消选中 110ms 缓落（非当前选中格，单槽匹配）：复用抬起
            // 位移/斜角/影通道，lift 已由 `FeedbackFx` 按 `(1-p)^2` 衰减；`reduceMotion` 恒 0。
            const deselectBoard =
                !inGroup &&
                snap.deselectDropKind === 1 &&
                snap.deselectDropRow === i &&
                snap.deselectDropCol === j &&
                snap.deselectDropLift > 0 &&
                !snap.reduceMotion;
            const dropLift = deselectBoard ? SELECT_LIFT_PX * liftScale * snap.deselectDropLift : 0;
            if (deselectBoard) {
                draft.lift = dropLift;
                draft.liftX = -dropLift * Math.tan((SELECT_LIFT_ANGLE * Math.PI) / 180);
                draft.shadowAlpha = SELECTED_SHADOW_ALPHA;
            }
            // G2′ 相 A：点名格在预警窗口内**仍是错位珠**（裁定「甲」⇒ 动手延后），
            // 「动手目标」标识由相 A 状态环独占（下方 drawStateRing）。
            const named = solverN > 0 && solverHintA > 0 && solverIsNamed(snap, i, j);
            // `[WXG-T-1290 · spec §3.4]` 筛豆相 A：点名珠局格 `sieveRattleOffsetX` 微晃（叠于
            // `draft.liftX`，零屏震）；`reduceMotion` / 非窗内 ⇒ 函数自身回 0 ⇒ 逐字节同静态基准。
            if (named && snap.solverPowerupKind === 'randomRestore') {
                draft.liftX = (draft.liftX ?? 0) + sieveRattleOffsetX(solverT, solverNamedIndex(snap, i, j), snap.reduceMotion);
            }
            if (popProgress > 0) {
                draft.scale = pop.scale;
                draft.contactAlpha = pop.contactAlpha;
                draft.contactWidth = pop.contactWidth;
                draft.shadowAlpha = pop.shadowAlpha;
                draft.shadowDy = pop.shadowDy;
            }
            // `[WXG-T-1285 · spec §3.5]` J1-1 触底挤压回弹（材质差异化非均匀 (scaleX, scaleY)，
            // tint 臂生效；`reduceMotion` ⇒ 包络自身归 1 零形变仅留微高光）。高光 α 暂存
            // `impactFlashA`，`drawFilledBead` 之后叠绘（`> 0.005` 才画 ⇒ 静态帧零图元）。
            let impactFlashA = 0;
            if (popProgress > 0) {
                impactSquashEnvelope(popProgress, snap.beadStyle, snap.reduceMotion, impactScratch);
                if (impactScratch.scaleX !== 1 || impactScratch.scaleY !== 1) {
                    draft.scaleX = impactScratch.scaleX;
                    draft.scaleY = impactScratch.scaleY;
                }
                impactFlashA = impactScratch.flashAlpha;
            }
            // ADR-0017 甲案 · zoom 自适应 LOD：珠屏幕径低于阈值时走降层集（game 侧已带
            // 滞回算好，视图只读）⇒ fit 档大盘每帧命令从 ~2900 降到 ~1900。
            if (snap.beadLodLayers > 0) draft.lodLayers = snap.beadLodLayers;
            // G4 波浪（逐列，错峰 20ms）：只给 **scale + dy**（`L0a/L0b` **不做 α 联动** —— §1.6.4
            // 几何行：集体波浪逐颗联动会让 CPU 与视觉都变噪，只保形变）+ 本卡降档 `lodLayers`。
            // ⛔ 垫不参与：`scale` 仅珠体、`lift` 不带动 L11（§1.6.1 层序死结论）。
            if (isWave) {
                draft.scale = wave.scale;
                draft.lift = wave.dy * liftScale; // y 轴向上 ⇒ +dy = 微抬（同走等比因子，与小档珠体不脱钩）
                draft.lodLayers = WAVE_BEAD_LOD_LAYERS; // C7 拆名：波浪降档专用名（zoom LOD = ZOOM_LOD_LAYERS）
            }
            // [T-244 修正二批] 组落座**下落位移**：走 `lift` 通道（G4 波浪同款）⟹ 与 `scale` 压下正交
            // （一颗珠同时「从上落下」+「触底压一下」）。`(1−p)²` = ease-out 落体：起步快、末段缓到位。
            // ⚠ 归一副作用（按既有先例接受）：下落中珠放大 ≤4%（`liftScaleGain`）= 空间感。
            if (glPopP > 0) draft.lift = groupLandDropDy(glPopP, GROUP_LAND_DROP_PX);
            // `[WXG-T-1290 · spec §3.4]` 筛豆相 B：落座格 `sieveHopLiftPx` 高拱跳落（叠于
            // `draft.lift`，抛物单峰）。solver 落座格与 groupLand/wave 格互斥（game 侧保证）。
            if (snap.solverPowerupKind === 'randomRestore' && solverStep >= 0 && solverPopP > 0) {
                draft.lift = (draft.lift ?? 0) + sieveHopLiftPx(solverPopP, snap.reduceMotion);
            }
            // G7 轻压（§1.6.7）：就位格。优先级 pop/wave > denied（同格重叠窗口让位；
            // 实际上就位格不会进 pop/wave，防御性排序）。scale 只进珠体 = `draft.scale`
            //（G1 同通道，⛔ 不乘 outer ⇒ L11 垫不参与，§1.6.1 层序死结论）；D1 退环无 scale。
            const deniedP = popProgress <= 0 && !isWave ? deniedProgressAt(snap, i, j) : 0;
            if (deniedP > 0 && !snap.reduceMotion) {
                const deniedS = deniedPressScale(deniedP);
                draft.scale = deniedS;
                // `[WXG-T-1285 · spec §3.5]` G7 tint 臂轻压**可见化**：生产 tint 臂不吃
                // `draft.scale`（既有口径）⇒ 非均匀通道同步缩放（矢量臂 scale 语义不变）。
                draft.scaleX = deniedS;
                draft.scaleY = deniedS;
            }
            // `[WXG-T-1285 · spec §3.5]` J1-2 邻珠 1 圈轻弹：大批末珠触底 ⇒ 车比雪夫距 1 圈
            // **已就位同色珠**单峰轻弹（错位珠 / 空格 / 落座格 / 波浪格不参与；零位移零额外图元）。
            // `[WXG-T-1286 · P2-1]` 补 `deniedP <= 0` 且仅 `rs !== 1` 才写：30ms 延迟窗内
            // `rs === 1` 会把同格 G7 轻压的 `deniedS` 覆写回 1（短暂抹平轻压）⇒ 涟漪让位。
            if (
                snap.rippleElapsedMs >= 0 &&
                !snap.reduceMotion &&
                popProgress <= 0 &&
                !isWave &&
                deniedP <= 0 &&
                cell.beadColorIdx === cell.colorIdx &&
                Math.max(Math.abs(i - snap.rippleCenterRow), Math.abs(j - snap.rippleCenterCol)) === 1
            ) {
                const rs = neighborRippleScale(snap.rippleElapsedMs, false);
                if (rs !== 1) {
                    draft.scaleX = rs;
                    draft.scaleY = rs;
                }
            }
            // `[WXG-T-1164]` 逐格融合进度（静态门 `ironOn = false` ⇒ `fuseP = 0` ⇒ 下游零分叉）。
            const fuseP = ironOn
                ? snap.ironFused
                    ? 1
                    : ironState.active
                        ? ironCellFuseProgress(i, j, snap.gridRows, snap.gridCols, ironState.elapsedMs, snap.reduceMotion)
                        : 0
                : 0;
            let sx = bx;
            let sy = cy;
            if (boardScale !== 1) {
                // 段3 轻抬：格心与珠径同绕盘面中心缩放（tint-blit 臂与矢量臂同一坐标源 ⇒ 双端一致）。
                sx = boardCx + (bx - boardCx) * boardScale;
                sy = boardCy + (cy - boardCy) * boardScale;
                draft.size = snap.gridCell * boardScale;
            }
            if (fuseP > 0) {
                // 光带前沿扫过 ⇒ 切 `holeless` mask + 孔隐 + `drawInset → 0`，边长
                // `BEAD_CELL → BEAD_PITCH + TILE_BLEED×2`（33px 闭合 2px 缝，零新贴图双端同式）。
                draft.maskGauge = 'holeless';
                draft.hideHole = true;
                // [WXG-T-1177] 连续熔度：孔渐缩走 melt 通道（fuseP=1 ⇒ ≥1 口径 = 二值孔隐，定型帧零漂移）。
                draft.melt = fuseP;
                draft.drawInset = beadDrawInset * (1 - fuseP);
                // [WXG-T-1353 · M4] 等比鼓胀：单峰 sin(π·fuseP) × gridCell × 0.10，仅 0<fuseP<1 且非 D1；fuseP=1 恒 0。
                draft.size =
                    (snap.gridCell + (snap.gridPitch + TILE_BLEED * 2 - snap.gridCell) * fuseP +
                        (fuseP < 1 && !snap.reduceMotion ? snap.gridCell * IRON_BULGE_RATIO * Math.sin(Math.PI * fuseP) : 0)) * boardScale;
            }
            const opts: FilledBeadOptions = draft;
            // B0 连续目标色底图：与 empty 分支同图元同色档 ⇒ 整片谜面一张图（v1.5-r8）。
            // ⛔ 锁格心、不吃 lift / scale / pop 包络（§1.6.1 P0 陷阱 #2）。
            // 边长同上：= 缩放后格距，与 `opts.size`（`snap.gridCell`）同尺（ADR-0020 甲案）。
            tileOpts.dimMix = dimMix > 0 && cell.colorIdx !== activeColor ? dimMix : 0;
            // [WXG-T-1164] 抬升期底 tile 中心与边长同乘 `boardScale`（与珠体同步，不露格缝）。
            const tileMergedFilled = hideBoard ? false : drawTargetTile(builder, sx, sy, cell.colorIdx, inks, snap.gridPitch * boardScale, tileOpts);
            // §5 分离影（仅选中组）：珠抬起来 ⇒ 影留在格面。默认皮肤 `facet-4` 无阴影层，
            // 本层是盘面**唯一**随高度变化的通道（= 斜俯视的立体感载体）。函数内注释含口径。
            if (groupLift > 0) {
                // [WXG-T-236 · 用户 2026-10-03 二轮反馈「槽还是看不到」] **抬起格也画坑底**。
                //
                // 之前只有 empty 分支画坑（`drawEmptySocket`），抬起格 ⇒ 坑底被珠体盖住 ⇒ 抬起后
                // **看不到槽**，用户报「格图上的槽还是看不到」。
                //
                // 复用口径（⛔ 不新造部件、不新造墨色）：
                // · `tilePainted = true` ⇒ 跳过本函数自带的亮 `base` 外块（B0 已由 `drawTargetTile` 画过）
                // · `colorIdx` 传本格目标色 ⇒ 坑底/暗缘/受光线的墨档与同色空格**同源**
                // · ⛔ **只在 `lift > 0` 时画** ⇒ 静息帧（无选中）命令流**逐字节不变**（封箱基线不受影响）
                //
                // ⚠ **D1 未核销**（`assets-spec §7.11.7`）：现有坑底套在**近白底图**上读作凹陷，落到生产 B0
                // （`endpoints.edge −0.30` 暗底）上有可能读作凸起。本批按用户要求先做**工程暂定**版，
                // 观感由用户判；美术定标仍挂 WXG-T-236 ⇒ 若读作凸起，改的是**明暗关系**而非结构。
            }
            // [WXG-T-236 八轮 · 2026-10-03 用户裁定「有珠 / 无珠的格底不是一张图 ⇒ 都按无珠的格底实现」]
            // **有珠格也画坑底**（⛔ 不再只在 `lift > 0` 时画）⇒ 与空格**同图元同色档**（`tilePainted = true`
            // 跳过自带亮底，因 B0 已由 `drawTargetTile` 铺过；`colorIdx` 传目标色 ⇒ 墨档与空格**同源**）。
            // ⛔ 绘制序不变式：**坑底 → 影 → 珠**（影夹在两者之间，见下）。
            // ⛔⛔ `maskGauge` **必须与空格分支逐字同参**（见下方空格调用）：漏传 ⇒
            // `drawEmptySocket` 的 tint 臂命中条件 `options.maskGauge !== undefined` 不成立
            // ⇒ **格面 mask 从不使用**、静默回退矢量臂 ⇒ 坑底取 `endpoints.pit`（mix(base,−0.44) = 0.56×base）
            // 而非 `grid-hole-tint-128-mask.png` 的 **0.698**（规格判据 I-5/I-6 要求 0.70）
            // ⇒ **珠孔内露出 0.56 而不是 B0 的 0.70**（实测 (120,57,80) vs (150,71,99)）
            // ⇒ 这正是「有珠 / 无珠的格底不是一张图」的**根因**：空格走 mask、有珠格走矢量。
            // [WXG-T-254] 底 tile 命中 ⇒ 槽已在图里 ⇒ 跳过本调用（⛔ 与空格分支共用 `tileOpts`，
            // 上面那段「两分支同参」的约束由同一个对象字面量结构性保证，不再靠两处抄写）。
            // [WXG-T-1164] 融合过半或整体抬升 ⇒ 珠体已盖过槽缘，跳过坑底防未融合底框露边。
            if (!hideBoard && !tileMergedFilled && !(boardScale > 1 || fuseP >= 0.5)) {
                drawEmptySocket(builder, sx, sy, palette, snap.gridCell, cell.colorIdx, inks, true, beadDrawInset, tileOpts);
            }
            // `[WXG-T-1119]` 隐珠：珠体与珠影（同一 blit 通道）一起跳过，⛔ 不动坑/环（那是盘的语义）。
            const boardLift = groupLift > 0 ? groupLift : dropLift;
            if (boardLift > 0 && !hideBeads) {
                // [WXG-T-236 定标 · 用户裁「抬起态要影」+ 选型 C-3，后续裁「影跟珠轮廓」] 珠底投影。
                // ⛔ 绘制序钉死：**坑底之后、珠之前** —— 在坑底后 ⇒ 影压在内阴影阶梯与 S4 受光亮线之上（物理正确）；
                // 在珠前 ⇒ 珠体自然遮住影的上半，只露下弧 ⇒ 读作「圆珠投在槽里」而非「半个圆饼」。
                // 半径**跟珠轮廓**、⛔ 不跟槽（推导见 `bead-render::drawLiftBeadShadow` 头注）。
                // [T-244 十二批] 口径入 `drawLiftShadowOn`（与托盘共用一处，参该函数注）。
                // [T-244 十三批 · 用户裁「托盘直接用盘面的代码复用」] 影墨由 `cell.colorIdx`（格**目标色**）
                // 改为**与下一行珠体逐字同参**（`beadColorIdx || colorIdx` = 珠色）⇒ 错位珠不再「灰珠投红影」。
                // 物理口径：影由**投出它的物体**决定，与格面要求什么色无关（托盘侧本就是这个口径）。
                drawLiftShadowOn(builder, bx, cy, cell.beadColorIdx || cell.colorIdx, inks, snap.gridCell, beadDrawInset, boardLift);
            }
            // [T-244] 组落座「出现」语义：相位未到 ⇒ 本格**不画珠**（B0/坑/状态环正常）⇒
            // 视觉 = 从被点格起逐颗浮现。数据同帧已在盘（规则读取不受表现影响）。
            const beadColor = cell.beadColorIdx || cell.colorIdx;
            if (!glHidden && !flightHidden && !hideBeads) {
                drawFilledBead(builder, sx, sy, beadColor, opts);
                // `[WXG-T-1350 · M1]` 落座 120ms 材质分流微光（1–2 图元零分配；D1 / 静态帧跳过）。
                // `hole-seal`：珠心暖白点 r 0.22→0 / α 0.75→0 急速闭合；`surface-sheen`：左上斜阳极细釉面斜掠高光 α 0.55→0。
                if (popProgress > 0 && !snap.reduceMotion) {
                    const glintT = 1 - popProgress;
                    if (settleGlint === 'hole-seal') {
                        const gr = snap.gridCell * 0.22 * glintT;
                        if (gr > 0.01) {
                            builder.circle(sx, sy, gr, { fill: withAlpha(BEAD_HIGHLIGHT_HEX, 0.75 * glintT) });
                        }
                    } else {
                        const gc = snap.gridCell;
                        glintSheenPts[0] = sx - gc * 0.34;
                        glintSheenPts[1] = sy + gc * 0.10;
                        glintSheenPts[2] = sx - gc * 0.06;
                        glintSheenPts[3] = sy + gc * 0.34;
                        glintSheenPts[4] = sx + gc * 0.02;
                        glintSheenPts[5] = sy + gc * 0.32;
                        glintSheenPts[6] = sx - gc * 0.26;
                        glintSheenPts[7] = sy + gc * 0.08;
                        builder.polygon(glintSheenPts, { fill: withAlpha(BEAD_HIGHLIGHT_HEX, 0.55 * glintT) }, 8);
                    }
                }
                // `[WXG-T-1285 · spec §3.5]` J1-1 触底暖白高光闪（单峰 0 往复；墨复用
                // `BEAD_HIGHLIGHT_HEX` 既有色档，⛔ 零裸 hex）。`<= 0.005` 不画 ⇒
                // 静态默认帧零新增图元（封箱零漂移红线）。
                if (impactFlashA > 0.005) {
                    const flashHalf = (opts.size ?? snap.gridCell) * 0.35;
                    builder.rect(sx - flashHalf, sy - flashHalf, flashHalf * 2, flashHalf * 2, {
                        fill: withAlpha(BEAD_HIGHLIGHT_HEX, impactFlashA),
                        radius: flashHalf * 0.8,
                    });
                }
                if (fuseP > 0) {
                    // `[WXG-T-1353 · M4]` 保留 `holeless` 珠面材质（严禁纯色死方块覆盖），
                    // 仅叠轻量材质分流融釉罩（facet-4/matte 0.22，光泽/器物 0.10）。
                    const glazeA = ironGlazeMax * fuseP;
                    if (glazeA > 0.005) {
                        const glazeSize = opts.size ?? (snap.gridPitch + TILE_BLEED * 2) * boardScale;
                        builder.rect(sx - glazeSize / 2, sy - glazeSize / 2, glazeSize, glazeSize, {
                            fill: withAlpha(palette.panel, glazeA),
                            radius: 0,
                        });
                    }
                }
            }
            // [WXG-T-1146 §3.3] tray 锚选中色在盘面已无可填空格 ⇒ 对占据目标色格的异色「挡路豆」
            // 给极轻外沿脉冲（搬开即露洞读数）；环在珠体之上，与状态环同层。
            if (
                blockCueOn &&
                cell.colorIdx === activeColor &&
                (cell.beadColorIdx || cell.colorIdx) !== activeColor
            ) {
                // [用户 2026-12-10 裁「挡路豆圈与可落圈同形有歧义」· 方案 1] 挡路豆改**四角折角**
                // （非闭合圈）⇒ 与「可落空格」的闭合呼吸环图形语言分开：闭合圈 = 能落，折角 = 先搬开。
                const half = snap.gridCell / 2;
                const arm = snap.gridCell * 0.28;
                const ink = withAlpha(focusInk, blockRingA);
                for (let sxn = -1; sxn <= 1; sxn += 2) {
                    for (let syn = -1; syn <= 1; syn += 2) {
                        const px = bx + sxn * half;
                        const py = cy + syn * half;
                        builder.line(px, py, px - sxn * arm, py, ink, FOCUS_RING_LINEWIDTH);
                        builder.line(px, py, px, py - syn * arm, ink, FOCUS_RING_LINEWIDTH);
                    }
                }
            }
            // [T-244 十八批] `pulse` 档只走**亮度通道** ⇒ 罩层打底光 + 锁边环给轮廓（环几何与
            // `wrong`/`named`/`denied` 同一个 `drawStateRing` ⇒ 「这格有话说」是既有语言）。
            // ⛔ 零位移零缩放 ⇒ 与落位动画结构性正交。绘制序：珠体**之上**（与其余状态环同层），⛔ 不吃 lift/scale ⇒ 锁格心。
            // [WXG-T-1211 二十一批] 墨 = 本格**目标色**的宣告墨 `cueInkOf`（齐备时恒 == 珠色；
            // 浅珠 `shadeMid` / 中暗珠 `TRAY_DOT_INK`，烘焙期派生逐帧只查表）——旧 `endpoints.lit`
            // 对浅珠近乎零对比（R1/R2），划线留档 K-053；环线宽显式 3（`COLOR_WAVE_RING_LINEWIDTH`）。
            if (cwFlash > 0) {
                const cueInk = cueInkOf(inks, cell.colorIdx);
                builder.rect(bx - snap.gridPitch / 2, cy - snap.gridPitch / 2, snap.gridPitch, snap.gridPitch, {
                    fill: withAlpha(cueInk, cwFlash * COLOR_WAVE_GLAZE_ALPHA),
                    radius: 0,
                });
                drawStateRing(builder, bx, cy, snap.gridCell, cueInk, cwFlash * COLOR_WAVE_RING_ALPHA, COLOR_WAVE_RING_LINEWIDTH);
            }
            // [T-244 十八批] `lock` 档：该色已齐 ⇒ 常驻弱环（无任何往复、无时长；齐了就一直在）。
            // [WXG-T-1211] 墨同批改 `cueInkOf`；α 0.5 与线宽默认 2 不动（常驻不能抢读感）。
            if (cue === 'lock' && ((snap.colorLockedMask >> (cell.beadColorIdx || cell.colorIdx)) & 1) !== 0) {
                drawStateRing(builder, bx, cy, snap.gridCell, cueInkOf(inks, cell.colorIdx), COLOR_WAVE_LOCK_RING_ALPHA);
            }
            // 相 A 状态环：叠在珠体之上（同 `wrong` / `hint` 判例，最顶层）。
            // 候选 I 墨 = `palette.slotBorder`（§1.6.2a）⇒ 非 danger/hint 色，不抢玩法语义。
            if (named) {
                drawStateRing(builder, bx, cy, snap.gridCell, palette.slotBorder, solverHintA);
            }
            // G7 D1 退化环：同墨同线宽（§1.6.7 候选甲：size 50、α 恒 1、0 往复）。
            if (deniedP > 0 && snap.reduceMotion) {
                drawStateRing(builder, bx, cy, snap.gridCell, palette.slotBorder, 1, DENIED_RING_LINEWIDTH);
            }
            // [WXG-T-1153 · TODO-FLOW-06] Step 0 / Step 2a 目标 = **盘面错位珠**（有珠格）：
            // `hint` 蓝环（[WXG-T-1173 划线] 外扩脉冲示意环已删，呼吸蓝环保留）。
            // ⛔ 门 `snap.onboarding` ⇒ 非引导帧零新增图元（金样默认帧逐字节不变）。
            if (snap.onboarding && i === snap.hintRow && j === snap.hintCol) {
                drawStateRing(builder, bx, cy, snap.gridCell, palette.hintBlue, hintAlpha(snap.pulseClock, snap.reduceMotion));
            }
            // [WXG-T-1173 · spec §3.5] 闲置代表珠（错位珠）：[2026-12-20] 双档 A/B 闲置提示环
            // 叠在珠体之上，与其余状态环同层；⛔ 不改 `dimMix` / `lift`。
            if (idleBoard) {
                drawIdleHintRing(builder, bx, cy, snap.gridCell, palette, snap.pulseClock, snap.reduceMotion, snap.hintStyleTier);
                // `[WXG-T-1359 · spec §2.2]` 学徒 1 阶残局提示格加绘四角微发光角标。
                if (snap.apprenticeRank === 1) {
                    drawApprenticeEndgameCornerMarks(builder, bx, cy, snap.gridCell, palette, snap.pulseClock, snap.reduceMotion);
                }
            }
        }
    }
    // `[WXG-T-1359 · spec §2.1/§2.2]` 主动寻珠 4 矩形抠窗暗罩（120–780ms；跟随相机实算 lx/ly）。
    if (
        snap.locatePulseSource === 1 &&
        snap.locatePulseRow >= 0 &&
        snap.locatePulseCol >= 0 &&
        snap.locateActiveElapsedMs >= LOCATE_ACTIVE_CUTOUT_START_MS &&
        snap.locateActiveElapsedMs < LOCATE_ACTIVE_CUTOUT_END_MS
    ) {
        const cx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * snap.locatePulseCol;
        const cy = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * snap.locatePulseRow;
        const ct =
            (snap.locateActiveElapsedMs - LOCATE_ACTIVE_CUTOUT_START_MS)
            / (LOCATE_ACTIVE_CUTOUT_END_MS - LOCATE_ACTIVE_CUTOUT_START_MS);
        const alpha = snap.reduceMotion ? 0.10 : LOCATE_CUTOUT_MAX_ALPHA * Math.sin(ct * Math.PI);
        drawLocateCutoutOverlay(builder, cx, cy, snap.gridCell, alpha, palette);
    }
    // `[WXG-T-1350 · E1–E3]` 寻珠定位脉冲（格循环**外**一次性 O(1)）：
    //  · `source=0`（旧调用不可标源）：保留旧单环行为（`WXG-T-1206` 兼容）；
    //  · `source=3`（smart）：仅 320ms 轻细环闪过（无驻留无字）；
    //  · `source=1|2`（active/idle）：E2 三层夹心收拢环 + `locateHoldProgress>0` 的 1.2s 驻留锁框 + E3 形状双编码；
    //  · 常态 `progress=0` 且 `hold=0` ⇒ 零新增图元（金样默认帧零漂移）。
    if (
        snap.locatePulseRow >= 0 &&
        snap.locatePulseCol >= 0 &&
        (snap.locatePulseProgress > 0 || snap.locateHoldProgress > 0)
    ) {
        const lx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * snap.locatePulseCol;
        const ly = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * snap.locatePulseRow;
        if (lx >= 0 && lx <= DESIGN_W && ly >= PUZZLE_BAND.yMin && ly <= PUZZLE_BAND.yMax) {
            const p = snap.locatePulseProgress;
            const source = snap.locatePulseSource;
            const kind = snap.locatePulseKind;
            const hold = snap.locateHoldProgress;
            if (source === 0) {
                if (p > 0) {
                    const pr = snap.reduceMotion
                        ? snap.gridCell * 0.58
                        : snap.gridCell * (1.15 - 0.59 * (1 - (1 - p) * (1 - p))); // ease-out 收拢（1.15 → 0.56 格）
                    const pa = snap.reduceMotion ? 0.9 : 0.9 * Math.sin(p * Math.PI); // 单峰非往复
                    builder.circle(lx, ly, pr, { stroke: withAlpha(palette.hintBlue, pa), lineWidth: 2.5 });
                }
            } else if (source === 3) {
                const smartWindow = LOCATE_SMART_RING_MS / LOCATE_PULSE_MS;
                if (p > 0 && p <= smartWindow) {
                    const sr = locatePulseScreenRadius(snap.gridCell, p);
                    const sa = snap.reduceMotion ? 0.7 : 0.7 * Math.sin((p / smartWindow) * Math.PI);
                    builder.circle(lx, ly, sr, { stroke: withAlpha(palette.hintBlue, sa), lineWidth: 1.6 });
                }
            } else {
                // E2 双钳位夹心环线宽（模块级出参 ⇒ 立即取标量）
                const sw = sandwichRingWidths(snap.gridCell);
                const haloW = sw.haloW;
                const inkW = sw.inkW;
                const mainW = sw.mainW;
                const wInk = mainW + 2 * inkW;
                const wHalo = wInk + 2 * haloW;
                const half = snap.gridCell / 2;
                const squareR = snap.gridCell * 0.18;
                if (hold <= 0 && p > 0) {
                    // E2 三层高反差夹心环：暖纸厚白衬 + 可可深墨分界 + hintBlue 主环（零新增色、禁金）
                    const r = locatePulseScreenRadius(snap.gridCell, p);
                    const pa = snap.reduceMotion ? 1 : Math.sin(p * Math.PI);
                    builder.circle(lx, ly, r, { stroke: withAlpha(palette.panel, pa), lineWidth: wHalo });
                    builder.circle(lx, ly, r, { stroke: withAlpha(palette.shadowInk, pa), lineWidth: wInk });
                    builder.circle(lx, ly, r, { stroke: withAlpha(palette.hintBlue, pa), lineWidth: mainW });
                }
                // E1 1.2s 驻留锁框（kind=1 由 E3 实线圆角框承担，避免叠画）：D1 静态双层锁框（panel 衬 + hintBlue 主）。
                if ((hold > 0 && kind !== 1) || (kind === 1 && (hold > 0 || p > 0))) {
                    const frameA = snap.reduceMotion || hold > 0 ? 1 : Math.sin(p * Math.PI);
                    builder.rect(lx - half, ly - half, snap.gridCell, snap.gridCell, {
                        stroke: withAlpha(palette.panel, frameA),
                        lineWidth: wHalo,
                        radius: squareR,
                    });
                    builder.rect(lx - half, ly - half, snap.gridCell, snap.gridCell, {
                        stroke: withAlpha(palette.shadowInk, frameA),
                        lineWidth: wInk,
                        radius: squareR,
                    });
                    builder.rect(lx - half, ly - half, snap.gridCell, snap.gridCell, {
                        stroke: withAlpha(palette.hintBlue, frameA),
                        lineWidth: mainW,
                        radius: squareR,
                    });
                }
                const E3_DENSE_LOD_CELL_PX = 14;
                const e3DenseLod = snap.gridCell < E3_DENSE_LOD_CELL_PX;
                if (kind === 1) {
                    // E3 空落点：中心钉板空心圆珠孔呼吸虚影（α 0.24↔0.42，D1 静态 0.33）+ 色盲微型符号（<14px 跳过微符号）
                    const breathe = snap.reduceMotion ? 0 : Math.sin((snap.pulseClock / DANGER_PULSE_MS) * Math.PI * 2);
                    const holeA = snap.reduceMotion ? 0.33 : 0.33 + 0.09 * breathe;
                    builder.circle(lx, ly, snap.gridCell * 0.16, {
                        stroke: withAlpha(palette.shadowInk, holeA),
                        lineWidth: inkW,
                    });
                    if (snap.ghostSymbol && !e3DenseLod) {
                        drawGhostSymbol(builder, lx, ly, snap.gridCell, snap.locatePulseColorIdx, inks);
                    }
                } else if (kind === 2) {
                    // E3 挡路豆：+2px shadowInk 深可可底衬 + 3px 目标色虚线四角折线 + 格心轻移出上折符（<14px 跳过）+ 轻字
                    const arm = snap.gridCell * 0.34;
                    const dashW = 3;
                    const backW = dashW + 2 * 2;
                    const cueInk = cueInkOf(inks, snap.locatePulseColorIdx);
                    for (let sxn = -1; sxn <= 1; sxn += 2) {
                        for (let syn = -1; syn <= 1; syn += 2) {
                            const px = lx + sxn * half;
                            const py = ly + syn * half;
                            builder.line(px, py, px - sxn * arm, py, withAlpha(palette.shadowInk, 0.9), backW);
                            builder.line(px, py, px, py - syn * arm, withAlpha(palette.shadowInk, 0.9), backW);
                            drawDashedLine(builder, px, py, px - sxn * arm, py, cueInk, dashW);
                            drawDashedLine(builder, px, py, px, py - syn * arm, cueInk, dashW);
                        }
                    }
                    // 格心轻移出上折符（^，α 0.45；<14px 密盘 LOD 跳过）
                    if (!e3DenseLod) {
                        const ch = snap.gridCell * 0.24;
                        const upInk = withAlpha(palette.panel, 0.45);
                        builder.line(lx - ch, ly - ch * 0.3, lx, ly + ch * 0.7, upInk, 2.5);
                        builder.line(lx, ly + ch * 0.7, lx + ch, ly - ch * 0.3, upInk, 2.5);
                    }
                    // 轻字「先移开露洞」（零裸 hex，走 palette 既有墨色 + shadow）
                    builder.text(lx, ly - snap.gridCell * 0.9, '先移开露洞', {
                        fill: palette.panel,
                        font: UI_FONT.hudSmall,
                        align: 'center',
                        baseline: 'middle',
                        shadow: {
                            color: withAlpha(palette.shadowInk, 0.85),
                            offsetX: 0,
                            offsetY: -2,
                            blur: 2,
                        },
                    });
                }
            }
        }
    }
    // `[WXG-T-1359 · spec §2.2]` 主动寻珠飞萤（独立时间轴 220–320ms；从起点飞向目标）。
    if (
        snap.locatePulseSource === 1 &&
        snap.locatePulseRow >= 0 &&
        snap.locatePulseCol >= 0 &&
        snap.locateActiveElapsedMs > 0
    ) {
        const fx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * snap.locatePulseCol;
        const fy = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * snap.locatePulseRow;
        drawLocateFirefly(
            builder,
            snap.locateFireflyOriginX,
            snap.locateFireflyOriginY,
            fx,
            fy,
            snap.locateActiveElapsedMs,
            palette,
            snap.reduceMotion,
        );
    }
    // `[WXG-T-1350 · E5]` 单色齐备末珠 1.4× 珠色柔光扩环（与过关烫熨互斥；静态 progress=0 零图元）。
    if (
        !ironOn &&
        snap.colorCompleteRingProgress > 0 &&
        snap.colorCompleteRingRow >= 0 &&
        snap.colorCompleteRingCol >= 0
    ) {
        const ccx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * snap.colorCompleteRingCol;
        const ccy = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * snap.colorCompleteRingRow;
        const cp = snap.colorCompleteRingProgress;
        const cr = snap.gridCell * (0.7 + 0.7 * cp); // 终值 1.4× 格径
        const ca = snap.reduceMotion ? 0.8 : 0.85 * Math.sin(cp * Math.PI);
        builder.circle(ccx, ccy, cr, {
            stroke: withAlpha(beadColorOf(inks, snap.colorCompleteRingColorIdx), ca),
            lineWidth: 3,
        });
    }
    // `[WXG-T-1353 · M4]` 四拍手作烫熨渲染：
    // 拍 1：助烫纸由左上轻落贴合 + 浅胡桃纸边折线（α: 0→0.32）；
    // 拍 2：稳态 α=0.32 助烫纸 + 三层柔边暖琥珀热浪锋线 + 盘面包围盒内 9 朵双圆柔雾热汽；
    // 拍 3：自 α=0.32 向右上卷角滑出 76px + 纸背投影 + woodSheen 斜掠高光；
    // 拍 4：描边随 boardScale 同缩放（已在格前发）+ 8 枚错峰四角星屑。
    if (ironState.active && ironState.stage === 1 && !snap.reduceMotion && ironState.paperDropProgress > 0) {
        const dropShift = (1 - ironState.paperDropProgress) * 28;
        const px1 = boardX0 - dropShift;
        const py1 = boardY0 + dropShift;
        builder.rect(px1, py1, boardW, boardH, {
            fill: withAlpha(palette.panel, ironState.paperAlpha),
            stroke: withAlpha(palette.shadowInk, 0.22 * ironState.paperDropProgress),
            lineWidth: 1.5,
            radius: 0,
        });
    }
    if (ironState.active && ironState.stage === 2 && ironState.paperAlpha > 0) {
        builder.rect(boardX0, boardY0, boardW, boardH, {
            fill: withAlpha(palette.panel, ironState.paperAlpha),
            ...(snap.reduceMotion
                ? {}
                : { stroke: withAlpha(palette.shadowInk, 0.20), lineWidth: 1.5 }),
            radius: 0,
        });
        if (!snap.reduceMotion) {
            // 三层柔边暖琥珀热浪锋线（外柔 / 中暖 / 核心高光，两刀 Sutherland–Hodgman 裁剪零越界）
            const bandW = SWEEP_WIDTHS[0] * 1.8;
            const uMin = boardX0 - (boardY0 + boardH);
            const uMax = boardX0 + boardW - boardY0;
            const uc = uMin - bandW / 2 + ironState.sweepProgress * (uMax - uMin + bandW);
            const outerN = ironBandQuad(boardX0, boardY0, boardW, boardH, uc, bandW);
            if (outerN > 2) {
                builder.polygon(ironBandOut, { fill: withAlpha(palette.woodSheen, IRON_PAPER_EDGE_ALPHA * 0.28) }, outerN * 2);
            }
            const midN = ironBandQuad(boardX0, boardY0, boardW, boardH, uc, bandW * 0.65);
            if (midN > 2) {
                builder.polygon(ironBandOut, { fill: withAlpha(palette.panel, IRON_PAPER_EDGE_ALPHA * 0.55) }, midN * 2);
            }
            const coreN = ironBandQuad(boardX0, boardY0, boardW, boardH, uc, bandW * 0.30);
            if (coreN > 2) {
                builder.polygon(ironBandOut, { fill: withAlpha(palette.woodSheen, IRON_PAPER_EDGE_ALPHA * 0.85) }, coreN * 2);
            }
            // 9 朵双圆柔雾热汽（黄金角确定性布点，严格钳在盘面内容包围盒内，零溢盘）
            const steamOff = (uc - (boardCx - boardCy)) / 2;
            const steamPx = boardCx + steamOff;
            const steamPy = boardCy - steamOff;
            const steamL = Math.min(boardW, boardH) * 0.85;
            for (let k = 0; k < IRON_STEAM_COUNT; k++) {
                const phase = (k * CONFETTI_GOLDEN_ANGLE / 360) % 1;
                const life = (ironState.sweepProgress * IRON_STEAM_CYCLES + phase) % 1;
                const t = ((k + 0.5) / IRON_STEAM_COUNT - 0.5) * steamL;
                const sr = IRON_STEAM_R_PX * (0.5 + 0.5 * life);
                const minX = boardX0 + sr;
                const maxX = boardX0 + boardW - sr;
                const minY = boardY0 + sr;
                const maxY = boardY0 + boardH - sr;
                const rawX = steamPx + t / Math.SQRT2;
                const rawY = steamPy + t / Math.SQRT2 + life * IRON_STEAM_RISE_PX;
                const sxp = minX <= maxX ? Math.max(minX, Math.min(maxX, rawX)) : boardCx;
                const syp = minY <= maxY ? Math.max(minY, Math.min(maxY, rawY)) : boardCy;
                const sa = Math.min(0.65, IRON_PAPER_BASE_ALPHA * 1.45) * Math.sin(Math.PI * life);
                if (sa <= 0.005) continue;
                builder.circle(sxp, syp, sr, { fill: withAlpha(palette.panel, sa * 0.65) });
                builder.circle(sxp + sr * 0.25, syp + sr * 0.2, sr * 0.55, { fill: withAlpha(palette.panel, sa) });
            }
        }
    }
    // 拍 3：助烫纸自 α=0.32 向右上卷角滑出 + 纸背投影 + woodSheen 釉面斜掠高光（非 D1；移除 peelProgress>0 守卫防 t=1020ms 断帧）
    if (ironState.active && ironState.stage === 3 && !snap.reduceMotion) {
        const p3 = ironState.peelProgress;
        const peelA = ironState.paperAlpha;
        if (peelA > 0.005) {
            const drift = IRON_PEEL_DRIFT_PX * p3;
            // 纸背投影（仅 p3 > 0 时绘制，避免 t=1020ms drift=0 瞬跳）
            if (p3 > 0) {
                builder.rect(boardX0 + drift - 3, boardY0 + drift - 5, boardW, boardH, {
                    fill: withAlpha(palette.shadowInk, 0.14 * Math.min(1, p3 * 4) * (1 - p3)),
                    radius: 0,
                });
            }
            // 滑出纸面 + 浅胡桃折边
            builder.rect(boardX0 + drift, boardY0 + drift, boardW, boardH, {
                fill: withAlpha(palette.panel, peelA),
                stroke: withAlpha(palette.shadowInk, 0.18 * (1 - p3)),
                lineWidth: 1.5,
                radius: 0,
            });
        }
        const sheenA = IRON_SHEEN_ALPHA * Math.sin(Math.PI * p3);
        if (sheenA > 0.005) {
            const bandW3 = SWEEP_WIDTHS[0] * 1.5;
            const uMin3 = boardX0 - (boardY0 + boardH);
            const uMax3 = boardX0 + boardW - boardY0;
            const uc3 = uMin3 - bandW3 / 2 + p3 * (uMax3 - uMin3 + bandW3);
            const n3 = ironBandQuad(boardX0, boardY0, boardW, boardH, uc3, bandW3);
            if (n3 > 2) {
                builder.polygon(ironBandOut, { fill: withAlpha(palette.woodSheen, sheenA) }, n3 * 2);
            }
        }
    }
    // 拍 4：8 枚错峰四角星屑（黄金角确定性布点，L4 ⛔ `Math.random`；D1 不画）
    if (ironState.active && ironState.stage === 4 && !snap.reduceMotion && ironState.sparkleProgress > 0) {
        const p4 = ironState.sparkleProgress;
        const rx = (boardW / 2 + CONFETTI_W) * boardScale;
        const ry = (boardH / 2 + CONFETTI_W) * boardScale;
        for (let k = 0; k < IRON_SPARKLE_COUNT; k++) {
            const delay = (k / IRON_SPARKLE_COUNT) * 0.35;
            const localP = Math.max(0, Math.min(1, (p4 - delay) / (1 - delay)));
            if (localP <= 0 || localP >= 1) continue;
            const sparkleA = Math.sin(Math.PI * localP);
            const ang = (k * CONFETTI_GOLDEN_ANGLE * Math.PI) / 180;
            starPointsInto(
                ironStarPts,
                boardCx + Math.cos(ang) * rx,
                boardCy + Math.sin(ang) * ry,
                CONFETTI_W * (1.1 + 0.5 * sparkleA),
                4,
                k * CONFETTI_GOLDEN_ANGLE,
            );
            // `[WXG-T-1357 · spec §2.6]` `gold-stardust` 专属窗口①：拍 4 星屑改主题色染色（经典/其余套原色）。
            const starInk = theme.stardustFlashOnly
                ? (k % 2 === 0 ? theme.vfxAccent : theme.vfxGlow)
                : (k % 2 === 0 ? palette.clearRewardInk : palette.woodSheen);
            builder.polygon(ironStarPts, { fill: withAlpha(starInk, sparkleA) }, 16);
        }
    }
    // `[WXG-T-927 / T-928 → T-1106]` 珠面描边已上移到格循环**之前**（与底图同层、珠槽/珠面之下）；
    // ⛔ 不再在末尾补一笔（旧口径「末笔覆在珠面之上」已由用户令「再绘制珠槽和珠面」推翻）。
    // DEBUG 轮廓（`setDebugOutlines`）：主循环**之上**再叠一层，压在面板下、格内容之上。
    if (snap.debugOutlines) {
        for (let i = 0; i < snap.gridRows; i++) {
            for (let j = 0; j < snap.gridCols; j++) {
                const cell = snap.cells[i * snap.gridCols + j]!;
                if (cell.void) continue;
                const cx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * j;
                const cy = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * i;
                drawDebugCellOutline(builder, cx, cy, snap.gridCell);
            }
        }
    }
    // `[WXG-T-1285 · spec §3.5]` J1-1/J1-2 冲击环与黄金角微星屑（格循环外 O(池) 一次）：
    // `impactCount <= 0 || reduceMotion` 早退 ⇒ 静态默认帧零新增图元（封箱零漂移红线）。
    drawImpactEffects(builder, snap, inks, impactRingGold, theme);
    // `[WXG-T-1357 · spec §2.6]` `gold-stardust` 专属窗口②：单色齐备光带前 `GOLD_STARDUST_FLASH_MAX_MS`（300ms）
    // 绕盘面中心散出 6 枚确定性黄金角菱形星芒（单峰 `sin(πu)` 零往复）；`>300ms` / D1 立即 0 命令。
    if (theme.stardustFlashOnly && !snap.reduceMotion && cwT > 0 && cwT <= GOLD_STARDUST_FLASH_MAX_MS) {
        const flashA = Math.sin(Math.PI * (cwT / GOLD_STARDUST_FLASH_MAX_MS));
        if (flashA > 0.005) {
            comboBoardRectInto(snap, comboBoardRect);
            const bcx = (comboBoardRect[0]! + comboBoardRect[2]!) / 2;
            const bcy = (comboBoardRect[1]! + comboBoardRect[3]!) / 2;
            const reachX = (comboBoardRect[2]! - comboBoardRect[0]!) * 0.42;
            const reachY = (comboBoardRect[3]! - comboBoardRect[1]!) * 0.42;
            const starR = Math.max(4, snap.gridCell * 0.34);
            for (let k = 0; k < GOLD_STARDUST_SPARK_COUNT; k++) {
                const ang = (k * CONFETTI_GOLDEN_ANGLE * Math.PI) / 180;
                starPointsInto(
                    goldStardustStarPts,
                    bcx + Math.cos(ang) * reachX,
                    bcy + Math.sin(ang) * reachY,
                    starR * (0.75 + 0.35 * flashA),
                    4,
                    k * CONFETTI_GOLDEN_ANGLE,
                );
                builder.polygon(
                    goldStardustStarPts,
                    { fill: withAlpha(k % 2 === 0 ? theme.vfxAccent : theme.vfxGlow, flashA) },
                    16,
                );
            }
        }
    }
}

/**
 * `[WXG-T-1285 · spec §3.5]` 冲击特效绘制（`drawGrid` 末尾调用）：
 *  · 每条活跃槽 1 枚扩散圆环（`impactRingEnvelope`：半径单调外扩、α 单调衰减，零往复）；
 *    `ringGoldTint`（pearl 材质）走 `WOOD_CONTROL_INK.goldAccent`，其余走珠色 `lit` 端点
 *    （⛔ 零裸 hex，全部复用既有色源）；
 *  · `tier >= 1` 按黄金角 `idx × CONFETTI_GOLDEN_ANGLE × π/180 + p × 0.4` 确定性散出
 *    `IMPACT_SPARK_MED_COUNT (4)` / `IMPACT_SPARK_BIG_COUNT (6)` 枚外散淡出微星屑
 *    （零 RNG、零数组分配；α 随 progress 单调衰减到 0）。
 *  · 空槽（`row < 0`）与越界进度（`p <= 0 || p >= 1`）跳过 ⇒ 无效槽零图元。
 */
function drawImpactEffects(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    inks: BeadInks,
    ringGoldTint: boolean,
    theme: VfxTheme,
): void {
    if (snap.impactCount <= 0 || snap.reduceMotion) return;
    // `[WXG-T-1357 · spec §2.6]` 经典态 100% 原路径；非默认主题染色（`gold-stardust` α 上限 0.45，其余 ≤ 0.65）。
    const ringAlphaCap = theme.stardustFlashOnly ? 0.45 : 0.65;
    for (let k = 0; k < snap.impactRows.length; k++) {
        const p = snap.impactProgress[k]!;
        if (p <= 0 || p >= 1) continue;
        const row = snap.impactRows[k]!;
        const col = snap.impactCols[k]!;
        if (row < 0 || col < 0) continue;
        const cx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * col;
        const cy = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * row;
        impactRingEnvelope(p, false, impactRingScratch);
        const ringR = snap.gridCell * impactRingScratch.radiusRatio;
        const colorIdx = snap.impactColors[k]!;
        if (ringR > 0.5) {
            const ringInk = theme.isClassic
                ? (ringGoldTint ? WOOD_CONTROL_INK.goldAccent : endpointOf(inks, colorIdx).lit)
                : (ringGoldTint ? theme.vfxGlow : theme.vfxAccent);
            const ringA = theme.isClassic
                ? impactRingScratch.alpha
                : Math.min(impactRingScratch.alpha, ringAlphaCap);
            builder.circle(cx, cy, ringR, {
                stroke: withAlpha(ringInk, ringA),
                lineWidth: 2,
            });
        }
        const tier = snap.impactTiers[k]!;
        // `gold-stardust` 不额外喷射星屑（保持 ≤300ms 专属星尘克制语汇）。
        if (tier >= 1 && !theme.stardustFlashOnly) {
            const sparkCount = tier >= 2 ? IMPACT_SPARK_BIG_COUNT : IMPACT_SPARK_MED_COUNT;
            const sparkInk = theme.isClassic ? endpointOf(inks, colorIdx).lit : theme.vfxSecondary;
            for (let s = 0; s < sparkCount; s++) {
                const ang = (s * CONFETTI_GOLDEN_ANGLE * Math.PI) / 180 + p * 0.4;
                const dist = snap.gridCell * (0.55 + 0.45 * p);
                builder.circle(
                    cx + Math.cos(ang) * dist,
                    cy + Math.sin(ang) * dist,
                    snap.gridCell * 0.07,
                    { fill: withAlpha(sparkInk, (1 - p) * 0.5) },
                );
            }
        }
    }
}
// #endregion

// #region tray 托盘与展开钮
// ──────────────────────────────────────────────────────────────────── tray

/**
 * G2′ 相 A：本格是否在被点名清单里。
 * 线性扫 ≤ `SOLVER_MAX_CELLS`（=3）⇒ 不建 Set / 不分配（热路径零分配）。
 */
function solverIsNamed(snap: BeadsSnapshot, row: number, col: number): boolean {
    for (let k = 0; k < snap.solverCellCount; k++) {
        if (snap.solverCellRows[k] === row && snap.solverCellCols[k] === col) return true;
    }
    return false;
}

/**
 * `[WXG-T-1290 · spec §3.4]` 点名格序号（供筛豆微晃按颗错相）。
 * 线性扫 ≤ `SOLVER_MAX_CELLS` ⇒ 不建 Set / 不分配（热路径零分配）；未命中回 `0`。
 */
function solverNamedIndex(snap: BeadsSnapshot, row: number, col: number): number {
    for (let k = 0; k < snap.solverCellCount; k++) {
        if (snap.solverCellRows[k] === row && snap.solverCellCols[k] === col) return k;
    }
    return 0;
}

/**
 * G7 轻压（WXG-T-152 / §1.6.7）：本格在播轻压的进度（`0` = 无）。
 * 线性扫定长数组 ⇒ 零分配；空槽/过窗槽已由 game 侧写为 `row = -1`（不会误匹配）。
 */
function deniedProgressAt(snap: BeadsSnapshot, row: number, col: number): number {
    const rows = snap.deniedRows;
    for (let k = 0; k < rows.length; k++) {
        if (rows[k] === row && snap.deniedCols[k] === col) return snap.deniedProgress[k]!;
    }
    return 0;
}

/** G2′ 相 B：本格的落座序号（`-1` = 不在本序列的落座格里）。同样线性扫（≤6）。 */
function solverLandStep(snap: BeadsSnapshot, row: number, col: number): number {
    for (let k = 0; k < snap.solverLandCount; k++) {
        if (snap.solverLandRows[k] === row && snap.solverLandCols[k] === col) {
            return snap.solverLandSteps[k]!;
        }
    }
    return -1;
}

/** **[T-244]** 组归位落座格的 BFS 序号（同构 `solverLandStep`；-1 = 非落座格）。 */
function groupLandStep(snap: BeadsSnapshot, row: number, col: number): number {
    for (let k = 0; k < snap.groupLandCount; k++) {
        if (snap.groupLandRows[k] === row && snap.groupLandCols[k] === col) {
            return snap.groupLandSteps[k]!;
        }
    }
    return -1;
}
/**
 * **抬起等比因子的唯一算式**（盘面 `drawGrid` / 托盘 `drawTray` 共用，T-244 十三批 ③④）。
 *
 * 理据（`bead-visual-style-spec §11.6` 追记）：`SELECT_LIFT_PX` / `WAVE_LIFT_PX` 是**静息档**
 * （`gridCell = BEAD_CELL`）基准值，而珠体边长、B0 底图、分离影全是比例制 ⇒ 抬起量不缩就会与
 * 影脱钩（fit 档实测间隙占格径比例翻倍 = “小豆抬得更高、影离得更远”）。算式沿用 `bead-render.ts`
 * 内缩的同形归一：`基准值 × outer / BEAD_CELL`（先乘后除 ⇒ **恒等档逐位不变**：`6 × 30 / 30 = 6`
 * 精确，不破 seal/复现类判据）。
 *
 * ⚠ **十三批曾把它一并发给托盘，用户 2026-10-06 裁定收回**（「盘面放大缩小，不能影响托盘的珠子的 zoom」）：
 * 托盘槽不随棋盘变尺（`TRAY_SLOT` 恒 30）⇒ 乘本因子只会让托盘抬起与**自己的槽**脱钩
 * （fit 档抬得更少、放大档最多 `6 × CAMERA_ZOOM_MAX`），而托盘珠体/影基准从未变过。
 * ⇒ `drawTray` 不再乘本因子（抬起恒 `SELECT_LIFT_PX`）；盘面仍乘。托盘与盘面**依旧同源**的部分不变：
 * 同缓动曲线 · 同时钟 · 同影函数（`drawLiftShadowOn`）· 同影墨口径 · 同斜上角。
 */
function selectLiftScale(snap: BeadsSnapshot): number {
    return snap.gridCell / BEAD_CELL;
}
/**
 * **抬起分离影的唯一调用口径**（盘面 `drawGrid` / 托盘 `drawTray` 共用）。
 *
 * [T-244 十二批 · 2026-10-04 用户报「盘面阴影 OK，但托盘的珠子阴影还是不行」]
 * 两处曾各写一遍 `drawLiftBeadShadow` 的 **9 个同类型位置参数**，托盘那份把
 * `TRAY_SLOT`(30) 填进了第 4 槽位（`colorIdx`）⇒ `endpointOf` 越出 12 色板 ⇒ 影墨
 * 落进 **`FALLBACK_ENDPOINTS` 炭黑**（且控制台只响一次）⇒ 托盘读作「一块黑」而盘面读作「珠色影」。
 * ⇒ 收拢到本函数：影墨跟珠色、`liftX` 算一次、`lift <= 0` 早退（静息帧零图元 ⇒ 封箱基线不变）。
 *
 * ⚠ **合并的是口径，不是参数值**：两处的 `size` / `drawInset` 仍按各自的档传（盘面 `snap.gridCell`
 * 随 zoom 等比；托盘 `TRAY_SLOT` 恒 30）；**`lift` 自十三批起逐字同源**（同 `SELECT_LIFT_PX` ×
 * 同 `selectLiftScale`）⇒ 参 `tuning.SELECT_LIFT_PX` 注。
 */
function drawLiftShadowOn(
    builder: RenderModelBuilder,
    cx: number,
    cy: number,
    /** ⛔ **珠色**的 colorIdx（不是格/槽尺寸！本批事故就在这一个槽位）。 */
    colorIdx: number,
    inks: BeadInks,
    /** 格/槽尺寸（与同帧 `drawFilledBead` 的 `size` 逐字同参）。 */
    size: number,
    /** 珠体内缩（与同帧 `drawFilledBead` 的 `drawInset` 逐字同参）。 */
    drawInset: number,
    lift: number,
): void {
    if (lift <= 0) return;
    drawLiftBeadShadow(
        builder, cx, cy, colorIdx, inks, size, drawInset, lift,
        // [WXG-T-242] 影必须**同吃** `liftX`（珠斜上 15° ⇒ 影与珠同列；此前两处各算一遍）。
        -lift * Math.tan((SELECT_LIFT_ANGLE * Math.PI) / 180),
    );
}

/** `[WXG-T-1096]` 托盘空槽容器 id（同 `BUY_SCOPE_ID`/'rank' 先例：序按出现序，id 仅供调试读）。 */
const TRAY_SCOPE_ID = 'tray';

function drawTray(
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
    // `[WXG-T-1294 · spec §3.4]` 托盘扩容 220ms 抽屉展开：仅非 reduceMotion 且旧行数 < 当前已解锁
    // 行数时生效（静态帧 `trayExpandProgress === 0` ⇒ 逐字节走旧式零额外命令）。
    const expandOn =
        snap.trayExpandProgress > 0 &&
        snap.trayExpandFromRows > 0 &&
        snap.trayExpandFromRows < unlockedRows &&
        !snap.reduceMotion;
    const fromLay = expandOn ? trayLayout(snap.trayExpandFromRows) : lay;
    const panelH = expandOn
        ? trayExpandDisplayHeight(fromLay.panelH, lay.panelH, snap.trayExpandProgress, false)
        : lay.panelH;
    const panelBottom = lay.panelBottom; // 底缘锚定不动，高度向上展开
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
    if (theme.isClassic) {
        // 经典原木零漂移硬门：100% 现网原路径与原颜色，零新增指令。
        if (menuBitmapReady(MENU_TEXTURES.trayOuter9s)) {
            builder.blit(MENU_TEXTURES.trayOuter9s, lay.panelX, panelBottom, lay.panelW, panelH, { fx: TRAY_OUTER_SLICE });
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
                { fx: TRAY_INNER_SLICE },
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
        // 非默认 4 套：内槽哑光素底（0 PNG，无 blit）。
        builder.rect(lay.panelX + innerPadX, panelBottom + innerPadBot, lay.panelW - innerPadX * 2, innerH, {
            fill: theme.trayInnerWell,
            stroke: theme.trayOuterBorder,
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
            const rowAlpha = expandOn
                ? trayExpandRowAlpha(row, snap.trayExpandFromRows, col, snap.trayExpandProgress, false)
                : 1;
            if (rowAlpha < 0.02) continue;
            if (rowAlpha < 1) builder.setAlpha(rowAlpha);
            if (slot.state === 'free') {
                if (row >= unlockedRows) {
                    if (rowAlpha < 1) builder.resetAlpha();
                    continue;
                }
                drawSocketTintBase(builder, lay.slotCenterX(col), lay.slotCenterY(row), TRAY_SLOT, palette.traySlot);
            } else {
                drawSocketTintBase(builder, lay.slotCenterX(col), lay.slotCenterY(row), socketFace, palette.traySlot);
            }
            if (rowAlpha < 1) builder.resetAlpha();
        }
        if (rows > unlockedRows) {
            const previewCy = lay.slotCenterY(unlockedRows);
            for (let col = 0; col < TRAY_COLS; col++) {
                const previewA = expandOn
                    ? trayExpandRowAlpha(unlockedRows, snap.trayExpandFromRows, col, snap.trayExpandProgress, false)
                    : 1;
                if (previewA < 0.02) continue;
                if (previewA < 1) builder.setAlpha(previewA);
                drawSocketTintBase(builder, lay.slotCenterX(col), previewCy, TRAY_SLOT, palette.traySlot);
                if (previewA < 1) builder.resetAlpha();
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
    /**
     * `[WXG-T-1162 · TODO-UX-03 H3]` 槽循环外提 3 份草稿（旧写法每槽新建 2 个 socket 字面量 +
     * 1 个 `FilledBeadOptions` 字面量 ⇒ 48 槽/帧）。`trayEmptySocketOpts` / `trayFilledSocketOpts`
     * 的字段全为**帧常量**（`sizeSmall` / `tintArm` / `snap.beadStyle` / `socketFace`）⇒ 建一次直接传；
     * `trayBeadDraft` 逐槽覆写。`drawEmptySocket` 只读 options（⛔ 不写）⇒ 复用零串漏。
     */
    const trayEmptySocketOpts: EmptySocketTintOptions = { maskGauge: sizeSmall ? 'holeless' : 'holed', styleId: snap.beadStyle, trayZone: true, tintBasePainted: tintArm };
    const trayFilledSocketOpts: EmptySocketTintOptions = { maskGauge: sizeSmall ? 'holeless' : 'holed', styleId: snap.beadStyle, trayZone: true, tintSocketSize: socketFace, tintBasePainted: tintArm };
    const trayBeadDraft: { -readonly [K in keyof FilledBeadOptions]: FilledBeadOptions[K] } = {
        size: TRAY_SLOT,
        targetColorIdx: 0,
        drawInset: trayInset,
        hideHole: sizeSmall,
        maskGauge: sizeSmall ? 'holeless' : 'holed',
        lift: 0,
        liftX: 0,
        scale: 1,
        inks,
        styleId: snap.beadStyle,
        shadowAlpha: undefined,
        contactAlpha: undefined,
        contactWidth: undefined,
        shadowDy: undefined,
        lodLayers: undefined,
        dimMix: undefined,
        forceVector: undefined,
    };
    builder.beginContainer(TRAY_SCOPE_ID);
    for (let idx = 0; idx < snap.traySlots.length; idx++) {
        const slot = snap.traySlots[idx]!;
        const row = Math.floor(idx / TRAY_COLS);
        const col = idx % TRAY_COLS;
        // `[WXG-T-1294 · spec §3.4]` 扩容新增行槽位/珠子按列左→右错峰淡入（`alpha < 0.02` 跳过）。
        const rowAlpha = expandOn
            ? trayExpandRowAlpha(row, snap.trayExpandFromRows, col, snap.trayExpandProgress, false)
            : 1;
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
            tb.hideHole = sizeSmall;
            tb.maskGauge = sizeSmall ? 'holeless' : 'holed';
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
            tb.inks = inks;
            tb.styleId = snap.beadStyle;
            tb.shadowAlpha = selected || deselectTray ? SELECTED_SHADOW_ALPHA : undefined;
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
            drawIdleHintRing(builder, cx, cy, TRAY_SLOT, palette, snap.pulseClock, snap.reduceMotion, snap.hintStyleTier);
        }
        // [WXG-T-1146 §3.3] 可直清色的组首槽右上角暖白微光点（此刻点击即可落位清槽）；
        // 画在 rim / 珠之上（容器 Graphics 通道），相位未到（`tlHidden`）的珠不提前亮徽标。
        // [WXG-T-1206 · spec §3.4-2] 常态静态微标：`alert === 0` ⇒ 固定半径/静态 α（零呼吸）；
        // `alert > 0` ⇒ 0→1→0 包络放大半径 / 拉满 α / 叠绘同源 `TRAY_DOT_INK` 细外环
        //（⛔ 不新增裸 hex）。本槽已有闲置蓝环时不画（同槽不叠两种蓝，WXG-T-1173 口径）。
        if (dotOn && !idleTray && isGroupHead && !tlHidden && !flightHidden && (snap.trayActionableMask & colorBit) !== 0) {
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
            const previewA = expandOn
                ? trayExpandRowAlpha(unlockedRows, snap.trayExpandFromRows, col, snap.trayExpandProgress, false)
                : 1;
            if (previewA < 0.02) continue;
            if (previewA < 1) builder.setAlpha(previewA);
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
            if (previewA < 1) builder.resetAlpha();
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
 * `btn_expand`（§1.3 / §3.4 v1.20）：带下沿居底的 132×48 木钮（[EP12] T4）+ ▶ 12px +
 * 「扩展」28px 暖白字（wood_text），右上角常驻 `ad_badge`（`AD_PLACEMENTS` 四位之一）。
 *
 * 命中框 = 132×**88**（`accessibility C1`「视觉不变、热区扩大」），与渲染同源
 * `expandButtonLayout()` ⇒ 不存在「画出的框 ≠ 点击落点」漂移（WXG-T-062 判例）。
 * 零 wx API、零解锁行为（`powerups §2.6` 布局 A）。
 */
function drawExpandButton(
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
    // 方案 D：压在底槽外框下沿，优先使用通用木钮 9-slice 纹理，左置广告图标 + 右置「扩展」。
    if (menuBitmapReady(MENU_TEXTURES.btnConfirm9s)) {
        builder.blit(MENU_TEXTURES.btnConfirm9s, btn.x - 2, btnBottom - 2, btn.w + 4, btn.h + 4, {
            fx: nineSliceFx(48, 36),
        });
    } else {
        drawButton(builder, palette, btn.x, btnBottom, btn.w, btn.h, 'wood', EXPAND_BTN_RADIUS, undefined, undefined, false, false, false);
    }

    const free = snap.trayExpandFree;
    if (free) {
        // 限免直开（无广告位首档 12 → 24）：「限免」两字在按钮内上下左右居中，并加深色字影提辨识度。
        builder.text(btn.x + btn.w / 2, cy, EXPAND_FREE_BTN_LABEL, {
            fill: WOOD_CONTROL_INK.confirmText,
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
        const iconSize = 24;
        const iconGap = 8;
        const groupW = iconSize + iconGap + EXPAND_BTN_LABEL_W;
        const startX = btn.x + (btn.w - groupW) / 2;
        if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.adIcon)) {
            builder.blit(DIALOG_CONTENT_TEXTURES.adIcon, startX, cy - iconSize / 2, iconSize, iconSize);
        } else {
            const gx = startX + iconSize / 2;
            const edge = EXPAND_BTN_GLYPH_EDGE;
            builder.polygon(
                [gx - edge / 2, cy - edge / 2, gx - edge / 2, cy + edge / 2, gx + edge / 2, cy],
                { fill: EXPAND_BTN_TEXT },
            );
        }
        builder.text(startX + iconSize + iconGap, cy, EXPAND_BTN_LABEL, {
            fill: WOOD_CONTROL_INK.confirmText,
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

    // BD-15（WXG-T-097）占位轻提示：同一轻提示通道，落在按钮正下方的空白带隙。
    if (snap.tapHintText && snap.tapHintAnchor === 'expand') {
        builder.text(DESIGN_W / 2, AD_HINT_TEXT_Y, snap.tapHintText, {
            fill: withAlpha(palette.text, 0.9),
            font: bodyFont(snap.largeText, 'sub'),
            align: 'center',
            baseline: 'middle',
        });
    }
}
// #endregion

// #region combo-vfx 连击特效与时间飞字
// ────────────────────── S7 combo VFX（score-combo §2.5 · WXG-T-1286 spec §3.4 重做）──────────────────────

// ── scratch（K-258：槽位与源类型同形，模块级预分配复用；`polygon()` 建令当刻拷贝值语义）──
const comboStarSample: ComboStarSample = { x: 0, y: 0, radius: 0, alpha: 0, rot: 0 };
const comboToastSample: ComboToastSample = { dy: 0, scale: 0, alpha: 0 };
/** `[WXG-T-1291]` 飞钟弧线采样复用槽（零分配）。 */
const timeFlyPoint: TimeFlyPoint = { x: 0, y: 0, alpha: 0 };
/** `[WXG-T-1291]` Lv4 Fever 盘缘温光呼吸参数（900ms / ≤1.5Hz，§3.8）。 */
const FLOW_FEVER_RIM_ALPHA_MID = 0.25;
const FLOW_FEVER_RIM_ALPHA_AMP = 0.09;
const FLOW_FEVER_RIM_ALPHA_STATIC = 0.24;
// `[WXG-T-1350 · U1]` 告急珊瑚红盘缘呼吸包络（α 0.16↔0.34；D1 静态 0.25）。
const URGENT_RIM_ALPHA_MID = 0.25;
const URGENT_RIM_ALPHA_AMP = 0.09;
const URGENT_RIM_ALPHA_STATIC = 0.25;
// `[WXG-T-1361 · M2]` 暖木青瓷冻结盘缘 α：常规恒定 0.28（不呼吸）；解冻前 2s 轻闪 2 下（1Hz, 0.16..0.44）；reduceMotion 恒定 0.28。
const CELADON_RIM_ALPHA_STATIC = 0.28;
const CELADON_RIM_WARN_MID = 0.30;
const CELADON_RIM_WARN_AMP = 0.14;
// `[WXG-T-1362]` 毕业灵光光韵盘缘呼吸参数（2400ms / 0.417Hz ≤ 3Hz §3.8，α ∈ [0.10, 0.22]）。
const FLOW_AURA_RIM_PERIOD_MS = 2400;
const FLOW_AURA_RIM_ALPHA_MID = 0.16;
const FLOW_AURA_RIM_ALPHA_AMP = 0.06;
const FLOW_AURA_RIM_ALPHA_STATIC = 0.14;
function celadonRimAlpha(snap: BeadsSnapshot): number {
    const rem = snap.hourglassFreezeRemainingSec;
    if (snap.reduceMotion || rem <= 0 || rem > HOURGLASS_THAW_WARN_S) return CELADON_RIM_ALPHA_STATIC;
    return CELADON_RIM_WARN_MID + CELADON_RIM_WARN_AMP * Math.sin(rem * Math.PI * 2);
}
/**
 * `[WXG-T-1350 · U1]` 告急珊瑚红盘缘呼吸 α（0.16↔0.34；D1 静态常亮 0.25）。
 * `drawGrid`（非放大态双层宽光晕）与 `drawComboVfx`（放大态 U 型框）共用同一公式。
 */
function urgentRimAlpha(snap: BeadsSnapshot): number {
    if (snap.reduceMotion) return URGENT_RIM_ALPHA_STATIC;
    return URGENT_RIM_ALPHA_MID + URGENT_RIM_ALPHA_AMP * Math.sin((snap.phaseElapsed * 1000 / FLOW_FEVER_RIM_PERIOD_MS) * Math.PI * 2);
}
/** `[WXG-T-1291]` 暖木铜牌 / 锻金宽匾规格（design px）。 */
const FLOW_TOAST_PLATE_W_LV2 = 236;
const FLOW_TOAST_PLATE_W_LV3 = 272;
const FLOW_TOAST_PLATE_W_LV4 = 316;
const FLOW_TOAST_PLATE_H = 78;
const FLOW_TOAST_POINTS_FONT_SIZE = 20;
/** `[WXG-T-1291]` 暖木飘字光晕叠层 α（Lv3 2 层 / Lv4 3 层 = 0.18 / 0.11 / 0.06）。 */
const FLOW_TOAST_LV3_HALO_ALPHAS = [0.16, 0.09] as const;
const FLOW_TOAST_LV4_HALO_ALPHAS = [0.18, 0.11, 0.06] as const;
/** `[WXG-T-1291 · spec §3.5-8]` 3 张暖木铜牌 / 锻金匾 / 新纪录切图的九宫格端点帽（源纹 px）。 */
const FLOW_PLAQUE_WOOD_SLICE = nineSliceFx(60, 50);
const FLOW_PLAQUE_GOLD_SLICE = nineSliceFx(70, 53);
/** `[WXG-T-1291]` 飞钟微牌与随行微星规格（design px）。 */
const TIME_FLY_PLATE_W = 46;
const TIME_FLY_PLATE_H = 26;
const TIME_FLY_LABEL_FONT = 'bold 18px sans-serif';
/** 菱形星芒 4 顶点 = 8 float。 */
const comboStarVerts: number[] = new Array(8).fill(0);
/** Lv3 45° 斜扫平行四边形 4 顶点 = 8 float。 */
const comboSweepVerts: number[] = new Array(8).fill(0);
/** 盘面矩形 [x0, yBottom, x1, yTop]（y-up）。 */
const comboBoardRect: number[] = new Array(4).fill(0);

/** 飘字横向钳制边距（spec §3.4：x ∈ [90, DESIGN_W − 90]）。 */
const COMBO_TOAST_X_MARGIN = 90;
/** 飘字字号基准（design px；弹入 scale 经字号呈现，`formatTime` 建串判例）。 */
const COMBO_TOAST_FONT_BASE = 34;
/** 四边灯晕单层厚（spec §3.4 T=14）。 */
const COMBO_HALO_W = 14;
/** Lv3 三层灯晕 α（由外向内递减，spec §3.4）。 */
const COMBO_HALO_ALPHAS = [0.20, 0.12, 0.06] as const;

/** 菱形 4 顶点写入 `out`（8 float；纵轴压扁 0.55，中心 `cx/cy`、半径 `r`、旋角 `rot`）。
 *  [T-Fix-02 · 一轮盲审 P1] 标准二维旋转：顶点 = `(±rx, 0)` 与 `(0, ±ry)` 各自整体旋 `rot`
 *  （旧式误把 `rx/ry` 拆到不同轴向 ⇒ `rot = π/4` 时退化为扁平水平矩形，波及微星/双星/星芒）。 */
function diamondVertsInto(out: number[], cx: number, cy: number, r: number, rot: number): void {
    const rx = r;
    const ry = r * 0.55;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    out[0] = cx + rx * c;
    out[1] = cy + rx * s;
    out[2] = cx - ry * s;
    out[3] = cy + ry * c;
    out[4] = cx - rx * c;
    out[5] = cy - rx * s;
    out[6] = cx + ry * s;
    out[7] = cy - ry * c;
}

/** 单枚暖金星芒：暖白芯 + `goldAccent` 金边（fill+stroke 单令；F6：暖橙仅珠子本体）。 */
function drawGoldStar(
    builder: RenderModelBuilder,
    cx: number,
    cy: number,
    radius: number,
    alpha: number,
    rot: number,
    accent: string = WOOD_CONTROL_INK.goldAccent,
): void {
    if (alpha <= 0 || radius <= 0) return;
    diamondVertsInto(comboStarVerts, cx, cy, radius, rot);
    builder.polygon(comboStarVerts, {
        fill: withAlpha(BEAD_HIGHLIGHT_HEX, alpha),
        stroke: withAlpha(accent, 0.85 * alpha),
        lineWidth: 2,
    });
}

/** 格心 x（design 空间，与棋盘命中/绘制同源公式）。 */
function comboCellCenterX(snap: BeadsSnapshot, col: number): number {
    return snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * col;
}

/** 格心 y（y-up：row 0 最高）。 */
function comboCellCenterY(snap: BeadsSnapshot, row: number): number {
    return snap.gridTop - snap.gridCell / 2 - snap.gridPitch * row;
}

/** 盘面矩形写入 `out`（[x0, yBottom, x1, yTop]，y-up；由快照网格几何推导）。 */
function comboBoardRectInto(snap: BeadsSnapshot, out: number[]): void {
    out[0] = snap.gridLeft;
    out[1] = snap.gridTop - snap.gridPitch * (snap.gridRows - 1) - snap.gridCell;
    out[2] = snap.gridLeft + snap.gridPitch * (snap.gridCols - 1) + snap.gridCell;
    out[3] = snap.gridTop;
}

/**
 * 盘面四边暖金灯晕：外沿 `outset` 处起一条厚 `w` 的条带（四条 rect，角由横带覆盖）。
 * Lv3 三层（`outset` = 层号 × 14，α 由外向内递减）与高档微脉冲单层（α ≤ 0.14）共用。
 */
function drawBoardHalo(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    alpha: number,
    outset: number,
    w: number,
    accent: string = WOOD_CONTROL_INK.goldAccent,
): void {
    if (alpha <= 0) return;
    comboBoardRectInto(snap, comboBoardRect);
    const x0 = comboBoardRect[0]! - outset - w;
    const x1 = comboBoardRect[2]! + outset;
    const yB = comboBoardRect[1]! - outset;
    const yT = comboBoardRect[3]! + outset;
    const fill = withAlpha(accent, alpha);
    builder.rect(x0, yB - w, (x1 - x0) + w, w, { fill }); // 下（板外）
    builder.rect(x0, yT, (x1 - x0) + w, w, { fill }); // 上（板外）
    builder.rect(x0, yB, w, yT - yB, { fill }); // 左
    builder.rect(x1, yB, w, yT - yB, { fill }); // 右
}

/**
 * `[WXG-T-1350 · U1 / T-Fix-03]` 放大态告急「顶部 + 左右」U 型红晕边缘框（不含底边）：
 * 锚屏幕可视盘面带 `PUZZLE_BAND` 内沿三边（`x ∈ [0, DESIGN_W]`、`y ∈ [PUZZLE_BAND.yMin, PUZZLE_BAND.yMax]`），
 * ⛔ 不取 `comboBoardRect` —— 放大态棋盘已滚出视口，按棋盘外沿绘制会整框落出屏外不可见。
 * 外羽化宽带 + 内实体贴边，纯珊瑚红（`PLAN_D_URGENT_GLOW` 既有 token，⛔ 禁金近珠面）。
 * `alpha` = 呼吸值 0.16↔0.34。
 */
function drawUrgentUTopRim(builder: RenderModelBuilder, alpha: number): void {
    if (!(alpha > 0)) return;
    const x0 = 0;
    const x1 = DESIGN_W;
    const yB = PUZZLE_BAND.yMin;
    const yT = PUZZLE_BAND.yMax;
    const bandW = DESIGN_W;
    const bandH = yT - yB;
    const inner = 6;
    const outer = 18;
    const solid = withAlpha(PLAN_D_URGENT_GLOW, alpha);
    const feather = withAlpha(PLAN_D_URGENT_GLOW, alpha * 0.45);
    // 外羽化（宽 18，内沿贴可视带三边）
    builder.rect(x0, yT - outer, bandW, outer, { fill: feather }); // 顶
    builder.rect(x0, yB, outer, bandH, { fill: feather }); // 左
    builder.rect(x1 - outer, yB, outer, bandH, { fill: feather }); // 右
    // 内实体（宽 6，压在外羽化内缘）
    builder.rect(x0, yT - inner, bandW, inner, { fill: solid });
    builder.rect(x0, yB, inner, bandH, { fill: solid });
    builder.rect(x1 - inner, yB, inner, bandH, { fill: solid });
}

/** `[WXG-T-1361 · M2]` 放大态贴 `PUZZLE_BAND` 顶部+左右淡青瓷细框（与 U1 同构，不含底边）。 */
function drawCeladonUTopRim(builder: RenderModelBuilder, alpha: number): void {
    if (!(alpha > 0)) return;
    const x0 = 0;
    const x1 = DESIGN_W;
    const yB = PUZZLE_BAND.yMin;
    const yT = PUZZLE_BAND.yMax;
    const bandW = DESIGN_W;
    const bandH = yT - yB;
    const inner = 4;
    const outer = 8;
    const solid = withAlpha(PLAY_PLAN_D_TOKENS.celadonRim, alpha);
    const feather = withAlpha(PLAY_PLAN_D_TOKENS.celadonRim, alpha * 0.45);
    builder.rect(x0, yT - outer, bandW, outer, { fill: feather });
    builder.rect(x0, yB, outer, bandH, { fill: feather });
    builder.rect(x1 - outer, yB, outer, bandH, { fill: feather });
    builder.rect(x0, yT - inner, bandW, inner, { fill: solid });
    builder.rect(x0, yB, inner, bandH, { fill: solid });
    builder.rect(x1 - inner, yB, inner, bandH, { fill: solid });
}

/**
 * 连击三档 + 高档续连微脉冲 + 短瞬工艺飘字的**可见部分**（WXG-T-1286 §3.4 重做）：
 *  · Lv1 `particles`：落点 6 枚暖金菱形星芒（`D1` 减半原地淡出）；
 *  · Lv2 `pseudoShake`：整屏 scale 仍由 `drawPlayPage` 头部经框架全局变换通道下发
 *    （`WXG-T-132` 案 B，本函数零变换）；**仅当 `comboVfxRow/Col >= 0 && !D1`** 时叠绘
 *    8 星芒 + 双层暖金细环 —— `row/col = -1`（如 `combo-shake.test.ts::shake-h`）时
 *    本函数对 pseudoShake 保持 **0 命令**，护栏「仅动 comboVfx 字段 ⇒ commands 逐字节
 *    相等」逐字成立；
 *  · Lv3 `burst`：落点 8 星芒 + 盘面四边 3 层柔焦暖琥珀灯晕（D1 减半仍画）+ 45° 暖金
 *    斜扫（!D1，单峰 α ≤ `COMBO_SWEEP_ALPHA_MAX`）——旧 12px 硬条与 `palette.panel`
 *    灰横条就此淘汰；
 *  · 微脉冲（`comboPulseProgress > 0`）：落点单峰光环 + 4 枚微星（tier ≥ 3 加四边微晕
 *    α ≤ 0.14；D1 仅保留落点轻圆）；
 *  · 工艺飘字（`comboToastCount > 0`）：文案真源 `comboToastText`（D6：零分数/零倍率），
 *    坐标钳在可视棋盘带（x ±90、y ∈ [托盘上沿, HUD 下沿]），暖焦糖浅影 + 暖白（Lv1）/
 *    暖金（Lv2+）主体，Lv3 伴 2 枚菱形小星。
 * 红线：全部单次循环单峰包络 ⇒ 无 >3Hz 闪烁来源（`§3.8`）；热路径零分配（星芒/飘字
 * 采样与顶点 scratch 模块级复用）；静态默认帧三段全 0 命令（金样本 / 封箱零漂移）。
 */
function drawComboVfx(builder: RenderModelBuilder, snap: BeadsSnapshot, theme: VfxTheme = DEFAULT_VFX_THEME): void {
    const rm = snap.reduceMotion;
    // `[WXG-T-1357 · spec §2.6]` 非默认主题染色（经典态直传既有 `goldAccent` ⇒ 逐字节零漂移）；
    // ⛔ 盘缘优先级栈（M2 > U1 > Lv4 > Lv3）不变：主题色只进已让位后的灯晕与星芒。
    const starAccent = theme.isClassic ? WOOD_CONTROL_INK.goldAccent : theme.vfxAccent;
    const haloGlow = theme.isClassic ? WOOD_CONTROL_INK.goldAccent : theme.vfxGlow;
    // ⓪ 盘缘唯一优先级栈（`WXG-T-1350 · U1 / T-Fix-04`）：M2 预留 > U1 告 急珊瑚红 > Lv4 Fever 熔金 > Lv3 Burst 灯晕 > 毕业灵光光韵
    //（单通道互斥，低级让位盘缘、保留顶栏胶囊与星芒；五级显式标量，M2/告急/Fever/Burst 任一命中均屏蔽低级）。
    const m2RimOn = snap.hourglassFreezeRemainingSec > 0;
    const urgentRimOn = !m2RimOn && snap.urgentVisual;
    const feverRimOn = !m2RimOn && !urgentRimOn && snap.flowComboTier >= 4 && snap.flowComboWindowRatio > 0;
    const burstRimAllowed = !m2RimOn && !urgentRimOn && !feverRimOn;
    const burstRimOn = snap.comboVfxKind === 'burst' && snap.comboVfxProgress > 0;
    const auraRimOn = burstRimAllowed && !burstRimOn && snap.flowAuraGraduated;
    // 非放大态的 M2/U1 双层宽光晕已在 `drawGrid`（`drawBoardOutline` 之前）发出；
    // 这里只负责放大态贴 `PUZZLE_BAND` 三边的 U 型边缘框。
    if (m2RimOn && snap.panoramaMode !== 0) {
        drawCeladonUTopRim(builder, celadonRimAlpha(snap));
    } else if (urgentRimOn && snap.panoramaMode !== 0) {
        drawUrgentUTopRim(builder, urgentRimAlpha(snap));
    }
    // ⓪ `[WXG-T-1291 · spec §3.5-3]` Lv4 Fever 盘缘常驻流动熔金温光：900ms 呼吸（1.11Hz ≤ 1.5Hz，
    // 守 §3.8），α ∈ [0.16, 0.34]；reduceMotion 恒定 0.24 静止框；静态默认帧零图元。U1 命中让位。
    if (feverRimOn) {
        const feverAlpha = rm
            ? FLOW_FEVER_RIM_ALPHA_STATIC
            : FLOW_FEVER_RIM_ALPHA_MID
              + FLOW_FEVER_RIM_ALPHA_AMP * Math.sin((snap.phaseElapsed * 1000 / FLOW_FEVER_RIM_PERIOD_MS) * Math.PI * 2);
        drawBoardHalo(builder, snap, feverAlpha, 0, COMBO_HALO_W, haloGlow);
        drawBoardHalo(builder, snap, feverAlpha * 0.6, COMBO_HALO_W + 2, COMBO_HALO_W, haloGlow);
    }
    // ⓪ `[WXG-T-1362 · spec §2.3-1]` 毕业灵光光韵（第 5 位）：2400ms 柔呼吸（0.417Hz ≤ 3Hz §3.8，
    // α ∈ [0.10, 0.22]），reduceMotion 静态 0.14；未毕业或高优先级命中时零额外命令。
    if (auraRimOn) {
        const auraAlpha = rm
            ? FLOW_AURA_RIM_ALPHA_STATIC
            : FLOW_AURA_RIM_ALPHA_MID
              + FLOW_AURA_RIM_ALPHA_AMP * Math.sin((snap.phaseElapsed * 1000 / FLOW_AURA_RIM_PERIOD_MS) * Math.PI * 2);
        drawBoardHalo(builder, snap, auraAlpha, 0, COMBO_HALO_W, haloGlow);
        drawBoardHalo(builder, snap, auraAlpha * 0.6, COMBO_HALO_W + 2, COMBO_HALO_W, haloGlow);
    }
    // ① 三档主特效（同帧互斥单档；kind 空或未播 ⇒ 0 命令）。
    if (snap.comboVfxKind && snap.comboVfxProgress > 0) {
        const p = snap.comboVfxProgress;
        const anchored = snap.comboVfxRow >= 0 && snap.comboVfxCol >= 0;
        if (snap.comboVfxKind === 'particles' && anchored) {
            // Lv1：常态随 p 由内向外放射；D1 = p 0 采样位（原地）+ 减半淡出。
            const cx = comboCellCenterX(snap, snap.comboVfxCol);
            const cy = comboCellCenterY(snap, snap.comboVfxRow);
            const count = comboStarCount(1);
            const amul = rm ? 0.5 : 1;
            const fade = 1 - p;
            for (let i = 0; i < count; i++) {
                comboStarInto(i, count, rm ? 0 : p, comboStarSample);
                drawGoldStar(
                    builder,
                    cx + comboStarSample.x,
                    cy + comboStarSample.y,
                    comboStarSample.radius,
                    amul * fade,
                    comboStarSample.rot,
                    starAccent,
                );
            }
        } else if (snap.comboVfxKind === 'pseudoShake' && anchored && !rm) {
            // Lv2 叠绘（护栏：row/col = -1 或 D1 时不进本分支 ⇒ 0 命令，shake-h 逐字节不变）。
            const cx = comboCellCenterX(snap, snap.comboVfxCol);
            const cy = comboCellCenterY(snap, snap.comboVfxRow);
            const count = comboStarCount(2);
            for (let i = 0; i < count; i++) {
                comboStarInto(i, count, p, comboStarSample);
                drawGoldStar(
                    builder,
                    cx + comboStarSample.x,
                    cy + comboStarSample.y,
                    comboStarSample.radius,
                    comboStarSample.alpha,
                    comboStarSample.rot,
                    starAccent,
                );
            }
            // 双层暖金细环：半径随 p 扩张，α 单峰（0 → 峰 → 0）。
            const bump = p <= 0.5 ? p * 2 : (1 - p) * 2;
            builder.circle(cx, cy, (0.7 + 0.5 * p) * snap.gridCell, {
                stroke: withAlpha(starAccent, 0.4 * bump),
                lineWidth: 2,
            });
            builder.circle(cx, cy, (1.05 + 0.5 * p) * snap.gridCell, {
                stroke: withAlpha(starAccent, 0.24 * bump),
                lineWidth: 2,
            });
        } else if (snap.comboVfxKind === 'burst') {
            // Lv3：星芒 / 灯晕 / 斜扫三件套；D1 灯晕减半仍画，星芒与斜扫关停（无形变）。
            const burst = comboBurst(p);
            if (burstRimAllowed) {
                for (let layer = COMBO_HALO_ALPHAS.length - 1; layer >= 0; layer--) { // 外→内
                    drawBoardHalo(
                        builder,
                        snap,
                        COMBO_HALO_ALPHAS[layer]! * burst.radial * (rm ? 0.5 : 1),
                        layer * COMBO_HALO_W,
                        COMBO_HALO_W,
                        haloGlow,
                    );
                }
            }
            if (anchored && !rm) {
                const cx = comboCellCenterX(snap, snap.comboVfxCol);
                const cy = comboCellCenterY(snap, snap.comboVfxRow);
                const count = comboStarCount(3);
                for (let i = 0; i < count; i++) {
                    comboStarInto(i, count, p, comboStarSample);
                    drawGoldStar(
                        builder,
                        cx + comboStarSample.x,
                        cy + comboStarSample.y,
                        comboStarSample.radius,
                        comboStarSample.alpha,
                        comboStarSample.rot,
                        starAccent,
                    );
                }
            }
            if (!rm) {
                // 45° 暖金珠面斜扫：G3 `sweepQuad` 同族平行四边形（边斜率 1 = 45°），
                // 带自左向右扫过盘面、y 向贴板不越界；α 单峰 ≤ COMBO_SWEEP_ALPHA_MAX。
                const glow = 1 - Math.abs(burst.wave - 0.5) * 2; // 中段最亮
                comboBoardRectInto(snap, comboBoardRect);
                const half = 48; // 带半宽（x 向）⇒ 全带宽 96，与旧波浪带同量级
                const yB = comboBoardRect[1]!;
                const yT = comboBoardRect[3]!;
                const cx = comboBoardRect[0]! - half + burst.wave * ((comboBoardRect[2]! - comboBoardRect[0]!) + 2 * half);
                const rise = yT - yB;
                comboSweepVerts[0] = cx - half;
                comboSweepVerts[1] = yB;
                comboSweepVerts[2] = cx + half;
                comboSweepVerts[3] = yB;
                comboSweepVerts[4] = cx + half + rise;
                comboSweepVerts[5] = yT;
                comboSweepVerts[6] = cx - half + rise;
                comboSweepVerts[7] = yT;
                builder.polygon(comboSweepVerts, {
                    fill: withAlpha(haloGlow, COMBO_SWEEP_ALPHA_MAX * glow),
                });
            }
        }
    }
    // ② 高档续连微脉冲（升档外的续拍轻光；D1 仅保留落点轻圆）。
    if (snap.comboPulseProgress > 0) {
        const pe = comboPulseEnvelope(snap.comboPulseProgress, rm);
        const anchored = snap.comboPulseRow >= 0 && snap.comboPulseCol >= 0;
        if (anchored) {
            const cx = comboCellCenterX(snap, snap.comboPulseCol);
            const cy = comboCellCenterY(snap, snap.comboPulseRow);
            builder.circle(cx, cy, (0.55 + 0.45 * snap.comboPulseProgress) * snap.gridCell, {
                stroke: withAlpha(starAccent, 0.35 * pe),
                lineWidth: 2,
            });
            if (!rm) {
                // 4 枚微星：四象限固定偏移（星距 = 0.62·cell）。
                const d = snap.gridCell * 0.62 * 0.7071;
                const r = snap.gridCell * 0.14;
                drawGoldStar(builder, cx + d, cy + d, r, pe, Math.PI / 4, starAccent);
                drawGoldStar(builder, cx - d, cy + d, r, pe, Math.PI / 4, starAccent);
                drawGoldStar(builder, cx + d, cy - d, r, pe, Math.PI / 4, starAccent);
                drawGoldStar(builder, cx - d, cy - d, r, pe, Math.PI / 4, starAccent);
            }
        }
        if (snap.comboPulseTier >= 3 && !rm && burstRimAllowed) {
            drawBoardHalo(builder, snap, 0.14 * pe, 0, COMBO_HALO_W, haloGlow);
        }
    }
    // ③ 短瞬暖木飘字（`[WXG-T-1291 · spec §3.5-4]` 四阶升级：Lv1 暖金浮字 / Lv2 胡桃木铜牌 /
    //    Lv3 锻金压花牌 + 2 层柔光晕 / Lv4 熔金宽匾 + 3 层柔光晕 0.18/0.11/0.06；均带 `+points`）。
    //    文案真源仍 `comboToastText`（D6：零分数/零倍率），坐标钳在可视棋盘带内。
    if (snap.comboToastCount > 0) {
        const yLo = TRAY_BAND.yMax + COMBO_TOAST_OFFSET_Y;
        const yHi = HUD_BAND.yMin - COMBO_TOAST_OFFSET_Y;
        for (let i = 0; i < snap.comboToastCount; i++) {
            const tier = snap.comboToastTiers[i]!;
            const label = comboToastText(snap.comboToastStreaks[i]!, tier);
            if (!label) continue;
            comboToastEnvelopeInto(snap.comboToastProgress[i]!, tier, rm, comboToastSample);
            const a = comboToastSample.alpha;
            if (a <= 0) continue;
            // 锚 = 落格上方；row/col 越界防御（理论不可达 -1）回退盘面中心。
            const trow = snap.comboToastRows[i]!;
            const tcol = snap.comboToastCols[i]!;
            const ax = tcol >= 0
                ? comboCellCenterX(snap, tcol)
                : comboCellCenterX(snap, (snap.gridCols - 1) / 2);
            const ay = trow >= 0
                ? comboCellCenterY(snap, trow)
                : comboCellCenterY(snap, (snap.gridRows - 1) / 2);
            const tx = Math.min(DESIGN_W - COMBO_TOAST_X_MARGIN, Math.max(COMBO_TOAST_X_MARGIN, ax));
            const ty = Math.min(yHi, Math.max(yLo, ay + COMBO_TOAST_OFFSET_Y + comboToastSample.dy));
            const sc = Math.min(1, comboToastSample.scale > 0 ? comboToastSample.scale : 0);
            const points = snap.comboToastPoints[i] ?? 0;
            // ② 牌底与柔光晕（Lv2..Lv4）：零 blur 叠层 rect；reduceMotion 仍静态保留牌面。
            if (tier >= 2 && sc > 0) {
                const plateW = (tier >= 4 ? FLOW_TOAST_PLATE_W_LV4 : tier === 3 ? FLOW_TOAST_PLATE_W_LV3 : FLOW_TOAST_PLATE_W_LV2) * sc;
                const plateH = FLOW_TOAST_PLATE_H * sc;
                const plateX = tx - plateW / 2;
                const plateY = ty - plateH / 2 - 6 * sc;
                if (tier >= 4) {
                    for (let l = FLOW_TOAST_LV4_HALO_ALPHAS.length - 1; l >= 0; l--) {
                        const grow = (l + 1) * 9 * sc;
                        builder.rect(plateX - grow, plateY - grow, plateW + grow * 2, plateH + grow * 2, {
                            fill: withAlpha(haloGlow, FLOW_TOAST_LV4_HALO_ALPHAS[l]! * a),
                            radius: 16 * sc + grow,
                        });
                    }
                } else if (tier === 3) {
                    for (let l = FLOW_TOAST_LV3_HALO_ALPHAS.length - 1; l >= 0; l--) {
                        const grow = (l + 1) * 8 * sc;
                        builder.rect(plateX - grow, plateY - grow, plateW + grow * 2, plateH + grow * 2, {
                            fill: withAlpha(haloGlow, FLOW_TOAST_LV3_HALO_ALPHAS[l]! * a),
                            radius: 16 * sc + grow,
                        });
                    }
                }
                const plateTex = tier >= 3
                    ? DIALOG_CONTENT_TEXTURES.comboPlaqueGold
                    : DIALOG_CONTENT_TEXTURES.comboPlaqueWood;
                const plateReady = menuBitmapReady(plateTex);
                if (plateReady) {
                    builder.blit(plateTex, plateX, plateY, plateW, plateH, {
                        fx: tier >= 3 ? FLOW_PLAQUE_GOLD_SLICE : FLOW_PLAQUE_WOOD_SLICE,
                        alpha: a,
                    });
                } else {
                    builder.rect(plateX, plateY, plateW, plateH, {
                        fill: withAlpha(tier >= 4 ? WOOD_CONTROL_INK.amberTabTop : WOOD_CONTROL_INK.walnutInset, 0.94 * a),
                        stroke: withAlpha(
                            tier >= 3 ? WOOD_CONTROL_INK.goldAccent : WOOD_CONTROL_INK.amberTabBorder,
                            a,
                        ),
                        lineWidth: tier >= 2 ? 2.5 : 2,
                        radius: 16 * sc,
                    });
                    if (tier === 3) {
                        // 锻金压花牌内压边（静态浮雕感，零模糊）。
                        builder.rect(plateX + 4 * sc, plateY + 4 * sc, plateW - 8 * sc, plateH - 8 * sc, {
                            stroke: withAlpha(WOOD_CONTROL_INK.confirmHighlight, 0.45 * a),
                            lineWidth: 1,
                            radius: 12 * sc,
                        });
                    }
                }
            }
            // ③ 暖焦糖浅影（y−1）+ 暖金主体。
            const font = 'bold ' + Math.max(8, Math.round(COMBO_TOAST_FONT_BASE * comboToastSample.scale)) + 'px sans-serif';
            builder.text(tx, ty - 1, label, {
                fill: withAlpha(WOOD_CONTROL_INK.confirmTop, 0.55 * a),
                font,
                align: 'center',
                baseline: 'middle',
            });
            builder.text(tx, ty, label, {
                fill: withAlpha(WOOD_CONTROL_INK.goldAccent, a),
                font,
                align: 'center',
                baseline: 'middle',
            });
            // ④ 本拍跳分 `+points`（小号暖金，下行居中；points ≤ 0 不绘）。
            if (points > 0) {
                const ptsFont = 'bold ' + Math.max(8, Math.round(FLOW_TOAST_POINTS_FONT_SIZE * comboToastSample.scale)) + 'px sans-serif';
                builder.text(tx, ty - 26 * sc, `+${points}`, {
                    fill: withAlpha(WOOD_CONTROL_INK.confirmText, a),
                    font: ptsFont,
                    align: 'center',
                    baseline: 'middle',
                });
            }
            // ⑤ 微星拖尾（reduceMotion 全退化 ⇒ 零星屑）。
            if (!rm && sc > 0) {
                const sr = 7 * sc;
                if (tier === 2) {
                    // Lv2 铜牌 4 枚微星。
                    drawGoldStar(builder, tx - 92 * sc, ty + 8 * sc, sr * 0.8, a, Math.PI / 4, starAccent);
                    drawGoldStar(builder, tx + 92 * sc, ty + 8 * sc, sr * 0.8, a, Math.PI / 4, starAccent);
                    drawGoldStar(builder, tx - 70 * sc, ty - 34 * sc, sr * 0.7, a, Math.PI / 4, starAccent);
                    drawGoldStar(builder, tx + 70 * sc, ty - 34 * sc, sr * 0.7, a, Math.PI / 4, starAccent);
                } else if (tier === 3) {
                    // Lv3 拖尾 3 枚微星。
                    drawGoldStar(builder, tx - 70 * sc, ty - 30 * sc, sr, a, Math.PI / 4, starAccent);
                    drawGoldStar(builder, tx - 88 * sc, ty - 42 * sc, sr * 0.8, a, Math.PI / 4, starAccent);
                    drawGoldStar(builder, tx + 70 * sc, ty - 30 * sc, sr * 0.9, a, Math.PI / 4, starAccent);
                } else if (tier >= 4) {
                    // Lv4 弧线流金星尾（5 枚沿弧线渐小）。
                    for (let k = 0; k < 5; k++) {
                        const u = (k + 1) / 5;
                        const sx = tx - 110 * sc - u * 70 * sc;
                        const sy = ty - 18 * sc - u * 32 * sc + u * u * 26 * sc;
                        drawGoldStar(builder, sx, sy, sr * (1 - 0.12 * k), a * (1 - 0.12 * k), Math.PI / 4 + u * 0.6, starAccent);
                    }
                    drawGoldStar(builder, tx + 118 * sc, ty - 8 * sc, sr, a, Math.PI / 4, starAccent);
                }
            }
        }
    }
}

/**
 * `[WXG-T-1291 · spec §3.5-5]` 通用 `+Xs` 飞钟通道：遍历 `snap.timeFlyCount`，自起格中心沿
 * `timeFlyPointInto` 上弧飞向闹钟胶囊中心，绘暖金圆角微牌 `+Xs`（`reason === 1` 叠琥珀金外环
 * 区分高阶连击加时）与 2 枚随行微星；`reduceMotion` 在起格上方原地淡出（无星屑/无位移弧）。
 * 静态默认帧 `timeFlyCount = 0` ⇒ 零图元零漂移。
 */
function drawTimeBonusFlies(builder: RenderModelBuilder, snap: BeadsSnapshot): void {
    if (snap.timeFlyCount <= 0) return;
    const targetX = DESIGN_W / 2;
    const targetY = hudTimerCy(snap);
    const rm = snap.reduceMotion;
    for (let i = 0; i < snap.timeFlyCount; i++) {
        const sec = snap.timeFlySeconds[i]!;
        if (!(sec > 0)) continue;
        const reason = snap.timeFlyReason[i]!;
        const row = snap.timeFlyRows[i]!;
        const col = snap.timeFlyCols[i]!;
        if (row < 0 || col < 0) continue;
        const x0 = comboCellCenterX(snap, col);
        const y0 = comboCellCenterY(snap, row);
        const p = snap.timeFlyProgress[i]!;
        let px = x0;
        let py = y0 + 34;
        let alpha = 1;
        if (rm) {
            alpha = Math.max(0, 1 - p);
        } else {
            timeFlyPointInto(p, x0, y0, targetX, targetY, timeFlyPoint);
            px = timeFlyPoint.x;
            py = timeFlyPoint.y;
            alpha = timeFlyPoint.alpha;
        }
        if (alpha <= 0) continue;
        const plateX = px - TIME_FLY_PLATE_W / 2;
        const plateY = py - TIME_FLY_PLATE_H / 2;
        if (reason === 1) {
            builder.rect(plateX - 2, plateY - 2, TIME_FLY_PLATE_W + 4, TIME_FLY_PLATE_H + 4, {
                stroke: withAlpha(WOOD_CONTROL_INK.amberTabBorder, alpha),
                lineWidth: 2,
                radius: TIME_FLY_PLATE_H / 2 + 2,
            });
        }
        builder.rect(plateX, plateY, TIME_FLY_PLATE_W, TIME_FLY_PLATE_H, {
            fill: withAlpha(WOOD_CONTROL_INK.walnutInset, 0.9 * alpha),
            stroke: withAlpha(WOOD_CONTROL_INK.goldAccent, alpha),
            lineWidth: 1.5,
            radius: TIME_FLY_PLATE_H / 2,
        });
        builder.text(px, py, `+${Math.round(sec)}s`, {
            fill: withAlpha(WOOD_CONTROL_INK.goldAccent, alpha),
            font: TIME_FLY_LABEL_FONT,
            align: 'center',
            baseline: 'middle',
        });
        if (!rm) {
            const ang = p * Math.PI * 2 + i * 1.3;
            const off = 18;
            drawGoldStar(builder, px + Math.cos(ang) * off, py + Math.sin(ang) * off, 4.5, alpha, Math.PI / 4 + ang);
            drawGoldStar(builder, px - Math.cos(ang) * off, py - Math.sin(ang) * off, 3.5, alpha * 0.8, Math.PI / 4 - ang);
        }
    }
}
// #endregion

// #region powerup-sweep-band 道具扫光与道具带
// ───────────────────────────── G3 道具生效扫光（assets-spec §1.6.3 · WXG-T-146）

/**
 * G3 `vfx_powerup_sweep`：道具生效时一道 20° 斜切光带自屏外左侧扫到屏外右侧。
 * 三层平行四边形（广→中→核心），α 单调递减、累计 0.27（< 遮罩 0.5 一整档）。
 *
 * ⚠️ **层序事实与规格不符、但结论仍成立**：规格写「在 drawGrid/drawTray 之后、**drawHud 之前**
 * ⇒ 被 HUD 压住」，而实码 `drawHud` 在 grid **之前**（= 更底层）。不影响合规，因为
 * `SWEEP_Y_MAX = HUD_BAND.yMin` 已从**几何上**排除 HUD 带（用户裁定的「玩法全屏」）。
 * D1（`reduceMotion`）= **整条关停**：纯包装层、零信息量（§1.6.3）。
 */
function drawSweep(builder: RenderModelBuilder, snap: BeadsSnapshot): void {
    // `[WXG-T-1290 · spec §3.4]` Q3 = A：三道具专属演出按 `powerupFxKind` 分流；
    // 空串 ⇒ 维持原 3 层白扫（`scene-vfx.test.ts` 端到端 `sweepProgress` 断言零改动）。
    const kind = snap.powerupFxKind;
    if (kind !== '') {
        const p = snap.powerupFxProgress;
        if (p <= 0 || p >= 1) return; // 未起播 / 已到点 ⇒ 零图元
        if (kind === 'windowRestore') drawIronPowerupFx(builder, snap, p);
        else if (kind === 'randomRestore') drawSievePowerupFx(builder, snap, p);
        else drawBrushPowerupFx(builder, snap, p);
        return;
    }
    if (snap.sweepProgress <= 0 || snap.reduceMotion) return;
    const cx = sweepCenterX(snap.sweepProgress);
    // 反序绘制：i = 2 广（α0.06）→ 1 中（0.10）→ 0 核心（0.14）⇒ 后画的更亮。
    // 逐层新建 8-float 数组是**历史约束**：`[WXG-T-211-A / ADR-0024]` 起 `polygon()` 在建令
    // 当刻把顶点拷进帧内 arena（值语义），共用 scratch 不再串形。现写法保留（本单只改
    // 载荷语义，不动出图路径），且仅在 400ms 窗口内分派（与 `drawPowerupBand` 逐帧字面量同判例）。
    for (let i = SWEEP_LAYER_COUNT - 1; i >= 0; i--) {
        builder.polygon(sweepQuad(i, cx, [0, 0, 0, 0, 0, 0, 0, 0], snap.hudDy), {
            fill: withAlpha(BEAD_HIGHLIGHT_HEX, SWEEP_ALPHAS[i]!),
        });
    }
}

/**
 * `[WXG-T-1290 · spec §3.4]` 烫熨（`windowRestore`）演出：窗口锚 6×6 暖铜圆角压框
 * （`1.08×→1.00×` 贴合 + 暖光底 α ≤ 0.16）+ 框内裁切 45° 暖热波（α ≤ 0.22）+ 5 枚
 * 确定性蒸汽微粒上飘。`reduceMotion` ⇒ 静态 1.00× 暖金柔框（包络内已置 0 热波/蒸汽）。
 * 全复用模块级 scratch（`ironFxScratch` / `cfxRect` / `cfxWave` / `cfxWaveClip`）；零裸 hex（`WOOD_CONTROL_INK`）。
 */
function drawIronPowerupFx(builder: RenderModelBuilder, snap: BeadsSnapshot, p: number): void {
    const rows = snap.powerupIronRows;
    const cols = snap.powerupIronCols;
    if (rows <= 0 || cols <= 0 || snap.powerupIronRow < 0 || snap.powerupIronCol < 0) return;
    ironPowerupEnvelopeInto(p, snap.reduceMotion, ironFxScratch);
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
    // 压框 + 暖光底（`rect` y = 下缘）。`frameAlpha` 走描边、`fillAlpha ≤ 0.16` 走内衬。
    builder.rect(mcx - sw / 2, mcy - sh / 2, sw, sh, {
        fill: withAlpha(WOOD_CONTROL_INK.amberTabTop, ironFxScratch.fillAlpha),
        stroke: withAlpha(WOOD_CONTROL_INK.goldAccent, ironFxScratch.frameAlpha),
        lineWidth: 3,
        radius: Math.round(cell * 0.28),
    });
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
            builder.polygon(cfxWaveClip, { fill: withAlpha(WOOD_CONTROL_INK.amberTabBorder, wa) }, n2 * 2);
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
function drawSievePowerupFx(builder: RenderModelBuilder, snap: BeadsSnapshot, p: number): void {
    const rm = snap.reduceMotion;
    const env = rm ? 1 : Math.sin(Math.PI * (p < 0 ? 0 : p > 1 ? 1 : p));
    if (env <= 0.005) return;
    const n = snap.solverCellCount;
    if (n <= 0) return;
    for (let k = 0; k < n; k++) {
        drawStateRing(
            builder,
            boardCenterX(snap, snap.solverCellCols[k]!),
            boardCenterY(snap, snap.solverCellRows[k]!),
            snap.gridCell * 1.06,
            WOOD_CONTROL_INK.goldAccent,
            env,
            3,
        );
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
        builder.polygon(cfxStar, { fill: withAlpha(WOOD_CONTROL_INK.amberTabBorder, 0.7 * sparkle) }, 16);
    }
}

/**
 * `[WXG-T-1290 · spec §3.4]` 扫豆刷（`trayRestore`）演出：自 `powerupBrushFromSlot` 起槽扫向
 * 盘面 `(powerupBrushToRow, powerupBrushToCol)` 格心的 `STRANDS` 束暖金流线弧段 + `MOTE_COUNT`
 * 枚随行微粒。`reduceMotion` ⇒ 目标簇一瞬静态柔金环。全复用 `brushPtScratch`（`brushStreamlinePointInto` 写点）。
 */
function drawBrushPowerupFx(builder: RenderModelBuilder, snap: BeadsSnapshot, p: number): void {
    const from = snap.powerupBrushFromSlot;
    const toRow = snap.powerupBrushToRow;
    const toCol = snap.powerupBrushToCol;
    if (from < 0 || toRow < 0 || toCol < 0) return;
    const rm = snap.reduceMotion;
    const env = rm ? 1 : Math.sin(Math.PI * (p < 0 ? 0 : p > 1 ? 1 : p));
    if (env <= 0.005) return;
    const x1 = boardCenterX(snap, toCol);
    const y1 = boardCenterY(snap, toRow);
    if (rm) {
        drawStateRing(builder, x1, y1, snap.gridCell * 1.06, WOOD_CONTROL_INK.goldAccent, 1, 3);
        return;
    }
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
            builder.line(prevX, prevY, brushPtScratch.x, brushPtScratch.y, WOOD_CONTROL_INK.goldAccent, 2, 0.55 * env);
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
        builder.circle(brushPtScratch.x, brushPtScratch.y, snap.gridCell * 0.1, { fill: withAlpha(WOOD_CONTROL_INK.amberTabBorder, 0.6 * env) });
    }
}
// ──────────────────────────────────────────────────────── powerup band

/**
 * S6 道具带 —— 方案 D 暖木外框 + 纯色暖亚麻内衬（#EFE2C9）。
 * `ad_badge`；卡**下方**是 28px 标签（`assets-spec §1.4`；`accessibility.md` A4 的
 * 「以形状为唯一识别 **+ 文字标签并列**」两半都在这里落地）。
 *
 * 几何取自 `powerupCardRects()` / `powerupLabelY()` —— 与 S2 命中测试**同一真源**：
 * 画出来的卡不可能与点击落点不一致（双份常量在 WXG-T-060 合并，规格补齐在 T-062）。
 * 次数用尽的卡变灰（超限入口只剩角标，§2.6 布局 A）。
 *
 * 零外部资产、零 wx API 调用（ADR-0006：四个局内位全是角标占位）。
 */
function drawPowerupBand(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    palette: BeadsPalette,
): void {
    // `[WXG-T-1359 / WXG-T-1361]` 禅意模式隐藏全栏；道具栏隐藏期（L01–L03）整段跳过；默认 true 零漂移。
    if (snap.mode === 'zen' || !snap.powerupBarVisible) return;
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

        // 方案 D 道具卡：9s 暖木外框 + 纯色暖亚麻内衬 (#EFE2C9)，底板恒保持不透明避免透出背后拼豆。
        if (menuBitmapReady(MENU_TEXTURES.powerupCard9s)) {
            builder.blit(MENU_TEXTURES.powerupCard9s, x, bottom, w, h, {
                fx: POWERUP_CARD_SLICE,
            });
        } else {
            drawWoodFrame9s(builder, x, bottom, w, h, POWERUP_CARD_RADIUS, 2.5, 10, 8, 0.30);
            builder.rect(x + 10, bottom + 10, w - 20, h - 20, {
                fill: WOOD_CONTROL_INK.linenBg,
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

        // 卡下方标签：深胡桃木色 linenText（不置灰）。
        builder.text(x + w / 2, powerupLabelY(), ALL_POWERUP_LABELS[type], {
            fill: WOOD_CONTROL_INK.linenText,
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
