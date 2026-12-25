/**
 * `[WXG-T-1428 · spec §3.1]` Layer A 强引导遮罩层（`tutorial-spotlight.ts`）：
 * 4 矩形零分配挖洞遮罩（`α = 0.58`）+ 挖洞框（暗区连点 ≥2 次脉冲高亮）+ 提示泡
 * （`play_hint_bubble_9s` 9-slice，字号 ≥28px，底区自动翻框上方）+ 右上角轻「跳过」+
 * `reduceMotion` 静态可辨帧。
 *
 * L5：本文件只读快照（`tutorialScene / tutorialStep / tutorialHole* / tutorialPulse`），
 * 不持任何状态、不新建集合；色值一律取 `palette` / `wood-palette`，几何常量取自 tuning。
 */
import { nineSliceFx, type RenderModelBuilder } from '@wxgame/framework';
import { DESIGN_W, SAFE_EDGE_MARGIN, TUTORIAL_CAPSULE_CLEAR } from '../config/tuning/layout.js';
import { MENU_TEXTURES } from '../config/tuning/menu-textures.js';
import { WOOD_CONTROL_INK } from '../config/wood-palette.js';
import type { BeadsSnapshot } from '../game/state.js';
import { TUTORIAL_SKIP_RECT, tutorialSkipCenterY, type TutorialSceneId } from '../systems/tutorial-director.js';
import { menuBitmapReady } from './meta-widgets.js';
import { withAlpha, type BeadsPalette } from './palette.js';
import { UI_FONT } from './ui-theme.js';
import { estimateLabelWidth } from './wood-controls.js';

/** `spec §3.1` 遮罩不透明度（4 矩形遮罩）。 */
export const TUTORIAL_MASK_ALPHA = 0.58;
/** 提示泡 9-slice 规格（`play_hint_bubble_9s@2x.png` 444×144，inset 36/24 ⇒ 端帽源 px 72/48）。 */
const TUTORIAL_BUBBLE_MIN_W = 240;
const TUTORIAL_BUBBLE_MAX_W = 660;
const TUTORIAL_BUBBLE_PAD_X = 72;
const TUTORIAL_BUBBLE_H = 72;
const TUTORIAL_BUBBLE_SLICE = nineSliceFx(72, 48);
const TUTORIAL_BUBBLE_GAP = 38;
const TUTORIAL_HOLE_PAD = 6;
const TUTORIAL_HOLE_RADIUS = 16;
const TUTORIAL_SKIP_FONT = UI_FONT.hudSmall;
/** `[2026-12-25]` 提示泡指向挖洞的粗箭头（金轴 + 暗边三角头；占满气泡与挖洞框之间 `GAP`）。 */
const TUTORIAL_ARROW_SHAFT_LEN = 10;
const TUTORIAL_ARROW_SHAFT_HALF_W = 4;
const TUTORIAL_ARROW_HEAD_HALF_W = 16;
const TUTORIAL_ARROW_HEAD_H = 18;

/** 逐场景 / 步文案（`spec §3.1` 逐字；场景 1 步 2–6 文案为冻结原文）。 */
const SCENE1_COPY: readonly string[] = Object.freeze([
    '',
    '先认准时间和进度条',
    '找不到时，点这里选豆',
    '点一下，连片同色一起拿起',
    '放进底槽，先腾出空位',
    '再点同色连片豆',
    '放回这里，一口气全归位！',
    '',
]);

/** 非场景 1 三场单步文案。 */
function sceneCopy(scene: TutorialSceneId): string {
    if (scene === 'scene3_tray_expand') return '托盘快满啦，点这里首次限免扩槽';
    if (scene === 'scene4_stuck_powerup') return '卡住了？点这里用一次道具归位';
    if (scene === 'scene4b_urgent_hourglass') return '时间不多了，点沙漏定格救急';
    return '';
}

/** 当前场景 / 步的提示文案（无则 `''`）。 */
export function tutorialCopy(scene: TutorialSceneId | '', step: number): string {
    if (scene === '') return '';
    if (scene === 'scene1_opening') return step >= 0 && step < SCENE1_COPY.length ? SCENE1_COPY[step]! : '';
    return sceneCopy(scene);
}

/** 场景 1 右上角轻「跳过」是否可见（步 1–6；步 7 已撤遮罩）。 */
function skipVisible(snap: BeadsSnapshot): boolean {
    return snap.tutorialScene === 'scene1_opening'
        && snap.tutorialStep >= 1
        && snap.tutorialStep < 7;
}

/** 引导遮罩容器（矢量遮罩 + 挖洞框；位于默认通道与其它容器之上）。 */
const TUTORIAL_MASK_SCOPE_ID = 'tutorialMask';
/** 引导前景容器（气泡位图 + 指向箭头 + 文案 + 跳过；排在遮罩容器之后）。 */
const TUTORIAL_HUD_SCOPE_ID = 'tutorialHud';

/**
 * 把一块遮罩矩形按「右上胶囊留空」（贴顶贴右角区 `[kx, DESIGN_W] × [ky, fullH]`）裁开：
 * 无交集发 1 块；交集则发「下方整条」+「左侧条」两块。零分配、无闭包。
 */
function emitMaskRect(
    builder: RenderModelBuilder,
    rx: number,
    ry: number,
    rw: number,
    rh: number,
    kx: number,
    ky: number,
    fullH: number,
    fill: string,
): void {
    if (rw <= 0 || rh <= 0) return;
    const top = ry + rh;
    if (ky >= fullH || rx >= kx || top <= ky) {
        builder.rect(rx, ry, rw, rh, { fill });
        return;
    }
    const belowH = Math.min(top, ky) - ry;
    if (belowH > 0) builder.rect(rx, ry, rw, belowH, { fill });
    const upperY = Math.max(ry, ky);
    const upperW = Math.min(rx + rw, kx) - rx;
    if (upperW > 0 && top > upperY) builder.rect(rx, upperY, upperW, top - upperY, { fill });
}

/**
 * 对局页强引导层（由 `play-page.ts` 在 HUD 之后调用；`replayMode` 不调用）。
 * 非引导期（`tutorialScene === ''` 或步 7 已撤遮罩）直接早退 ⇒ 静态默认帧零图元。
 */
export function drawTutorialSpotlight(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    palette: BeadsPalette,
): void {
    const scene = snap.tutorialScene;
    const step = snap.tutorialStep;
    if (scene === '' || step <= 0) return;
    // 场景 1 步 7 = 撤遮罩待落豆：不画任何遮罩 / 气泡（主钟与落档由 game 侧在落豆后执行）。
    if (scene === 'scene1_opening' && step >= 7) return;

    const hx = snap.tutorialHoleX;
    const hy = snap.tutorialHoleY;
    const hw = snap.tutorialHoleW;
    const hh = snap.tutorialHoleH;
    const hasHole = hw > 0 && hh > 0;
    const maskFill = withAlpha(palette.shadowInk, TUTORIAL_MASK_ALPHA);
    // `[2026-12-25]` 动态高屏实际画布高 > DESIGN_H：遮罩必须按 builder.height 铺满，否则顶栏留白。
    const fullH = builder.height;
    // `[2026-12-25]` 右上角微信胶囊留空（仅真机带胶囊避让量时开角洞；harness/node 无胶囊 ⇒ 整屏铺满）。
    let kx = DESIGN_W;
    let ky = fullH;
    if (snap.capsuleBottom > 0) {
        const capsuleBottomY = fullH - snap.capsuleBottom + SAFE_EDGE_MARGIN;
        ky = Math.max(0, capsuleBottomY - TUTORIAL_CAPSULE_CLEAR.padBottom);
        kx = Math.max(0, DESIGN_W - TUTORIAL_CAPSULE_CLEAR.w);
    }

    // ── 遮罩进独立容器：Cocos 容器子树恒在默认 Graphics/BlitLayerUI/Labels 之上 ⇒ 连 HUD 文字与位图
    //    腿一并压住（旧在默认层里发矩形，真机 HUD 文字/位图仍浮在遮罩上）。──
    builder.beginContainer(TUTORIAL_MASK_SCOPE_ID);
    // ── 4 矩形零分配遮罩：挖洞框四周各一块（上 / 下 / 左 / 右），无洞则铺满全屏；均扣除胶囊留空角 ──
    if (!hasHole) {
        emitMaskRect(builder, 0, 0, DESIGN_W, fullH, kx, ky, fullH, maskFill);
    } else {
        const x0 = Math.max(0, hx - TUTORIAL_HOLE_PAD);
        const y0 = Math.max(0, hy - TUTORIAL_HOLE_PAD);
        const x1 = Math.min(DESIGN_W, hx + hw + TUTORIAL_HOLE_PAD);
        const y1 = Math.min(fullH, hy + hh + TUTORIAL_HOLE_PAD);
        if (y0 > 0) emitMaskRect(builder, 0, 0, DESIGN_W, y0, kx, ky, fullH, maskFill);
        if (y1 < fullH) emitMaskRect(builder, 0, y1, DESIGN_W, fullH - y1, kx, ky, fullH, maskFill);
        if (x0 > 0) emitMaskRect(builder, 0, y0, x0, y1 - y0, kx, ky, fullH, maskFill);
        if (x1 < DESIGN_W) emitMaskRect(builder, x1, y0, DESIGN_W - x1, y1 - y0, kx, ky, fullH, maskFill);

        // ── 挖洞框：引导蓝描边（暗区连点 ≥2 次 ⇒ 脉冲高亮；reduceMotion 静态加粗加亮） ──
        const pulse = snap.tutorialPulse;
        let frameW = 3;
        let frameAlpha = 0.92;
        if (pulse > 0) {
            if (snap.reduceMotion) {
                frameW = 6;
                frameAlpha = 1;
            } else {
                const s = Math.sin(Math.PI * pulse);
                frameW = 3 + 3 * s;
                frameAlpha = 0.92 + 0.08 * s;
            }
        }
        builder.rect(x0, y0, x1 - x0, y1 - y0, {
            stroke: withAlpha(palette.hintBlue, frameAlpha),
            lineWidth: frameW,
            radius: TUTORIAL_HOLE_RADIUS,
        });
    }
    builder.endContainer();

    const text = tutorialCopy(scene, step);
    const showSkip = skipVisible(snap);
    if (text === '' && !showSkip) return;

    // ── 前景容器（排在遮罩容器之后）：气泡 9-slice 位图（容器内 blit 在 graphics 之下）→ 箭头/跳过 → 文字 ──
    builder.beginContainer(TUTORIAL_HUD_SCOPE_ID);
    // ── 提示泡（≥28px；底区自动翻框上方；9-slice 缺图回退暖木圆角泡） ──
    if (text !== '') {
        const font = UI_FONT.body;
        const textW = estimateLabelWidth(text, font);
        const rawW = textW + TUTORIAL_BUBBLE_PAD_X;
        const bw = rawW < TUTORIAL_BUBBLE_MIN_W ? TUTORIAL_BUBBLE_MIN_W
            : rawW > TUTORIAL_BUBBLE_MAX_W ? TUTORIAL_BUBBLE_MAX_W : rawW;
        const bh = TUTORIAL_BUBBLE_H;
        // 水平对准挖洞框中心，夹在屏内安全边距。
        const anchorCx = hasHole ? hx + hw / 2 : DESIGN_W / 2;
        const maxX = DESIGN_W - 16 - bw;
        let bx = anchorCx - bw / 2;
        if (bx < 16) bx = 16;
        if (bx > maxX) bx = maxX;
        // 底区（挖洞中心 y 偏低）/ Scene 1 步 4（底槽）⇒ 气泡翻到框**上方**（y-up：更大 y）；
        // 顶区（如步 1 闹钟）⇒ 放框**下方**（更小 y），并钳在 `[16, fullH - bh - 16]` 内。
        const holeCenterY = hy + hh / 2;
        const flipAbove = step === 4 || holeCenterY < fullH * 0.45;
        let by: number;
        if (!hasHole) {
            by = fullH * 0.42;
        } else {
            const aboveY = hy + hh + TUTORIAL_HOLE_PAD + TUTORIAL_BUBBLE_GAP;
            const belowY = hy - TUTORIAL_HOLE_PAD - TUTORIAL_BUBBLE_GAP - bh;
            by = flipAbove ? aboveY : belowY;
        }
        by = Math.max(16, Math.min(fullH - bh - 16, by));
        const cx = bx + bw / 2;
        const cy = by + bh / 2;
        if (menuBitmapReady(MENU_TEXTURES.hintBubble9s)) {
            builder.blit(MENU_TEXTURES.hintBubble9s, bx, by, bw, bh, { fx: TUTORIAL_BUBBLE_SLICE });
        } else {
            builder.rect(bx, by + 3, bw, bh, {
                fill: withAlpha(palette.shadowInk, 0.28),
                radius: bh / 2,
            });
            builder.rect(bx, by, bw, bh, {
                fill: palette.woodFace,
                stroke: palette.woodEdge,
                lineWidth: 3,
                radius: bh / 2,
            });
        }
        // ── `[2026-12-25]` 明显箭头：自气泡朝向挖洞框一侧的边沿伸出，金轴 + 暗边三角头直指目标 ──
        if (hasHole) {
            const dir = by > hy + hh ? -1 : 1; // 气泡在挖洞上方 ⇒ 向下指
            const tx = Math.max(bx + 24, Math.min(bx + bw - 24, hx + hw / 2));
            const edgeY = dir < 0 ? by : by + bh;
            const shaftEnd = edgeY + dir * TUTORIAL_ARROW_SHAFT_LEN;
            const apexY = shaftEnd + dir * TUTORIAL_ARROW_HEAD_H;
            builder.rect(tx - TUTORIAL_ARROW_SHAFT_HALF_W, Math.min(edgeY, shaftEnd),
                TUTORIAL_ARROW_SHAFT_HALF_W * 2, TUTORIAL_ARROW_SHAFT_LEN, {
                    fill: WOOD_CONTROL_INK.goldAccent,
                });
            builder.polygon3(
                tx - TUTORIAL_ARROW_HEAD_HALF_W, shaftEnd,
                tx + TUTORIAL_ARROW_HEAD_HALF_W, shaftEnd,
                tx, apexY,
                {
                    fill: WOOD_CONTROL_INK.goldAccent,
                    stroke: WOOD_CONTROL_INK.walnutInset,
                    lineWidth: 2,
                },
            );
        }
        builder.text(cx, cy, text, {
            fill: WOOD_CONTROL_INK.cancelText,
            font,
            align: 'center',
            baseline: 'middle',
        });
    }
    // ── 右上角轻「跳过」（仅场景 1 步 1–6；与设置齿轮同高，随 hudDy 上移） ──
    if (showSkip) {
        const r = TUTORIAL_SKIP_RECT;
        const skipY = tutorialSkipCenterY(snap.hudDy) - r.h / 2;
        builder.rect(r.x, skipY, r.w, r.h, {
            fill: withAlpha(WOOD_CONTROL_INK.walnutInset, 0.82),
            stroke: withAlpha(WOOD_CONTROL_INK.goldAccent, 0.75),
            lineWidth: 1.5,
            radius: r.h / 2,
        });
        builder.text(r.x + r.w / 2, skipY + r.h / 2, '跳过', {
            fill: WOOD_CONTROL_INK.contentText,
            font: TUTORIAL_SKIP_FONT,
            align: 'center',
            baseline: 'middle',
        });
    }
    builder.endContainer();
}
