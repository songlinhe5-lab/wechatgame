// [WXG-T-1372] Wave B1 拆分片：解环器、组落座与扫光演出（原 `config/tuning/motion.ts`，由 barrel 重导出）。

import { SIDE } from './gameplay.js';

import { HUD_BAND } from './layout.js';

import { FILL_POP_MS } from './motion-feedback.js';

/* G2′ `vfx_solver_restore` — 解环器归位（WXG-T-150，T-128 动态质感章落码③）。
   规格正本 = assets-spec §1.6.2a；毫秒真源 = ux-spec §5「解环器归位」行
   （**200 + 120/颗、逐颗 80ms 间隔**）⇒ 本组零新造时长、**零 §3 变更**。
   ⚠️ **与 G1/G3/G4 不同口径（诚实登记）**：相 A 的 200ms 不只是观感时长，而是
   **「先预警 → 后动手」的玩法提交时序**（用户 2026-09-17 拍板「甲：归位延后到 200ms 后」）
   ⇒ 它决定 `bead:placed` / 过关判定 / 托盘可取状态的实际发生帧。仍按 §1.6.2a 口径住
   `tuning`（时长真源在 ux-spec §5 而非 §3），但**不得当作纯表现层常量改动**。 */
/** 相 A 高亮预警时长（单峰 `α = sin(π·t/200)`）；**D1 不关停**（纯 α 通道，非形变非位移）。 */
export const SOLVER_HINT_MS = 200;
/** 相 B 逐颗落座时长：**直接复用 G1** `FILL_POP_MS`（不复制值，§1.6.2a「逐字复用 §1.6.1 逐帧表」）。 */
export const SOLVER_PER_BEAD_MS = FILL_POP_MS;
/**
 * 逐颗错开量（ux-spec §5 冻结值 80）——**小于** G1 的 `FILL_POP_RESTART_GATE_MS` 120
 * ⇒ 单槽通道每隔一颗就会被门拑掉（`FeedbackFx.armPlace` 头注登记的冲突）。本单解法 =
 * **逐颗队列**（每颗一份 120ms 包络、由 `SOLVER_STAGGER_MS` 错位起播），
 * **不动** G1 的手动连点重启门（那是防连点堆叠的，不是为道具设的）。
 */
export const SOLVER_STAGGER_MS = 80;

/**
 * **[T-244 修正二批 · 2026-10-04 用户裁定「要有下落位移 + 错峰节奏 ease-in-out + 按环扩散」]**
 * 组落座珠的**起始下落距离**（设计 px，走 `lift` 通道 = y 轴向上）。
 *
 * ⚠ 复用 `lift` 通道（G4 波浪同款，`draft.lift`）⟹ **零新字段**；副作用按既有先例接受：
 *   `liftT` 归一会让下落中的珠**放大 ≤4%**（`liftScaleGain`）⟹ 读作「远处落下时略大」= 空间感。
 * ⛔ 与 `drawLiftBeadShadow` 无关（分离影由 view 层按 board 锚 `groupLift` 触发，不由本通道触发）。
 * 取值 = 观感量（≈ 0.47 格）`[待真机]`。
 */
export const GROUP_LAND_DROP_PX = 22;
/**
 * 一次点名的上限（v1.95，WXG-T-431；`[WXG-T-1358 · spec §2.1]` 2B 升级扩容）：
 * §3.6 三道具单次点名最坏情形 = `windowRestore` Lv3 的 7×7 窗口内**全部**错位珠
 * （49 颗）+ `trayRestore` Lv3 托盘直归 2 颗交换落点（64×2=128 槽位），
 * 取 `Math.max(SIDE², 64)`（`SIDE` 维持 6，不新增魔法数）。
 * 用作 VFX 定长队列容量（`state.solverCell*` / `_armSolverFx`），超界静默截断。
 */
export const SOLVER_MAX_CELLS = Math.max(SIDE * SIDE, 64);

/**
 * **[T-244 五批 · 2026-10-04 修「只有三个珠有动画」]** 落座延迟队列的**容量上界**（颗数）。
 *
 * ⛔⛔ **病灶**：`groupLand*` 队列曾用 `SOLVER_MAX_CELLS` 当容量 —— 那个常量是**解环器单次
 * 序列上限**（= `SOLVER_PLUS_COUNT` = **3**），⛔ **不是盘面容量** ⟹ 一次落 17 颗时第 4 颗起
 * 全部被静默丢弃（用户报「只有三个珠有出现动画」）。教训：复用常量前先确认它的**语义口径**。
 *
 * 取值 = 盘面格数上界（实测封箱盘 13×12 = 156；256 留足余量）。game 侧队列与 snapshot
 * 暴露数组**共用本常量** ⟹ 零漂移。⛔ 非每帧路径（队列惰性建时才分配）。
 */
export const GROUP_LAND_MAX = 256;

/**
 * **[T-244 六批 · 2026-10-04 用户裁定「BFS 方式传播 + 间隔缩短 + 整体不超过 0.2 秒」]**
 * 落座动画的**环间传播预算**（ms）—— 环 `k` 的起播偏移 = `SPREAD × k / maxRing`
 * ⟹ **同环同时**（BFS 扩散）、环间隔 `SPREAD / maxRing`（环数越多间隔越短 = 「间隔缩短」）。
 *
 * ## 总时长恒定 = `SPREAD + GROUP_LAND_PER_BEAD_MS` = 130 + 70 = **200ms**
 * ⛔ 与环数**无关**（6 环与 2 环都是 200ms）—— 满足用户「整体动画不超过 0.2 秒」的硬上限。
 * ⚠ 「间隔缩短」= **环间**间隔（16ms@5 环 / 40ms@2 环）；单颗落位窗（120ms）保持不变，
 *   否则动画快到看不见压下回弹。
 */
export const GROUP_LAND_SPREAD_MS = 130;
/**
 * **[T-244 乙案 · 2026-10-04 用户裁「间隔更明显但整体仍 ≤0.2 秒」]** 落座动画**单颗落位窗**（ms）。
 *
 * ## 为什么要独立于 `SOLVER_PER_BEAD_MS`
 *
 * ⛔ `SOLVER_PER_BEAD_MS`（= `FILL_POP_MS` = 120）是**点名链与落珠链共享**的单一真源
 * ⟹ 直接改它会连带把「逐颗点名」那条动画的压下窗也砍半（**不在本次诉求内**）。
 * ⛔ 而「间隔更明显」在数学上必须从 200ms 预算里**抢时间**（`间隔 ⊂ 总时长`）
 * ⟹ 只能新开一个落珠专属窗，⛔ 不动共享常量。
 *
 * 取值 = 70（120 − 50）⟹ 130 + 70 = 200ms **顶满且不破**用户裁定的 0.2 秒硬上限。
 * ⚠ 代价（已知并接受）：单颗压下回弹比点名链快 42% ⟹ 「压下」观感更脆；
 *   换来的是错峰间隔 80 → 130ms（1.63×）明显可辨。`[待真机复核压下脆度]`
 */
export const GROUP_LAND_TOTAL_MS = 200;
/** 每颗**保底**错峰间隔（ms）—— 2 颗时只错开这么多（再大就吃掉单颗窗）。 */
export const GROUP_LAND_MIN_GAP_MS = 65;
/**
 * **[T-244 甲案 · 2026-10-04 用户裁甲 · 病因「托盘落珠看不到」]** 落座序列**总时长**（ms）。
 *
 * 乙案把单颗落位窗 `120 → 70` 去抢多颗的错峰预算 ⟹ 但**托盘落珠典型只有 1–2 颗**（日志实测
 * `颗数=1`）⟹ **错峰那 130ms 对单颗毫无用处**，却把唯一可见的窗砍掉 42%。⛔ 70ms @60fps =
 * **4.2 帧** ⟹ 22px 下落 + 压下 pop 在 4 帧内走完 ⟹ **人眼捕捉不到 = 没有动画**。
 *
 * ## 甲案：错峰预算**按颗数**分配（不是一刀切）
 *
 * ```
 * 错峰预算 = min(SPREAD, (n−1) × MIN_GAP)   // n = 颗数
 * 单颗窗   = TOTAL − 错峰预算
 * ```
 *
 * | 颗数 | 错峰预算 | 单颗窗 | 60fps 帧数 |
 * |---|---|---|---|
 * | 1 | **0** | **200ms** | **12 帧** ✓ |
 * | 2 | 65ms | 135ms | 8 帧 |
 * | 3+ | 130ms（封顶） | 70ms | 4 帧（多颗时错峰本身已明显） |
 *
 * ⛔ **总时长恒定 = 200ms，与颗数无关** ⟹ 满足主理人「整体不超过 0.2 秒」硬上限。
 * ⚠ 代价：3 颗以上时单颗窗回到 70ms（乙案水位）—— 多颗时错峰本身已可辨。
 */
/**
 * 整条序列总时长 = 相 A + 逐颗错开 `80×(n−1)` + 末颗落座 120（§1.6.2a 相序行）。
 * **单一真源函数**：game 侧用它定计时窗口，view 侧用它把单调标量还原成绝对毫秒
 * ⇒ 不得在两边各写一份公式（漂移先例 = §1.6.4 初稿 `lodLayers` 6 vs 7）。
 */
export function solverSequenceMs(count: number): number {
  const n = count < 1 ? 1 : count;
  return SOLVER_HINT_MS + SOLVER_STAGGER_MS * (n - 1) + SOLVER_PER_BEAD_MS;
}

/** 熨贴片 v11 统一过渡时长真源（game/view 共用，消除 solverT 3.25× 错位加速）：A色 → 暖白高亮 → B色，配合烘焙烫纸三拍（覆压 0–220ms / 透纸热变 160–840ms / 顺角揭纸+釉光 840–1280ms）。 */
export const IRON_GLOW_START_MS = 180;
export const IRON_GLOW_BAND_GAP_MS = 58;
export const IRON_GLOW_OUTSIDE_DELAY_MS = 70;
export const IRON_GLOW_BEAD_MS = 340;
export const IRON_GLOW_TOTAL_MS =
  IRON_GLOW_START_MS + 8 * IRON_GLOW_BAND_GAP_MS + IRON_GLOW_OUTSIDE_DELAY_MS + IRON_GLOW_BEAD_MS;

/* G3 `vfx_powerup_sweep` — 道具生效扫光（WXG-T-146，T-128 动态质感章落码②）。
   规格正本 = assets-spec §1.6.3；毫秒真源 = ux-spec §5「道具生效」行（400ms）。
   同样属表现层动效参数 ⇒ 落 tuning，**不进 systems-index §3**。 */
export const SWEEP_MS = 400;
/** tan(20°)：斜向剪切（非水平带 —— 与 Lv3 burst 的「能量上涌」形态区分）。 */
export const SWEEP_TAN = 0.364;
/** 起点：完全屏外左侧（≥ 广层半宽 105 + 余量）。 */
export const SWEEP_X_FROM = -260;
/** 终点：完全屏外右侧（750 + 广层半宽 105 + 50）。 */
export const SWEEP_X_TO = 1010;

/* [WXG-T-1290 · spec §3.4] 三道具专属手作演出（包 C）——纯表现层动效参数 ⇒ 落 tuning，
   **不进 systems-index §3**（与 SWEEP_* / SOLVER_* 同口径）。保持 SWEEP_MS / SOLVER_* 原值不动。 */
/** 烫熨（windowRestore）演出全长 / 压框压下窗 / 压框峰值缩放 / 暖光底 α 上阈 / 热波 α 上阈 / 蒸汽数 / 上飘像素。 */
export const POWERUP_FX_IRON_MS = 1280;
export const POWERUP_IRON_PRESS_MS = 160;
export const POWERUP_IRON_PRESS_SCALE = 1.08;
export const POWERUP_IRON_FILL_ALPHA = 0.16;
export const POWERUP_IRON_WAVE_ALPHA = 0.22;
export const POWERUP_IRON_STEAM_COUNT = 5;
export const POWERUP_IRON_STEAM_RISE_PX = 18;
/** 筛豆（randomRestore）演出全长 / 格内微晃幅度 / 往复周期数 / 高拱跳落峰值 / 星屑数（零屏震）。 */
export const POWERUP_FX_SIEVE_MS = 450;
export const POWERUP_SIEVE_RATTLE_PX = 2;
export const POWERUP_SIEVE_RATTLE_CYCLES = 2;
export const POWERUP_SIEVE_HOP_PX = 14;
export const POWERUP_SIEVE_SPARKLE_COUNT = 4;
/** 扫豆刷（trayRestore）演出全长 / 流线束数 / 随行微粒数。 */
export const POWERUP_FX_BRUSH_MS = 420;
export const POWERUP_BRUSH_STRANDS = 3;
export const POWERUP_BRUSH_MOTE_COUNT = 4;
/** 定格沙漏跨屏彗星 + 全屏青瓷冰霜波演出时长（ms）。 */
export const POWERUP_FX_HOURGLASS_MS = 680;
/** 道具结算奖励浮牌时长（ms；≤1.05s 爆发硬上限）。 */
export const POWERUP_PLAQUE_MS = 1050;
/** 道具换珠弧光池上限（构造期定长预分配；扩容至 49 覆盖满格换珠）。 */
export const POWERUP_SWAP_ARC_MAX = 49;
/**
 * `[WXG-T-1517]` 挑色盘「正位置珠面 45° 光栅扫光 + 整色齐整波」分段时序（ms，零屏震）：
 * 归位飞珠落定 → 停顿 `START_DELAY` → 对角错峰扫过 `SWEEP_MS`（单珠窗口 `CELL_WINDOW_MS`）
 * → 呼吸间隔 `POST_GAP_MS` → 若整色齐整再释放 `colorWave`。
 */
export const SIEVE_RASTER_START_DELAY_MS = 40;
export const SIEVE_RASTER_SWEEP_MS = 540;
export const SIEVE_RASTER_CELL_WINDOW_MS = 280;
export const SIEVE_RASTER_POST_GAP_MS = 220;
export const SIEVE_RASTER_MAX_CELLS = 64;
/**
 * 扫光下/上沿。上沿取 `HUD_BAND.yMin` 而**不写字面 1214**（§3.1 顶部 HUD 带为冻结真源）：
 * 用户裁定「全屏」= 玩法全屏 `y∈[0, HUD_BAND.yMin]`，不得侵入 HUD 与胶囊避让区。
 */
export const SWEEP_Y_MIN = 0;
export const SWEEP_Y_MAX = HUD_BAND.yMin;
/** 核心 / 中 / 广（由内向外）；绘制序取**反序**（先广后核心）⇒ 后画的更亮。 */
export const SWEEP_WIDTHS = [36, 84, 210] as const;
export const SWEEP_ALPHAS = [0.14, 0.10, 0.06] as const;
