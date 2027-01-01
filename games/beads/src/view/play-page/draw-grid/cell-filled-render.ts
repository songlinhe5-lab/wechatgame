/**
 * 棋盘绘制切片 4/6（[WXG-T-1401 · Wave F2 v1.1] spec §3.1）：`filled` 格绘制与尾态环组
 * （原宿主 L911–1078 逐字搬入）：底图 tile、坑底、抬起分离影、`drawFilledBead`、
 * M1 落座微光、J1 暖白高光、M4 融釉罩、挡路豆折角、`cwFlash`、`lock`、相 A `named`、
 * G7 `denied`、引导蓝环、闲置提示环。学徒 1 阶角标按 spec 由宿主 `draw-grid.ts` 在
 * `idleBoard && snap.apprenticeRank === 1` 时统一调 `base-helpers`（本格命令序末位，等价）。
 *
 * 依赖红线（spec §3.2）：⛔ 零同级 runtime 互引（仅 `import type` base-helpers 契约类型）、
 * ⛔ 严禁反引 `../draw-grid.js`；tuning 直连 `../../../config/tuning/<subfile>.js`（禁 barrel）。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { COLOR_WAVE_GLAZE_ALPHA, COLOR_WAVE_LOCK_RING_ALPHA, COLOR_WAVE_RING_ALPHA, COLOR_WAVE_RING_LINEWIDTH } from '../../../config/tuning/motion-wave.js';
import { SIEVE_RASTER_CELL_WINDOW_MS, SIEVE_RASTER_START_DELAY_MS, SIEVE_RASTER_SWEEP_MS } from '../../../config/tuning/motion-solver.js';
import { IRON_PARCHMENT_INK, WOOD_CONTROL_INK } from '../../../config/wood-palette.js';
import { DENIED_PRESS_SHAKE_PX, DENIED_RING_LINEWIDTH } from '../../../config/tuning/motion-hint.js';
import { TILE_BLEED } from '../../../config/tuning/board.js';
import type { BeadsSnapshot } from '../../../game/state.js';
import { drawEmptySocket, drawFilledBead, drawStateRing, drawTargetTile } from '../../bead-render.js';
import { drawIronedBeadCell } from '../../gallery-artwork-frame.js';
import { BEAD_HIGHLIGHT_HEX, VFX_WARM_WHITE, beadColorOf, cueInkOf, withAlpha, type BeadInks, type BeadsPalette } from '../../palette.js';
import { drawSlotCornerBrackets, HINT_EFFECT_FLAGS } from '../../locate-vfx.js';
import { drawIdleHintRing, drawLiftShadowOn, hintAlpha, ringFitRadius, ringFitSize } from '../shared.js';
import type { FilledCellEval, GridFrameCtx } from './base-helpers.js';

/** `[WXG-T-1350 · M1]` 落座 `surface-sheen` 斜掠高光四边形 scratch（8 float，热路径零分配）。 */
const glintSheenPts: number[] = new Array(8).fill(0);
/** `[WXG-T-1517 · 3A]` 挑色盘正位置珠面 45° 双带光栅斜条 scratch（8 float，热路径零分配）。 */
const rasterBandPts: number[] = new Array(8).fill(0);

/** 查当前格 `(r, c)` 是否落在挑色盘正位置光栅队列，若在则返回局部扫光进度 `u ∈ (0,1)` 否则 `-1`。 */
function sieveRasterProgressAt(snap: BeadsSnapshot, r: number, c: number): number {
    const elapsed = snap.sieveRasterElapsedMs;
    const count = snap.sieveRasterCount;
    if (count <= 0 || elapsed < SIEVE_RASTER_START_DELAY_MS || snap.reduceMotion) return -1;
    const t = elapsed - SIEVE_RASTER_START_DELAY_MS;
    if (t >= SIEVE_RASTER_SWEEP_MS) return -1;
    const list = snap.sieveRasterCells;
    let found = false;
    for (let k = 0; k < count; k++) {
        if (list[k * 2] === r && list[k * 2 + 1] === c) { found = true; break; }
    }
    if (!found) return -1;
    const staggerSpan = Math.max(1, SIEVE_RASTER_SWEEP_MS - SIEVE_RASTER_CELL_WINDOW_MS);
    const diagNorm = (r + c - snap.sieveRasterMinDiag) / Math.max(1, snap.sieveRasterSpanDiag);
    const localT = t - diagNorm * staggerSpan;
    if (localT <= 0 || localT >= SIEVE_RASTER_CELL_WINDOW_MS) return -1;
    return localT / SIEVE_RASTER_CELL_WINDOW_MS;
}

/** 绘制单条夹在珠面内缩正方形内的 45° 斜向高光带（零分配）。 */
function drawClippedRasterBand(
    builder: RenderModelBuilder,
    cx: number,
    cy: number,
    half: number,
    offset: number,
    bandW: number,
    fill: string,
): void {
    const s = Math.max(-half, offset - bandW);
    const e = Math.min(half, offset + bandW);
    if (e <= s) return;
    rasterBandPts[0] = cx + s;
    rasterBandPts[1] = cy - half;
    rasterBandPts[2] = cx + e;
    rasterBandPts[3] = cy - half;
    rasterBandPts[4] = cx + Math.min(half, e + half * 0.55);
    rasterBandPts[5] = cy + half;
    rasterBandPts[6] = cx + Math.max(-half, s + half * 0.55);
    rasterBandPts[7] = cy + half;
    builder.polygon(rasterBandPts, { fill }, 8);
}

/** `filled` 格分支后半（原宿主 L911–1078）：只读 `ev` / `ctx` 发射绘制命令，零新增分配。 */
export function renderFilledCell(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    palette: BeadsPalette,
    inks: BeadInks,
    ctx: GridFrameCtx,
    ev: FilledCellEval,
    i: number,
    j: number,
    cell: BeadsSnapshot['cells'][number],
    bx: number,
    cy: number,
    idleBoard: boolean,
): void {
    const {
        tileOpts, hideBoard, hideBeads, dimMix, activeColor, beadDrawInset,
        boardScale, ironState, settleGlint, focusInk, blockCueOn, blockRingA, cue, solverHintA,
    } = ctx;
    const { popProgress, cwFlash, named, deniedP, fuseP, sx, sy, groupLift, dropLift, glHidden, flightHidden, impactFlashA, ironGlowA, detentDy, beadColor } = ev;
    const opts = ev.opts;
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
    // `[WXG-T-1428 · spec §3.3]` 错填左右阻尼微抖（±6px，两端归零；D1 静态无位移）。
    const deniedShakeX = deniedP > 0 && !snap.reduceMotion
        ? DENIED_PRESS_SHAKE_PX * Math.sin(deniedP * Math.PI * 4) * (1 - deniedP)
        : 0;
    if (!glHidden && !flightHidden && !hideBeads) {
        const by = sy + detentDy;
        drawFilledBead(builder, sx + deniedShakeX, by, beadColor, opts);
        // `[WXG-T-1489]` Layer 1 · 入钉聚光（GPU 激活时撤掉白方块与大实心白圆，收紧到 0–55ms 形态贴合反光）；
        // Canvas2D 兜底（gpuVfxActive=false）保持既有逐字节口径。
        if (popProgress > 0 && !snap.reduceMotion) {
            if (ctx.gpuVfxActive) {
                if (popProgress < 0.46) {
                    const u = popProgress / 0.46;
                    const gc = snap.gridCell;
                    if (!opts.hideHole && settleGlint === 'hole-seal') {
                        const gr = gc * (0.26 - 0.14 * u);
                        builder.circle(sx, by, gr, {
                            stroke: withAlpha(BEAD_HIGHLIGHT_HEX, 0.90 * (1 - u)),
                            lineWidth: 1.9,
                        });
                    } else {
                        const shift = (u - 0.35) * gc * 0.24;
                        glintSheenPts[0] = sx - gc * 0.32 + shift;
                        glintSheenPts[1] = by + gc * 0.08 + shift;
                        glintSheenPts[2] = sx - gc * 0.08 + shift;
                        glintSheenPts[3] = by + gc * 0.32 + shift;
                        glintSheenPts[4] = sx - gc * 0.03 + shift;
                        glintSheenPts[5] = by + gc * 0.29 + shift;
                        glintSheenPts[6] = sx - gc * 0.27 + shift;
                        glintSheenPts[7] = by + gc * 0.05 + shift;
                        builder.polygon(glintSheenPts, { fill: withAlpha(BEAD_HIGHLIGHT_HEX, 0.72 * (1 - u)) }, 8);
                    }
                    if (cell.beadColorIdx === cell.colorIdx) {
                        const pressK = Math.sin((Math.PI * Math.min(0.44, popProgress)) / 0.44);
                        builder.rect(sx - gc * 0.46, sy - gc * 0.46, gc * 0.92, gc * 0.92, {
                            stroke: withAlpha(palette.shadowInk, 0.44 * pressK),
                            lineWidth: 2.2,
                            radius: gc * 0.22,
                        });
                        builder.rect(sx - gc * 0.38, by - gc * 0.38, gc * 0.76, gc * 0.76, {
                            fill: withAlpha(palette.shadowInk, 0.16 * pressK),
                            radius: gc * 0.20,
                        });
                    }
                }
            } else {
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
        }
        // `[WXG-T-1285 · spec §3.5]` J1-1 触底暖白高光闪（仅 Canvas2D 兜底绘制；GPU 态交由三层卡扣消除白闪叠压）。
        if (!ctx.gpuVfxActive && impactFlashA > 0.005) {
            const flashHalf = (opts.size ?? snap.gridCell) * 0.35;
            builder.rect(sx - flashHalf, sy - flashHalf, flashHalf * 2, flashHalf * 2, {
                fill: withAlpha(BEAD_HIGHLIGHT_HEX, impactFlashA),
                radius: flashHalf * 0.8,
            });
        }
        // v10 熨贴片 A色 → 暖白高亮 → B色 罩层（双端无条件渲染，同容器 graphics 通道位于 bead blit 之上）。
        if (ironGlowA > 0.01) {
            const sz = (opts.size ?? snap.gridCell) * (opts.scaleX ?? 1);
            const half = sz * 0.44;
            builder.rect(sx - half, sy - half, half * 2, half * 2, {
                fill: withAlpha(IRON_PARCHMENT_INK.beadGlowFill, ironGlowA),
                stroke: withAlpha(IRON_PARCHMENT_INK.beadGlowStroke, ironGlowA * 0.72),
                lineWidth: 2,
                radius: half * 0.36,
            });
        }
        if (fuseP > 0) {
            // 四端同源烫豆原语：实色熔平 + 铁氟龙布纹 + 材质差异化工艺 + 3D 剪影倒角，
            // 叠加局内独有的拍 2 暖金熔锋与拍 3 缎面斜掠高光。
            const glazeSize = opts.size ?? (snap.gridPitch + TILE_BLEED * 2) * boardScale;
            const halfG = glazeSize / 2;
            const x0 = sx - halfG;
            const y0 = sy - halfG;
            const cols = snap.gridCols;
            const topVoid = i === 0 || snap.cells[(i - 1) * cols + j]!.void;
            const botVoid = i === snap.gridRows - 1 || snap.cells[(i + 1) * cols + j]!.void;
            const leftVoid = j === 0 || snap.cells[i * cols + (j - 1)]!.void;
            const rightVoid = j === cols - 1 || snap.cells[i * cols + (j + 1)]!.void;
            drawIronedBeadCell(
                builder, x0, y0, glazeSize, beadColorOf(inks, beadColor),
                fuseP, i, j, topVoid, botVoid, leftVoid, rightVoid, palette, snap.beadStyle,
            );
            if (fuseP < 1 && !snap.reduceMotion) {
                const heatWave = Math.sin(Math.PI * fuseP);
                if (heatWave > 0.01) {
                    builder.rect(x0, y0, glazeSize, glazeSize, {
                        fill: withAlpha(palette.woodSheen, heatWave * 0.42),
                        radius: 0,
                    });
                    builder.rect(x0, y0, glazeSize, glazeSize, {
                        fill: withAlpha(VFX_WARM_WHITE, heatWave * heatWave * 0.24),
                        radius: 0,
                    });
                }
            }
            if (ironState.active && ironState.stage === 3 && !snap.reduceMotion) {
                const diag = (i + j) / Math.max(1, snap.gridRows + snap.gridCols - 2);
                const band = Math.max(0, 1 - Math.abs(diag - (ironState.peelProgress * 1.32 - 0.16)) / 0.14);
                const sweepA = band * band * 0.48;
                if (sweepA > 0.005) {
                    builder.rect(x0, y0, glazeSize, glazeSize, {
                        fill: withAlpha(VFX_WARM_WHITE, sweepA),
                        radius: 0,
                    });
                }
            }
        }
    }
    // [WXG-T-1146 §3.3] tray 锚选中色在盘面已无可填空格 ⇒ 对占据目标色格的异色「挡路豆」
    // 给极轻外沿脉冲（搬开即露洞读数）；环在珠体之上，与状态环同层。
    if (
        HINT_EFFECT_FLAGS.trayBlockCueRing &&
        blockCueOn &&
        cell.colorIdx === activeColor &&
        (cell.beadColorIdx || cell.colorIdx) !== activeColor
    ) {
        // `[WXG-T-1446 · 方案 B]` 格角 L 形直角短框（不圈圆角珠面，与 `#6/#9/#11` 圆角方光环区隔），
        // 表达「底下是正确目标槽、只是上方被异色珠占据」；适度提亮线宽与闪烁 α（0.44–0.94）保证可读。
        const bracketA = Math.min(0.95, blockRingA * 1.38);
        drawSlotCornerBrackets(builder, bx, cy, snap.gridPitch, withAlpha(focusInk, bracketA), 2.0);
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
        drawStateRing(builder, bx, cy, ringFitSize(snap.gridCell, COLOR_WAVE_RING_LINEWIDTH, snap.gridPitch), cueInk, cwFlash * COLOR_WAVE_RING_ALPHA, COLOR_WAVE_RING_LINEWIDTH);
    }
    // [T-244 十八批] `lock` 档：该色已齐 ⇒ 常驻弱环（无任何往复、无时长；齐了就一直在）。
    // [WXG-T-1211] 墨同批改 `cueInkOf`；α 0.5 与线宽默认 2 不动（常驻不能抢读感）。
    // `[WXG-T-1424 · 裁定 B]` 外缘按格距钳位（邻格留 2px 槽隙）。
    if (cue === 'lock' && ((snap.colorLockedMask >> (cell.beadColorIdx || cell.colorIdx)) & 1) !== 0) {
        drawStateRing(builder, bx, cy, ringFitSize(snap.gridCell, 2, snap.gridPitch), cueInkOf(inks, cell.colorIdx), COLOR_WAVE_LOCK_RING_ALPHA);
    }
    // 相 A 状态环：叠在珠体之上（同 `wrong` / `hint` 判例，最顶层）。
    // 候选 I 墨 = `palette.slotBorder`（§1.6.2a）⇒ 非 danger/hint 色，不抢玩法语义。
    if (named) {
        drawStateRing(builder, bx, cy, ringFitSize(snap.gridCell, 2, snap.gridPitch), palette.slotBorder, solverHintA);
    }
    // `[WXG-T-1428 · spec §3.3]` + `[WXG-T-1434]` 错填：圆形珊瑚红描边 + 奶油白 `×` 交叉线；
    // D1 静态红圆环（0 往复）。
    if (deniedP > 0) {
        if (snap.reduceMotion) {
            const rr = ringFitRadius(snap.gridCell / 2, DENIED_RING_LINEWIDTH, snap.gridPitch);
            builder.circle(bx, cy, rr, {
                stroke: withAlpha(palette.danger, 1),
                lineWidth: DENIED_RING_LINEWIDTH,
            });
        } else {
            const da = Math.sin(deniedP * Math.PI);
            const dx = bx + deniedShakeX;
            const rr = ringFitRadius(snap.gridCell / 2, 3, snap.gridPitch);
            builder.circle(dx, cy, rr, {
                stroke: withAlpha(palette.danger, da * 0.95),
                lineWidth: 3,
            });
            const cr = snap.gridCell * 0.22;
            const crossInk = withAlpha(VFX_WARM_WHITE, da * 0.92);
            builder.line(dx - cr, cy - cr, dx + cr, cy + cr, crossInk, 3);
            builder.line(dx - cr, cy + cr, dx + cr, cy - cr, crossInk, 3);
        }
    }
    // [WXG-T-1153 · TODO-FLOW-06] Step 0 / Step 2a 目标 = **盘面错位珠**（有珠格）：
    // `hint` 蓝环（[WXG-T-1173 划线] 外扩脉冲示意环已删，呼吸蓝环保留）。
    // ⛔ 门 `snap.onboarding` ⇒ 非引导帧零新增图元（金样默认帧逐字节不变）。
    if (snap.onboarding && i === snap.hintRow && j === snap.hintCol) {
        drawStateRing(builder, bx, cy, ringFitSize(snap.gridCell, 2, snap.gridPitch), palette.hintBlue, hintAlpha(snap.pulseClock, snap.reduceMotion));
    }
    // [WXG-T-1173 · spec §3.5] 闲置代表珠（错位珠）：[2026-12-20] 双档 A/B 闲置提示环
    // 叠在珠体之上，与其余状态环同层；⛔ 不改 `dimMix` / `lift`。
    // 学徒 1 阶四角角标由宿主在本函数返回后按 `idleBoard && apprenticeRank === 1` 补发
    // （本格命令序末位，发射序不变，spec §3.1 切片 4 分工）。
    if (idleBoard) {
        drawIdleHintRing(builder, bx, cy, snap.gridCell, palette, snap.pulseClock, snap.reduceMotion, snap.hintStyleTier, snap.gridPitch);
    }
    // `[WXG-T-1517 · 3A]` 挑色盘正位置珠面 45° 双带瓷釉光栅 + 细微水平光栅纹理线（零分配；静息态零图元）。
    const rasterU = sieveRasterProgressAt(snap, i, j);
    if (rasterU > 0) {
        const half = snap.gridCell * 0.42;
        const env = Math.sin(Math.PI * rasterU);
        const offset = (rasterU * 2.5 - 1.25) * half;
        // 主高光带 + 副谐波细带
        drawClippedRasterBand(builder, bx, cy, half, offset, snap.gridCell * 0.14, withAlpha(VFX_WARM_WHITE, 0.68 * env));
        drawClippedRasterBand(builder, bx, cy, half, offset - snap.gridCell * 0.20, snap.gridCell * 0.055, withAlpha(BEAD_HIGHLIGHT_HEX, 0.48 * env));
        // 细微水平光栅纹理线（3 道，强化光栅工艺感而非实心白块）
        const scanStroke = withAlpha(WOOD_CONTROL_INK.goldAccent, 0.36 * env);
        for (let ln = -1; ln <= 1; ln++) {
            const ly = cy + ln * half * 0.48;
            builder.line(bx - half * 0.85, ly, bx + half * 0.85, ly, scanStroke, 1.0);
        }
        // 珠缘暖金细亮框
        builder.rect(bx - half, cy - half, half * 2, half * 2, {
            stroke: withAlpha(WOOD_CONTROL_INK.goldAccent, 0.72 * env),
            lineWidth: 1.8,
            radius: Math.max(2, half * 0.38),
        });
    }
}
