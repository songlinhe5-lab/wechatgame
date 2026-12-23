/**
 * 棋盘绘制切片 2/6（[WXG-T-1401 · Wave F2 v1.1] spec §3.1）：`locked` / `empty` 格分支绘制
 * （原宿主 L560–669 逐字搬入）与分支独占工具 `drawFocusTargetRing` / `wrongFlashAlpha`。
 *
 * 依赖红线（spec §3.2）：⛔ 零同级 runtime 互引（仅 `import type` base-helpers 契约类型）、
 * ⛔ 严禁反引 `../draw-grid.js`；tuning 直连 `../../../config/tuning/<subfile>.js`（禁 barrel）。
 * 热路径零分配（复用循环外 `ctx.tileOpts` / `ctx.dimMix` 整型槽）、零裸 hex、命令序与 Base 等价。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { DENIED_RING_LINEWIDTH, FOCUS_RING_STYLES, HINT_STYLE_TIER, type HintStyleTier } from '../../../config/tuning/motion-hint.js';
import { WRONG_FADE_IN_MS, WRONG_FX_MS, WRONG_FADE_OUT_MS, WRONG_HOLD_MS } from '../../../config/tuning/motion-feedback.js';
import type { BeadsSnapshot } from '../../../game/state.js';
import { BEAD_CARD, drawEmptySocket, drawGhostSymbol, drawLockedBead, drawStateRing, drawTargetTile } from '../../bead-render.js';
import { withAlpha, type BeadInks, type BeadsPalette } from '../../palette.js';
import { deniedPressScale } from '../../scene-vfx.js';
import { bodyFont } from '../../ui-theme.js';
import { breathe, drawIdleHintRing, hintAlpha } from '../shared.js';
import type { GridFrameCtx } from './base-helpers.js';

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

/** `locked` 格分支（原宿主 L560–579）：平铺锁珠 + 45° 叉线；G7 轻压 `deniedP` 由宿主算好传入。 */
export function drawCellLocked(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    palette: BeadsPalette,
    bx: number,
    cy: number,
    ctx: GridFrameCtx,
    deniedP: number,
): void {
    // Locked bead: flat locked fill + 45° hatch (§1.2) — no highlight, no symbol.
    // G7 轻压（WXG-T-152 / §1.6.7）：locked 无垫 ⇒ scale 走 `size` 形参即安全通道
    //（只缩不胀 ⇒ 零重叠）；D1 退为 1px `slot_border` 静态环（game 侧 120ms 清）。
    // `[WXG-T-1119]` 锁珠同样是珠体 ⇒ 隐珠一并跳过；反馈环保留（属语义层，不属 blit 负载）。
    if (!ctx.hideBeads) {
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
}

/** `empty` 格分支（原宿主 L581–669）：B0 底图 + 挖坑 + 幽灵符号 + 状态环组。 */
export function drawCellEmpty(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    palette: BeadsPalette,
    inks: BeadInks,
    ctx: GridFrameCtx,
    i: number,
    j: number,
    cell: BeadsSnapshot['cells'][number],
    cx: number,
    bx: number,
    cy: number,
    isWrong: boolean,
    idleBoard: boolean,
): void {
    const { tileOpts, dimMix, activeColor, dimOn, focusInk, hideBoard, beadDrawInset } = ctx;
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
    if (!hideBoard && !tileMerged) {
        // 空格 = 在这张底图上**挖洞**（pit 内缩 + 暗缘 + 下受光）；自带的亮 `base` 外块
        // 由 `tilePainted = true` 跳过。旧注释里的“E4 幽灵符号”已随 WXG-T-130 降档移除。
        // 坑外廓按「同格有豆时的珠体绘制边长」退一圈（用户裁定：坑恒小于珠、有豆时看不到坑）
        // ⇒ 珠体内缩基准与 `drawFilledBead` 同一把尺（满豆 / 小豆档共用 `beadDrawInset`）。
        // `[WXG-T-226 EP12-S4]` tint 臂档位驱动：与 `beadDrawInset` **同一把尺**
        // （`sizeSmall` ⇒ 无孔档），⛔ 不新增推导。托盘槽（`TRAY_SLOT`）**恒矢量**（§3.6）。
        // ⛔ `styleId` 必须与 `drawFilledBead` 同源（`snap.beadStyle`）：不传 ⇒ 恒用
        // `DEFAULT_BEAD_STYLE_ID` 的 mask，而**珠**用的是当前风格 ⇒ 换风格时「珠是新风格、槽是默认风格」
        // ⇒ 又一次「有珠 / 无珠不是一张图」。默认档下两者同值 ⇒ 本条对封箱**零影响**（可证）。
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
}
