/**
 * 棋盘网格绘制宿主（WXG-T-1380 / WXG-T-1401）：仅公开 `drawGrid` 的帧级包络编排
 * （底图 → 格循环 → 叠层），绘制实现拆在 `./draw-grid/` 六子片；⛔ 反向 import 宿主。
 * 绘序与 Base 逐字节等价（ui-golden / ux03 门）；热路径零分配（模块级复用槽）、零裸 hex。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { BEAD_SIZE_SMALL, beadStyleHoleGauge } from '../../config/tuning/bead-style.js';
import { BEAD_DRAW_INSET, BEAD_DRAW_INSET_SMALL } from '../../config/tuning/visual.js';
import { COLOR_WAVE_COL_DELAY_MS, COLOR_WAVE_MS, COLOR_WAVE_SWEEP_MS, IRON_FRAME_FIT_SCALE, colorWaveColDelayMs } from '../../config/tuning/motion-wave.js';
import { IRON_GLOW_TOTAL_MS, solverSequenceMs } from '../../config/tuning/motion-solver.js';
import { WRONG_SHAKE_PX } from '../../config/tuning/motion-feedback.js';
import { liveVisibleXMaxVal, liveVisibleXMinVal } from '../../config/tuning/layout.js';
import { DBG_HIDE_BEADS, DBG_HIDE_BOARD } from '../../config/debug-flags.js';
import type { BeadsSnapshot } from '../../game/state.js';
import type { FillPopEnvelope, TargetTileOptions } from '../bead-render.js';
import { endpointOf, type BeadInks, type BeadsPalette } from '../palette.js';
import { ironFinaleEnvelope, solverHintAlpha, waveWindowMs, type IronFinaleState, type WaveEnvelope } from '../scene-vfx.js';
import { resolveBeadIronGlazeAlpha, resolveBeadMaterialImpact, resolveBeadSettleGlint } from '../../config/bead-material-feedback.js';
import { DEFAULT_VFX_THEME, type VfxTheme } from '../../config/vfx-themes.js';
import { selectLiftScale } from './shared.js';
import { drawGridPreBase, focusBlockRingAlpha, idleRingForBoard, type GridFrameCtx } from './draw-grid/base-helpers.js';
import { drawCellEmpty, drawCellLocked } from './draw-grid/cell-empty-locked.js';
import { deniedProgressAt, evalFilledCell } from './draw-grid/cell-filled-draft.js';
import { renderFilledCell } from './draw-grid/cell-filled-render.js';
import { drawGridOverlaysLocate } from './draw-grid/overlays-locate.js';
import { drawGridOverlaysFinale } from './draw-grid/overlays-finale.js';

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

// 帧级共享槽（模块级复用，每帧入口全字段覆写，守 K-258；六子片只读 ctx）。
const popScratch: FillPopEnvelope = { scale: 1, contactAlpha: 0, contactWidth: 0, shadowAlpha: 0, shadowDy: 0 };
const waveScratch: WaveEnvelope = { scale: 1, dy: 0, active: false };
const tileOptsScratch: { -readonly [K in keyof TargetTileOptions]: TargetTileOptions[K] } = { maskGauge: 'holed', styleId: '' };
const gridCtx: GridFrameCtx = {
    pop: popScratch, wave: waveScratch, tileOpts: tileOptsScratch, ironOn: false, ironSettled: false, ironState: ironStateScratch,
    boardX0: 0, boardY0: 0, boardW: 0, boardH: 0, boardCx: 0, boardCy: 0, boardScale: 1,
    cue: 'pulse', cwT: -1, cwWindow: 0, cwFlashDelay: 0, cwColor: 0, solverN: 0, solverT: -1, solverHintA: 0,
    sizeSmall: false, beadDrawInset: 0, dimMix: 0, activeColor: -1, dimOn: false, focusInk: '',
    blockCueOn: false, blockRingA: 0, liftScale: 1, groupLastRank: 0, hideBoard: false, hideBeads: false,
    settleGlint: 'hole-seal', ironGlazeMax: 0, impactRingGold: false, gpuVfxActive: false,
    boardFlightCount: 0, bfMinR: 0, bfMaxR: -1, bfMinC: 0, bfMaxC: -1,
};

export function drawGrid(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    palette: BeadsPalette,
    inks: BeadInks,
    theme: VfxTheme = DEFAULT_VFX_THEME,
    gpuVfxActive = false,
): void {
    // G1 `vfx_fill_pop` / G4 `wave` 复用槽：入口全字段复位（整帧共用，热路径零分配）。
    // D1（`reduceMotion`）：G4 整条关停（§1.6.4，合法性 = 结算面板本身即信息通道 A6）。
    // [WXG-T-1164] 旧 G4 逐列弹跳退役，过关窗改挂 4 拍烫熨（`ironFinaleEnvelope` 消费同一条
    // `waveProgress`）；`wave` 槽留给单色齐备 `cwT` 提示（与 ux-spec §5 / assets-spec §1.6.4 同步）。
    const pop = popScratch;
    const wave = waveScratch;
    pop.scale = 1; pop.contactAlpha = 0; pop.contactWidth = 0; pop.shadowAlpha = 0; pop.shadowDy = 0;
    wave.scale = 1; wave.dy = 0; wave.active = false;
    // `[WXG-T-1164 · TODO-AV-01]` 烫熨演出状态（循环外建槽，热路径零分配；包络每帧全字段覆写）。
    // **静态默认门**：`waveProgress === 0 && !ironFused` ⇒ `ironOn = false` ⇒ 下游全走原分支，
    // 命令流逐字节不变（封箱 / 金样红线 S4-3）。
    const ironOn = snap.waveProgress > 0 || snap.ironFused;
    const ironState = ironStateScratch;
    // 无条件调用（[T-Fix-03]）：`waveProgress ≤ 0` 分支由包络自身把全字段归零，
    // 与模块级 scratch 组合 ⇒ 静态帧零分配且无跨帧残值。
    ironFinaleEnvelope(snap.waveProgress, snap.reduceMotion, ironState, snap.ironFinaleGrand !== false);
    const ironSettled = !ironState.active && snap.ironFused && !snap.reduceMotion;
    const boardScale = ironState.active ? ironState.liftScale : ironSettled ? IRON_FRAME_FIT_SCALE : 1;
    const boardW = snap.gridPitch * (snap.gridCols - 1) + snap.gridCell;
    const boardH = snap.gridPitch * (snap.gridRows - 1) + snap.gridCell;
    const boardX0 = snap.gridLeft;
    const boardY0 = snap.gridTop - boardH;
    const boardCx = boardX0 + boardW / 2;
    const boardCy = snap.gridTop - boardH / 2;
    // 单色齐备提示（jump/pulse/lock/off）：`jump` 复 `waveEnvelope`（位移，D1 关停）；`pulse` 只走
    // α 不关停；错峰 = 列号（从左到右）；`cwTotalMs` 与 `FeedbackFx._colorWaveTotalMs()` 同值。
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
    const solverDur = snap.solverPowerupKind === 'windowRestore' ? IRON_GLOW_TOTAL_MS : solverSequenceMs(solverN);
    const solverT = solverN > 0 && snap.solverProgress > 0 ? snap.solverProgress * solverDur : -1;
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
    // `[WXG-T-254 / ADR-0030 S5′-2]` L0 底 tile 复用槽（盘面族专用；托盘槽 ⛔ 不传）：命中时
    // `drawTargetTile` 一条 blit 兼任 B0 + 格面槽 ⇒ 本格不再调 `drawEmptySocket`；档位与珠/槽同一把尺。
    const tileOpts = tileOptsScratch;
    tileOpts.maskGauge = beadStyleHoleGauge(snap.beadStyle);
    tileOpts.styleId = snap.beadStyle;
    tileOpts.dimMix = 0;
    // Focus Dim 已退役（WXG-T-1176）：`dimMix` 恒 0；`dimOn`/`focusInk` 仍作呼吸环/挡路环门
    //（无锚 ⇒ `activeColorIdx = -1` ⇒ 门全关 ⇒ 静态默认帧零图元漂移）。
    const activeColor = snap.activeColorIdx;
    const dimOn = activeColor > 0;
    const dimMix = 0;
    // 同色呼吸环 / 挡路豆轻提示的墨（主角色 `lit` 端点，循环外一次派生）。
    const focusInk = dimOn ? endpointOf(inks, activeColor).lit : '';
    const blockCueOn =
        // `[WXG-T-1154 · P1-1]` `activeColor <= 30`：越界色号 `1 << n` 回绕 ⇒ 误开挡路提示。
        // [WXG-T-1206 · spec §3.4-3] ~~`snap.traySelected >= 0 &&`~~ **单侧门已撤**（K-053 划线留档）：
        // 托盘选中与盘面选中两种形态下，0 空格时均透视占据目标格的「挡路豆」。
        // `[WXG-T-1446]` 改走 `selectedIdleFired` 学徒阶梯延时，避免点击瞬间全盘闪烁抢焦点。
        dimOn && snap.selectedIdleFired && activeColor <= 30 && (snap.emptyColorMask & (1 << activeColor)) === 0;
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
    // 帧级共享槽全字段覆写（模块级 `gridCtx` 复用；`boardFlight*` 由 `drawGridPreBase` 回填）。
    const ctx = gridCtx;
    ctx.ironOn = ironOn; ctx.ironSettled = ironSettled; ctx.ironState = ironState;
    ctx.boardX0 = boardX0; ctx.boardY0 = boardY0; ctx.boardW = boardW; ctx.boardH = boardH;
    ctx.boardCx = boardCx; ctx.boardCy = boardCy; ctx.boardScale = boardScale;
    ctx.cue = cue; ctx.cwT = cwT; ctx.cwWindow = cwWindow; ctx.cwFlashDelay = cwFlashDelay; ctx.cwColor = cwColor;
    ctx.solverN = solverN; ctx.solverT = solverT; ctx.solverHintA = solverHintA;
    ctx.sizeSmall = sizeSmall; ctx.beadDrawInset = beadDrawInset;
    ctx.dimMix = dimMix; ctx.activeColor = activeColor; ctx.dimOn = dimOn; ctx.focusInk = focusInk;
    ctx.blockCueOn = blockCueOn; ctx.blockRingA = blockRingA;
    ctx.liftScale = liftScale; ctx.groupLastRank = groupLastRank;
    ctx.hideBoard = hideBoard; ctx.hideBeads = hideBeads;
    ctx.settleGlint = settleGlint; ctx.ironGlazeMax = ironGlazeMax; ctx.impactRingGold = impactRingGold; ctx.gpuVfxActive = gpuVfxActive;
    ctx.boardFlightCount = 0; ctx.bfMinR = 0; ctx.bfMaxR = -1; ctx.bfMinC = 0; ctx.bfMaxC = -1;
    // 格循环前底图层（告急宽光晕 → 抬升投影 → 剪影描边 → 落盘飞行包围盒 → 残局多点暖纸亮晕）。
    drawGridPreBase(builder, snap, palette, ctx);
    const visXMin = liveVisibleXMinVal();
    const visXMax = liveVisibleXMaxVal();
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
                cx < visXMin - snap.gridPitch ||
                cx > visXMax + snap.gridPitch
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
                drawCellLocked(builder, snap, palette, bx, cy, ctx, deniedProgressAt(snap, i, j));
                continue;
            }

            if (cell.state === 'empty') {
                drawCellEmpty(builder, snap, palette, inks, ctx, i, j, cell, cx, bx, cy, isWrong, idleBoard);
                continue;
            }

            // Filled bead：前半纯计算 + `beadDraft` 填充（draft 切片），后半绘制（render 切片），
            // 学徒 1 阶角标按 spec §3.1 切片 4 由宿主在本格命令序末位补发（发射序与 Base 等价）。
            renderFilledCell(
                builder, snap, palette, inks, ctx,
                evalFilledCell(snap, inks, ctx, i, j, cell, bx, cy),
                i, j, cell, bx, cy, idleBoard,
            );
        }
    }
    // 格循环后叠层：寻珠组（暗罩 → E1–E3 → 飞萤 → E5）→ 收尾组（M4 四拍 → DEBUG → 冲击）。
    drawGridOverlaysLocate(builder, snap, palette, inks, ctx, gpuVfxActive);
    drawGridOverlaysFinale(builder, snap, palette, inks, theme, ctx, gpuVfxActive);
}
