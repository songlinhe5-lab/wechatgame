/**
 * 对局页 HUD 与导航控件绘制域（[WXG-T-1388 · Wave C1-R2] spec §3.2）：自 `view/play-page.ts` **逐字搬出**。
 *
 * 依赖红线（R-1-child-to-host）：⛔ 严禁 `import '../play-page.js'`；跨域共享纯工具一律走 `./shared.js`。
 * 热路径零分配、零裸 hex（色值走 palette / token / withAlpha）；命令流与 Base 逐字节等价。
 */
import { nineSliceFx, type RenderModelBuilder } from '@wxgame/framework';
import { LOCATE_HINT_RECT, PANORAMA_RECT, ZOOM_CONTROLS_VISIBLE, zoomControlLayout } from '../../config/tuning/board-camera.js';
import { TOUCH_MIN } from '../../config/tuning/board-tray.js';
import { DESIGN_H, DESIGN_W, MENU_TOPBAR_VISUAL_D, MENU_TOPBAR_X, PUZZLE_BAND, SAFE_EDGE_MARGIN } from '../../config/tuning/layout.js';
import { TIMER_CAPSULE, TIMER_CAPSULE_SHADOW_DY, UI_CONTAINER } from '../../config/tuning/menu-shop-cat.js';
import { MENU_PLACEMENT, MENU_TOPBAR_ICON_D } from '../../config/tuning/menu-showcase.js';
import { MENU_TEXTURES } from '../../config/tuning/menu-textures.js';
import { FLOW_COMBO_CRIT_BOUNCE_MS, FLOW_COMBO_CRIT_PARTICLE_BASE_RAD, FLOW_COMBO_CRIT_PARTICLE_COUNT, FLOW_COMBO_CRIT_PARTICLE_R0_PX, FLOW_COMBO_CRIT_PARTICLE_R1_PX, FLOW_COMBO_CRIT_PARTICLE_REACH_PX, FLOW_COMBO_CRIT_PARTICLE_SPREAD_DEG, FLOW_COMBO_CRIT_REDUCE_HIGHLIGHT_MS, FLOW_COMBO_CRIT_SCALE_MAX, FLOW_COMBO_CRIT_TOTAL_MS, TIMER_BOUNCE_SCALE_MAX } from '../../config/tuning/motion-flight.js';
import { DANGER_PULSE_MS } from '../../config/tuning/motion-hint.js';
import { ASSIST_BADGE } from '../../config/tuning/replay-ui.js';

import type { BeadsSnapshot } from '../../game/state.js';
import { DIALOG_CONTENT_TEXTURES } from '../../config/tuning/dialog.js';
import { PLAY_PLAN_D_TOKENS, WOOD_CONTROL_INK } from '../../config/wood-palette.js';
import { drawSafeGuideLines } from '../debug-layer.js';
import { drawOffscreenDirectionBadge } from '../locate-vfx.js';
import { menuBitmapReady } from '../meta-widgets.js';
import { withAlpha, type BeadInks, type BeadsPalette } from '../palette.js';
import { UI_FONT, bodyFont, formatTime } from '../ui-theme.js';
import { drawButton } from '../ui-widgets.js';
import { estimateLabelWidth } from '../wood-controls.js';

/** `[WXG-T-1424 · #14]` 开局小标 9-slice 规格（`play_opening_tag_9s@2x.png` 376×120，inset 32/20 ⇒ 源端帽 64/40）。 */
const OPENING_TAG_MIN_W = 220;
const OPENING_TAG_MAX_W = 560;
const OPENING_TAG_PAD_X = 64;
const OPENING_TAG_H = 60;
const OPENING_TAG_SLICE = nineSliceFx(64, 40);
/** `[WXG-T-1424 · #17]` 托管中徽标 9-slice 规格（`play_assist_badge_9s@2x.png` 321×112，inset 30/18 ⇒ 源端帽 60/36）。 */
const ASSIST_BADGE_SLICE = nineSliceFx(60, 36);
const ASSIST_BADGE_BREATHE_MS = 1200;
const ASSIST_BADGE_ALPHA_MIN = 0.86;
import { timerBounceScale, urgentClockEnvelope } from '../scene-vfx.js';
import {
    breathe,
    drawGear,
    FLOW_PLAQUE_GOLD_SLICE,
    FLOW_PLAQUE_WOOD_SLICE,
    hudTimerCy,
    PLAN_D_BRASS_RIVET,
    PLAN_D_URGENT_GLOW,
} from './shared.js';
// #region nav-zoom-controls 全景胶囊与缩放控件
// ───────────── 全景/返回胶囊 + 屏外方向徽章（WXG-T-1148 S3 / WXG-T-1359）────────

export function drawCameraNavigation(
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
export function drawOpeningTag(builder: RenderModelBuilder, snap: BeadsSnapshot, palette: BeadsPalette): void {
    const p = snap.openingTagProgress;
    const text = snap.openingTagText;
    // `[WXG-T-1359 · T-Fix-05]` 非激活期 `openingTagText` 恒为 `''`；首帧 `p === 0` 也要绘。
    if (text === '') return;
    // `[WXG-T-1424 · #14]` 9-slice 动态宽 `clamp(内容宽 + 64, 220, 560)`、字号 28px 地板、光学居中。
    const font = UI_FONT.body;
    const rawW = estimateLabelWidth(text, font) + OPENING_TAG_PAD_X;
    const w = Math.min(OPENING_TAG_MAX_W, Math.max(OPENING_TAG_MIN_W, rawW));
    const h = OPENING_TAG_H;
    const x = (DESIGN_W - w) / 2;
    const drift = snap.reduceMotion ? 0 : p * 16;
    const y = PUZZLE_BAND.yMax + 12 + drift;
    const fade = p > 0.8 ? (1 - p) / 0.2 : 1;
    if (fade <= 0) return;
    builder.rect(x, y - 3, w, h, { fill: palette.shadowInk, radius: h / 2, alpha: 0.28 * fade });
    if (menuBitmapReady(MENU_TEXTURES.openingTag9s)) {
        builder.blit(MENU_TEXTURES.openingTag9s, x, y, w, h, { fx: OPENING_TAG_SLICE, alpha: fade });
        builder.text(DESIGN_W / 2, y + h / 2 + 1, text, {
            fill: WOOD_CONTROL_INK.cancelText,
            font,
            align: 'center',
            baseline: 'middle',
            alpha: fade,
        });
        return;
    }
    // 程序化降级腿（Cocos 缺 `.meta` / 纹理未就绪）：同几何暖木圆角小标 + 暖纸字。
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
        font,
        align: 'center',
        baseline: 'middle',
        alpha: fade,
    });
}

// ───────────── 棋盘缩放控件（盘面下方净空带 · `zoomControlLayout` 与命中同源）

/**
 * [1:1][适配][slider] 控件条 + 当前倍率读数。仅 PLAYING 绘制（面板期由 scrim 盖住）。
 * 整条**落在盘带下方的净空带**（零遮珠、零抢托盘，不变量钉在 `tests/tuning.test.ts`）；
 * 视觉在 88 热区内缩（72×56 胶囊 / 12px 轨道），文字 28px（§3.8 E1 下限）；knob 位置 =
 * 快照 `zoomSliderT`、倍率 = `camZoom`（均为 game 侧派生值，视图不持状态，L5）。
 */
export function drawZoomControls(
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

/** GAP-10 告急 α 脉冲：0.6↔1.0 @1000ms；D1 减弱动效 → 静态红字（α=1）。 */
function dangerAlpha(clock: number, reduce: boolean): number {
    return reduce ? 1 : breathe(clock, DANGER_PULSE_MS, 0.6, 1);
}

// [WXG-T-1206] 旧 `trayDotAlpha`（0.55↔0.95 @1200ms 呼吸）已删：托盘微光点反转回**常态静态**
// （`TRAY_DOT_ALPHA_STATIC` 固定档，零闪烁；告警期强化另走 `trayFullAlertProgress` 包络）。

// [WXG-T-256 · 用户 2026-10-05 拍板] F8 三层背景（§1.8）与 F2/F3 拼图容器板 + 暖光 band
//（§1.7 B1–B6）**整块退役**：界面统一为单层底色（`palette.background`，由宿主铺满屏），
// 盘面直接坐在底色上 ⇒ 「珠下」不再有随 `camZoom` 重算几何的图元，S5′-3 层序冲突随之消解
//（裁定正本 = ADR-0030 §5.2 裁②′）。连带：B6 完成贴纸一并消失；`PLATE_*` / `GLOW_BAND_*` /
// `BG_DEPTH_ALPHA` / `BG_LIFT_RECT` / `BG_CORE_RECT` 与 `BG_DEPTH_HEX` / `BG_LIFT_HEX` /
// `GLOW_WARM_HEX` 同批退役（⛔ 不留空转常量）。

/** 安全区标定线已随 UI-24 搬入 `debug-layer.ts`（本文件只保留调用）。 */

// 方案 D 暖木作坊风颜色单源在 `config/wood-palette.ts` 的 `PLAY_PLAN_D_TOKENS`（与 Figma
// `770:131` / `770:309` / `777:119..121` 同源，不入主色表；色值不落视图文件的依据见该文件注）。
const PLAN_D_HOLLOW_STROKE = PLAY_PLAN_D_TOKENS.hollowStroke;
const PLAN_D_HOLLOW_FILL = PLAY_PLAN_D_TOKENS.hollowFill;
const PLAN_D_URGENT_WOOD_BG = PLAY_PLAN_D_TOKENS.urgentWoodBg;
const PLAN_D_URGENT_HIGHLIGHT = PLAY_PLAN_D_TOKENS.urgentHighlight;
const PLAN_D_URGENT_STROKE = PLAY_PLAN_D_TOKENS.urgentStroke;
/** 闹钟图标面（米黄实体）——⛔ 在绘制函数里写字面色。 */
const PLAN_D_CLOCK_ICON_FILL = PLAY_PLAN_D_TOKENS.clockIconFill;
/** 告急态计时读数（象牙白实体）。 */
const PLAN_D_URGENT_TIMER_TEXT = PLAY_PLAN_D_TOKENS.urgentTimerText;
/** 未解锁预览行渐变蒙版基色（深胡桃，与 `PLAN_D_TRAY_INNER_BG` 同族更深一档）。 */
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
/**
 * `[WXG-T-1350 · spec §3.3]` 复建免费「寻珠指路」左胶囊：纸质底（`drawButton` 纸钮）+ 纯矢量准星
 *（1 圆 + 4 短刻度细 rect，`palette.hintBlue`，**0 文字**）。冷却期（`locateHintCooldown > 0`）图元 α 降 0.4
 *并在胶囊底部绘 3px 冷却弧条（宽 = `w × (1 − cd)`，`withAlpha(hintBlue, 0.7)`）；`reduceMotion` 零自主动画
 *（同口径）。几何与命中同源 `LOCATE_HINT_RECT`（热区 `LOCATE_HINT_HIT_RECT` 由其派生，⛔ 第二套坐标）。
 * 可见门 = 投影布尔 `showLocateHint`（仅 playing 且流改器启用；默认 `false` ⇒ 金样零漂移），另避烫熨演出期。
 */
export function drawLocateHintButton(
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

export function drawHud(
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

    // EP15-S2：托管徽标（`ux/bot-replay §3.4`：180×56 顶部居中、非按钮、零热区）。
    // `[WXG-T-1424 · #17]` 专属 9-slice 底图 `play_assist_badge_9s` + 1200ms 轻呼吸（≤0.83Hz）；D1 静态。
    if (snap.assist === 'bot') {
        const badge = ASSIST_BADGE;
        const badgeA = snap.reduceMotion
            ? 1
            : breathe(snap.pulseClock, ASSIST_BADGE_BREATHE_MS, ASSIST_BADGE_ALPHA_MIN, 1);
        if (menuBitmapReady(MENU_TEXTURES.assistBadge9s)) {
            builder.blit(MENU_TEXTURES.assistBadge9s, badge.x, badge.bottom, badge.w, badge.h, {
                fx: ASSIST_BADGE_SLICE,
                alpha: badgeA,
            });
        } else {
            builder.rect(badge.x, badge.bottom, badge.w, badge.h, {
                fill: palette.panel,
                stroke: palette.panelBorder,
                lineWidth: UI_CONTAINER.strokePanel,
                radius: badge.h / 2,
                alpha: badgeA,
            });
        }
        builder.text(badge.x + badge.w / 2, badge.bottom + badge.h / 2, '托管中', {
            fill: palette.text,
            font: bodyFont(snap.largeText, 'hudSmall'),
            align: 'center',
            baseline: 'middle',
            alpha: badgeA,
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
const FLOW_CAPSULE_FONT_CRIT = 'bold 21px sans-serif';
const FLOW_CAPSULE_BADGE_FONT_CRIT = 'bold 20px sans-serif';
const FLOW_CAPSULE_BADGE_TEXT_X_OFFSET = 12;
/** `[WXG-T-1424 · #18]` 暴击暖金粒子模块级定长池（`x,y` 交错；⚠ 立即消费，热路径零分配）。 */
const _critParticleXY = new Float32Array(FLOW_COMBO_CRIT_PARTICLE_COUNT * 2);
const CRIT_SPREAD_RAD = (FLOW_COMBO_CRIT_PARTICLE_SPREAD_DEG * Math.PI) / 180;

/**
 * `[WXG-T-1291 · spec §3.5-2]` 暖木心流胶囊：暗胡桃木底 + 锻金描边 + 左侧倍率徽标
 * （×1.5 / ×2.5 / ×4 / ×5）+ 右侧「连击 ×N」+ 底部 5px 实时收缩熔金进度条。
 * `[WXG-T-1424 · #18]` 暴击增量动效：`scale 1.00→1.18→1.00`（180ms 单峰）+ 进度条头
 * ±35° 喷 8 枚暖金粒子（360ms，模块级 `Float32Array` 池零分配）；`reduceMotion` 走静态
 * 瞬跳描边高亮 200ms（不弹跳不喷粒）。`flowComboCritProgress = 0` 时几何与旧版逐字节一致。
 * 仅 `mode === 'normal' && flowComboTier >= 1 && flowComboWindowRatio > 0` 绘制，
 * 其余（静态默认帧 / 冲刺 / 禅意 / 每日）**零图元**；`reduceMotion` 静态无闪动。
 */
function drawFlowComboCapsule(builder: RenderModelBuilder, snap: BeadsSnapshot, timerCy: number): void {
    if (snap.mode !== 'normal' || snap.flowComboTier < 1 || snap.flowComboWindowRatio <= 0) return;
    const ratio = Math.max(0, Math.min(1, snap.flowComboWindowRatio));
    const critP = snap.flowComboCritProgress > 0 && snap.flowComboCritProgress < 1 ? snap.flowComboCritProgress : 0;
    const critElapsedMs = critP * FLOW_COMBO_CRIT_TOTAL_MS;
    let cs = 1;
    let critFlash = false;
    if (critP > 0) {
        if (snap.reduceMotion) {
            critFlash = critElapsedMs < FLOW_COMBO_CRIT_REDUCE_HIGHLIGHT_MS;
        } else if (critElapsedMs < FLOW_COMBO_CRIT_BOUNCE_MS) {
            cs = 1 + (FLOW_COMBO_CRIT_SCALE_MAX - 1) * Math.sin((Math.PI * critElapsedMs) / FLOW_COMBO_CRIT_BOUNCE_MS);
        }
    }
    const critFont = cs > 1.09;
    const x0 = DESIGN_W / 2 - FLOW_CAPSULE_W / 2;
    const y0 = timerCy - TIMER_CAPSULE.h / 2 - FLOW_CAPSULE_GAP - FLOW_CAPSULE_H;
    const cy0 = y0 + FLOW_CAPSULE_H / 2;
    const w = FLOW_CAPSULE_W * cs;
    const h = FLOW_CAPSULE_H * cs;
    const x = cs === 1 ? x0 : DESIGN_W / 2 - w / 2;
    const y = cs === 1 ? y0 : cy0 - h / 2;
    const cy = cy0;
    // 暗胡桃木底 + 锻金描边（`[WXG-T-1291 · spec §3.5-8]` K-253 双腿：Lv1–Lv2 暖木 9-slice /
    // Lv3–Lv4 锻金 9-slice；缺图走程序化暗胡桃木圆角）。
    const capsuleTex = snap.flowComboTier >= 3
        ? DIALOG_CONTENT_TEXTURES.comboPlaqueGold
        : DIALOG_CONTENT_TEXTURES.comboPlaqueWood;
    if (menuBitmapReady(capsuleTex)) {
        builder.blit(capsuleTex, x, y, w, h, {
            fx: snap.flowComboTier >= 3 ? FLOW_PLAQUE_GOLD_SLICE : FLOW_PLAQUE_WOOD_SLICE,
        });
    } else {
        builder.rect(x, y, w, h, {
            fill: withAlpha(WOOD_CONTROL_INK.walnutInset, 0.94),
            stroke: WOOD_CONTROL_INK.goldAccent,
            lineWidth: 2,
            radius: h / 2,
        });
    }
    // 左侧倍率徽标（×1.5 / ×2.5 / ×4 / ×5，零字符串分配查档）。
    const badgeX = x + 7 * cs;
    const badgeY = y + (h - 22 * cs) / 2;
    builder.rect(badgeX, badgeY, FLOW_CAPSULE_BADGE_W * cs, 22 * cs, {
        fill: WOOD_CONTROL_INK.confirmBg,
        stroke: WOOD_CONTROL_INK.amberTabBorder,
        lineWidth: 1.5,
        radius: 11 * cs,
    });
    const mult = snap.flowComboMultiplier;
    const multLabel = mult >= 5 ? '×5' : mult >= 4 ? '×4' : mult >= 2.5 ? '×2.5' : '×1.5';
    builder.text(badgeX + (FLOW_CAPSULE_BADGE_W * cs) / 2, cy, multLabel, {
        fill: WOOD_CONTROL_INK.goldAccent,
        font: critFont ? FLOW_CAPSULE_BADGE_FONT_CRIT : FLOW_CAPSULE_BADGE_FONT,
        align: 'center',
        baseline: 'middle',
    });
    // 右侧「连击 ×N」。
    builder.text(x + w - FLOW_CAPSULE_BADGE_TEXT_X_OFFSET * cs, cy + cs, `连击 ×${snap.flowComboStreak}`, {
        fill: WOOD_CONTROL_INK.contentText,
        font: critFont ? FLOW_CAPSULE_FONT_CRIT : FLOW_CAPSULE_FONT,
        align: 'right',
        baseline: 'middle',
    });
    // 底部 5px 实时收缩熔金进度条（reduceMotion 静态同终值）。
    const trackW = w - 20 * cs;
    const trackX = x + 10 * cs;
    const trackY = y + 4 * cs;
    const barH = FLOW_CAPSULE_BAR_H * cs;
    builder.rect(trackX, trackY, trackW, barH, {
        fill: withAlpha(WOOD_CONTROL_INK.walnutInsetBorder, 0.45),
        radius: barH / 2,
    });
    const fillW = trackW * ratio;
    if (fillW > 0) {
        builder.rect(trackX, trackY, fillW, barH, {
            fill: WOOD_CONTROL_INK.goldAccent,
            radius: barH / 2,
        });
    }
    if (critFlash) {
        // reduceMotion 静态瞬跳高亮：零位移零缩放，只叠外描边 200ms。
        builder.rect(x, y, w, h, {
            stroke: withAlpha(WOOD_CONTROL_INK.goldAccent, 0.9),
            lineWidth: 3,
            radius: h / 2,
        });
    } else if (critP > 0 && !snap.reduceMotion) {
        // 进度条头沿 ±35° 扇形喷 8 枚暖金粒子（360ms ease-out；池写后立即消费 ⇒ 零分配）。
        const ease = 1 - (1 - critP) * (1 - critP);
        const headX = trackX + fillW;
        const headY = trackY + barH / 2;
        for (let i = 0; i < FLOW_COMBO_CRIT_PARTICLE_COUNT; i += 1) {
            const f = (i / (FLOW_COMBO_CRIT_PARTICLE_COUNT - 1)) * 2 - 1;
            const ang = FLOW_COMBO_CRIT_PARTICLE_BASE_RAD + f * CRIT_SPREAD_RAD;
            const dist = FLOW_COMBO_CRIT_PARTICLE_REACH_PX * ((i & 1) === 0 ? 1 : 0.72) * ease;
            _critParticleXY[i * 2] = headX + Math.cos(ang) * dist;
            _critParticleXY[i * 2 + 1] = headY + Math.sin(ang) * dist;
        }
        const a = 1 - critP;
        const pr = FLOW_COMBO_CRIT_PARTICLE_R0_PX + (FLOW_COMBO_CRIT_PARTICLE_R1_PX - FLOW_COMBO_CRIT_PARTICLE_R0_PX) * critP;
        for (let i = 0; i < FLOW_COMBO_CRIT_PARTICLE_COUNT; i += 1) {
            builder.circle(_critParticleXY[i * 2]!, _critParticleXY[i * 2 + 1]!, pr, {
                fill: withAlpha(i % 3 === 0 ? WOOD_CONTROL_INK.contentText : WOOD_CONTROL_INK.goldAccent, a),
            });
        }
    }
}
// #endregion
