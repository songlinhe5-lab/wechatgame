/**
 * 棋盘绘制切片 3/6（[WXG-T-1401 · Wave F2 v1.1] spec §3.1）：`filled` 格属性计算与
 * `beadDraft` 填充（原宿主 L671–910 逐字搬入，结果写入模块级预分配 `FilledCellEval` 槽）
 * + 单一消费者工具 `flightIndexForBoard` / `groupLandStep` / `solverIsNamed` /
 * `solverNamedIndex` / `deniedProgressAt`（原宿主 L1492–1534 与 L267–277）。
 *
 * 依赖红线（spec §3.2）：⛔ 零同级 runtime 互引（仅 `import type` base-helpers 契约类型）、
 * ⛔ 严禁反引 `../draw-grid.js`；tuning 直连 `../../../config/tuning/<subfile>.js`（禁 barrel）。
 * ux03-S6 守卫锚：起 = `evalFilledCell` 声明行、止 = 其后继 `flightIndexForBoard` 声明行
 * （⛔ 本注不得写含锚点括号原样，防 `indexOf` 误命中注释）；断言本切片函数体内
 * 无 `const draft =` 花括号字面量回流且必含 `const draft = beadDraft;`。
 */
import { beadStyleHoleGauge, isHolelessBeadStyle } from '../../../config/tuning/bead-style.js';
import { COLOR_WAVE_COL_DELAY_MS, COLOR_WAVE_FLASH_MS, COLOR_WAVE_LIFT_PX, IRON_BULGE_RATIO, WAVE_BEAD_LOD_LAYERS } from '../../../config/tuning/motion-wave.js';
import { GROUP_LAND_DROP_PX, IRON_GLOW_BAND_GAP_MS, IRON_GLOW_BEAD_MS, IRON_GLOW_OUTSIDE_DELAY_MS, IRON_GLOW_START_MS } from '../../../config/tuning/motion-solver.js';
import { SELECT_LIFT_ANGLE, SELECT_LIFT_PX } from '../../../config/tuning/motion-feedback.js';
import { FLIGHT_KIND_BOARD_TO_TRAY, FLIGHT_POOL_MAX } from '../../../config/tuning/motion-flight.js';
import { TILE_BLEED } from '../../../config/tuning/board.js';
import type { BeadsSnapshot } from '../../../game/state.js';
import { SELECTED_SHADOW_ALPHA, fillPopEnvelope, type FilledBeadOptions } from '../../bead-render.js';
import type { BeadInks } from '../../palette.js';
import {
    colorWavePulse,
    deniedPressScale,
    groupLandDropDy,
    groupLandOffsetMs,
    groupLandPerBeadMs,
    impactSquashEnvelope,
    impactDetentDy,
    ironCellFuseProgress,
    liftEase,
    liftStaggerPhase,
    neighborRippleScale,
    sieveHopLiftPx,
    sieveRattleOffsetX,
    solverBeadProgress,
    waveEnvelope,
    type ImpactSquashState,
} from '../../scene-vfx.js';
import { solverLandIndex } from '../shared.js';
import type { FilledCellEval, GridFrameCtx } from './base-helpers.js';

// `[WXG-T-1285 · spec §3.5]` J1-1 冲击包络 scratch（模块级复用，⛔ 不进 drawGrid 每帧新建）；
// `impactSquashEnvelope` / `impactRingEnvelope` 每次调用全字段覆写 ⇒ 无跨帧残值（T-Fix-03 判例）。
const impactScratch: ImpactSquashState = { scaleX: 1, scaleY: 1, flashAlpha: 0 };

/**
 * `[WXG-T-1162 · TODO-UX-03 H1]` **filled 珠体草稿槽**（与宿主 `tileOpts` 同作用域，
 * 循环外建一次）。旧写法每个 filled 格新建一份 `FilledBeadOptions` 字面量 ⇒ 48×48 满盘
 * 每帧至多 2,304 个对象（年轻代 churn，实测视图 GC 13~14 次/120 帧）。本槽逐格无条件覆写
 * 全部常驻字段 + 显式复位全部条件字段 ⇒ 零跨格串漏（S4 守卫），产出命令流与 Base 逐字节等价
 * （`bead-render` 对本槽字段一律值判定，`undefined` 经 `JSON.stringify` 不落键）。
 */
const beadDraft: { -readonly [K in keyof FilledBeadOptions]: FilledBeadOptions[K] } = {
    targetColorIdx: 0,
    size: 0,
    inks: undefined,
    styleId: '',
    drawInset: 0,
    hideHole: false,
    maskGauge: 'holed',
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

/** 逐格求值槽（模块级预分配，`evalFilledCell` 无条件覆写全字段 ⇒ 零跨格串漏、零每帧分配）。 */
const evalSlot: FilledCellEval = {
    opts: beadDraft,
    popProgress: 0,
    isWave: false,
    cwFlash: 0,
    named: false,
    deniedP: 0,
    fuseP: 0,
    sx: 0,
    sy: 0,
    groupLift: 0,
    dropLift: 0,
    glHidden: false,
    flightHidden: false,
    impactFlashA: 0,
    ironGlowA: 0,
    detentDy: 0,
    beadColor: 0,
};

/**
 * `filled` 格分支前半（原宿主 L671–910）：落座/波浪/组归位/筛豆/G7/涟漪/烫熨融合的
 * **纯计算 + `beadDraft` 填充**，零命令发射；结果经模块级 `evalSlot` 返回给
 * `cell-filled-render.ts`（宿主逐格转发）。
 */
export function evalFilledCell(
    snap: BeadsSnapshot,
    inks: BeadInks,
    ctx: GridFrameCtx,
    i: number,
    j: number,
    cell: BeadsSnapshot['cells'][number],
    bx: number,
    cy: number,
): FilledCellEval {
    const {
        pop, wave, ironState, ironOn, boardScale, boardCx, boardCy,
        cue, cwT, cwWindow, cwFlashDelay, cwColor,
        solverN, solverT, solverHintA,
        beadDrawInset, dimMix, activeColor, liftScale, groupLastRank,
        boardFlightCount, bfMinR, bfMaxR, bfMinC, bfMaxC,
    } = ctx;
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
    const solverIdx = solverLandIndex(snap, i, j);
    const solverStep = solverIdx >= 0 ? snap.solverLandSteps[solverIdx]! : -1;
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
    draft.hideHole = isHolelessBeadStyle(snap.beadStyle);
    draft.maskGauge = beadStyleHoleGauge(snap.beadStyle);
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
        draft.scaleX = wave.scale;
        draft.scaleY = wave.scale;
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
    let ironFlipColor = 0;
    let ironGlowA = 0;
    if (snap.solverPowerupKind === 'windowRestore' && solverIdx >= 0 && !snap.reduceMotion) {
        // v10 统一过渡：A色 → 暖白高亮 → B色（零压扁翻转；10+band 为框外被动换色源豆，柔和略延）。
        const oldCol = snap.solverLandOldColors[solverIdx] ?? 0;
        const isOutside = solverStep >= 10;
        const band = isOutside ? solverStep - 10 : solverStep;
        const startMs = IRON_GLOW_START_MS + band * IRON_GLOW_BAND_GAP_MS + (isOutside ? IRON_GLOW_OUTSIDE_DELAY_MS : 0);
        const localMs = solverT - startMs;
        if (localMs < 0) {
            if (oldCol > 0) ironFlipColor = oldCol;
        } else if (localMs < IRON_GLOW_BEAD_MS) {
            const u = localMs / IRON_GLOW_BEAD_MS;
            let glow = 0;
            if (u < 0.45) {
                if (oldCol > 0) ironFlipColor = oldCol;
                glow = Math.sin((u / 0.45) * Math.PI * 0.5);
            } else {
                glow = Math.cos(((u - 0.45) / 0.55) * Math.PI * 0.5);
            }
            ironGlowA = glow * (isOutside ? 0.68 : 0.90);
            const s = 1 + (isOutside ? 0.04 : 0.07) * glow;
            draft.scaleX = s;
            draft.scaleY = s;
        }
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
    // `[WXG-T-1285 · spec §3.5]` J1-2 邻珠涟漪：`[WXG-T-1489]` 收紧为 4 向正交（与 GPU 接缝微光同源），
    // 并透传 `rippleTier`（单颗 = 1 轻震 1.026×，大批尾豆 = 2）；零位移零额外图元。
    if (
        snap.rippleElapsedMs >= 0 &&
        !snap.reduceMotion &&
        popProgress <= 0 &&
        !isWave &&
        deniedP <= 0 &&
        cell.beadColorIdx === cell.colorIdx &&
        Math.abs(i - snap.rippleCenterRow) + Math.abs(j - snap.rippleCenterCol) === 1
    ) {
        const rs = neighborRippleScale(snap.rippleElapsedMs, false, snap.rippleTier === 1 ? 1 : 2);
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
                ? ironCellFuseProgress(i, j, snap.gridRows, snap.gridCols, ironState.elapsedMs, snap.reduceMotion, snap.ironFinaleGrand !== false)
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
    evalSlot.opts = draft;
    evalSlot.popProgress = popProgress;
    evalSlot.isWave = isWave;
    evalSlot.cwFlash = cwFlash;
    evalSlot.named = named;
    evalSlot.deniedP = deniedP;
    evalSlot.fuseP = fuseP;
    evalSlot.sx = sx;
    evalSlot.sy = sy;
    evalSlot.groupLift = groupLift;
    evalSlot.dropLift = dropLift;
    evalSlot.glHidden = glHidden;
    evalSlot.flightHidden = flightHidden;
    evalSlot.impactFlashA = impactFlashA;
    evalSlot.ironGlowA = ironGlowA;
    evalSlot.detentDy = popProgress > 0 && !snap.reduceMotion && cell.beadColorIdx === cell.colorIdx
        ? impactDetentDy(popProgress, snap.beadStyle, false) * liftScale
        : 0;
    evalSlot.beadColor = ironFlipColor > 0 ? ironFlipColor : (cell.beadColorIdx || cell.colorIdx);
    return evalSlot;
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

/** **[T-244]** 组归位落座格的 BFS 序号（同构 `solverLandStep`；-1 = 非落座格）。 */
function groupLandStep(snap: BeadsSnapshot, row: number, col: number): number {
    for (let k = 0; k < snap.groupLandCount; k++) {
        if (snap.groupLandRows[k] === row && snap.groupLandCols[k] === col) {
            return snap.groupLandSteps[k]!;
        }
    }
    return -1;
}

export { deniedProgressAt };
