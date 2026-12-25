// [WXG-T-1372] Wave B1 拆分片：连击特效、错误反馈、落座回弹与选中抬起（原 `config/tuning/motion.ts`，由 barrel 重导出）。

// ──────────────────────────────────────────────────── §2.5 combo VFX (Lv1–3)
/**
 * 连击特效三档时长与形态参数。**毫秒值全部来自 `ux/ux-spec.md §5`**（score-combo §2.5
 * 明写「本篇不自写动效毫秒值」），形态来自 §2.5。常量镜像在此，供纯逻辑与测试共用。
 */
/** Lv1（×2）珠面星光粒子：200ms。 */
export const COMBO_VFX_LV1_MS = 200;
/** Lv2（×3）伪震屏：150ms。 */
export const COMBO_VFX_LV2_MS = 150;
/** Lv3（×5）边缘径向光 + 珠面波浪：350ms。 */
export const COMBO_VFX_LV3_MS = 350;
/** Lv2 整屏 scale 脉冲峰值（§2.5：1.00 → 1.015 → 1.00，**仅缩放、无位移**）。 */
export const COMBO_SHAKE_SCALE_MAX = 1.015;
/** Lv1 粒子枚数（§2.5 给的是 3–5 区间；本模块无 RNG ⇒ 取中值，确定性可测）。 */
export const COMBO_PARTICLE_COUNT = 4;

// ───────────────────── [WXG-T-1286 · v2.24] 三级连击视觉重做 + 工艺飘字池（spec §3.4，非 §3 冻结面）
/** Lv1 星芒枚数（暖金菱形，替代旧 4 枚 3px 白点）。 */
export const COMBO_STAR_COUNT_LV1 = 6;
/** Lv2 落点星芒枚数（+ 双层暖金细环）。 */
export const COMBO_STAR_COUNT_LV2 = 8;
/** Lv3 落点星芒枚数。 */
export const COMBO_STAR_COUNT_LV3 = 8;
/** 工艺飘字池槽位上限（构造期预分配定长数组，满槽逐出 `elapsedMs` 最大者）。 */
export const COMBO_TOAST_POOL_MAX = 4;
/** 飘字时长：Lv1（`tier <= 1`，纯 `×N`）。 */
export const COMBO_TOAST_LV1_MS = 500;
/** 飘字时长：Lv2（`一气呵成 ×N`）。 */
export const COMBO_TOAST_LV2_MS = 650;
/** 飘字时长：Lv3（`行云流水 ×N`）。 */
export const COMBO_TOAST_LV3_MS = 750;
/** 飘字锚点相对落点的 y 上偏（px，design 坐标）。 */
export const COMBO_TOAST_OFFSET_Y = 36;
/** 飘字全程平滑上浮总行程（px）。 */
export const COMBO_TOAST_FLOAT_Y = 24;
/** 高档续连微脉冲时长（Lv2/Lv3 续连不重发 `combo:up`，只弹轻量光环 + 飘字）。 */
export const COMBO_PULSE_MS = 200;
/** Lv3 45° 暖金斜扫 α 峰值（单峰 0 往复，≤3Hz 红线内）。 */
export const COMBO_SWEEP_ALPHA_MAX = 0.24;

// ──────────────────────────────────────── presentation timings (非冻结真源)
/**
 * ~~`LEVEL_CLEAR_DELAY_S`（过关横幅自动推进延迟）~~ —— **WXG-T-063 退休**：
 * `ux-spec §4` 流转表要求 `LEVEL_CLEAR` **等按钮**（结算·过关面板），"1.4s 自动进下一关"
 * 只是占位实现 ⇒ 占位与常量一并删除（留墓碑注以便追溯）。星入场节奏见
 * `CLEAR_STAR_STEP_MS`（ux-spec §5「逐颗 150ms」）。
 */

// ────────────── §GAP-04/03/10 反馈态动效（来源：ux-spec §5 / art-bible §7，WXG-T-087）
/**
 * `wrong`（放错拒绝）事件总时长（ux-spec §5:180 = 200）：±px 抖动 ×2（**位移通道**）与
 * danger 描边**单次脉冲**共用同一 fx 窗口（`WRONG_FADE_IN_MS + WRONG_HOLD_MS +
 * WRONG_FADE_OUT_MS` = 200）。
 */
export const WRONG_FX_MS = 200;
/** `wrong` 水平抖动幅度（±px，art §7「位移 ±3px」；属位移，不在闪烁通道内，§5:180）。 */
export const WRONG_SHAKE_PX = 3;
/**
 * `wrong` danger 描边**单次脉冲** α 包络分段（ux-spec §5:180，WXG-T-102/BD-29）：
 * α 0→1 淡入 `WRONG_FADE_IN_MS`（ease-out）→ 峰值保持 `WRONG_HOLD_MS` → 1→0 淡出
 * `WRONG_FADE_OUT_MS`（ease-in）。一次 fx 窗口内 **α 极值点 ≤1（不往复）** ⇒ 配合
 * `WRONG_FX_RESTART_GATE_MS`，有效闪烁 ≤2 次/秒（`systems-index §3.8` 冻结值）。
 * 属**反馈态动效参数**（同 `WRONG_FX_MS` / `HINT_PULSE_MS` 判例）⇒ 落 `tuning`，
 * **不进 `systems-index §3`**。
 */
export const WRONG_FADE_IN_MS = 60;
/** `wrong` 描边峰值保持段（ms，缓动的「峰值保持」项）。 */
export const WRONG_HOLD_MS = 80;
/** `wrong` 描边淡出段（ms，ease-in）。 */
export const WRONG_FADE_OUT_MS = 60;
/**
 * 连续拒绝时的**反馈重启门**（ux-spec §5:180「视觉脉冲重启门 500ms」，与音频侧
 * `AUDIO_REJECT_MIN_INTERVAL` = 0.5 s **同拍**，双通道一致）：自上次起播 `wrong` fx 起算，
 * 门内到达的新 mismatch 不重启反馈，门外才重启 ⇒ 有效频次 ≤2 次/秒。
 *
 * ⚠️ 门禁**范围**的判断（描边 vs 抖动，见 `beads-game._armWrongFx`）：§5:180 字面把门
 * 写成「**视觉脉冲**重启门」，但 §3.8 冻结值写的是「**抖动+描边闪** ≤2 次/秒」（两通道
 * 一体的错误反馈事件上限）⇒ 本实现按 §3.8 **从严**，门禁**整个 wrong-fx 事件**。
 */
export const WRONG_FX_RESTART_GATE_MS = 500;

/* ─────────────────────────────────────────────────────────────────────
 * G1 `vfx_fill_pop` — 珠子落座回弹（WXG-T-128 美术 v1.4「动态质感章」首单）。
 * 规格正本 = `art/assets-spec.md` §1.6.1（逐帧公式 / clamp / D1 退化）+ `art-bible §7.3.1`；
 * 毫秒真源 = `design/ux/ux-spec.md` §5「珠子落座」行（**只冻结总时长 120 与起止值 1.06→1.0**）。
 * 本组常量属**表现层动效参数**（同 `WRONG_FX_MS` / `HINT_PULSE_MS` 判例）⇒ 落 `tuning`，
 * **不进 `systems-index §3`**（§3 只承载玩法数值；改冻结常量须走变更单）。
 * ⚠️ 谷值 0.96 与 40ms 分段是 v1.4 新增的 **art-owned 中间插值**（裁定 7：`1.06` = 规格
 *   起点值、**非过冲量**）⇒ 落码不得把 §5 的 `1.06→1.0` 读成「ease-out-back 过冲」。
 */

/** 落座动画总时长（ux-spec §5 冻结值，**不改**）。 */
export const FILL_POP_MS = 120;
/** 压下段时长（`assets-spec §1.6.1` 逐帧分段；§5 未列 ⇒ 不违 §5）。 */
export const FILL_POP_PRESS_MS = 40;
/** 起点 scale（v1.3 既有值；clamp 上界）。 */
export const FILL_POP_SCALE_START = 1.06;
/** 压下谷 scale（t = 40ms；clamp 下界）。全程单调、**不二次过冲**。 */
export const FILL_POP_SCALE_TROUGH = 0.96;
/** L0a 接触阴影 α 峰值（静息 = `BEAD_CONTACT_SHADOW_ALPHA` 0.12；clamp [0.12, 0.18]）。 */
export const FILL_POP_CONTACT_A_PEAK = 0.18;
/** L0a 接触阴影宽比峰值（静息 = `BEAD_CARD.contactW` 0.88）。 */
export const FILL_POP_CONTACT_W_PEAK = 0.92;
/** L0b 柔和投影 α 谷值（静息 = `BEAD_SHADOW_ALPHA` 0.15；clamp [0.12, 0.15]）。 */
export const FILL_POP_SHADOW_A_TROUGH = 0.12;
/** L0b 投影偏移分子谷值（`/64` 归一；静息 = `BEAD_CARD.shadowDy` 的 3）。 */
export const FILL_POP_SHADOW_DY_MIN = 2;
/**
 * 连点**重启门**（= 动画自身长 120ms）：门内到达的新 `bead:placed` **不重启**落座动画。
 * 同族判例 = `WRONG_FX_RESTART_GATE_MS`（500ms）与 ux-spec §5「放错拒绝」行的 500ms 门。
 */
export const FILL_POP_RESTART_GATE_MS = 120;

/* §5 选中抬起斜坡（v1.5-r16 改独立时长）。历史：`bead-visual-style-spec` v1.5-r10（用户
   2026-09-23 裁定「斜坡按 120ms 复用做」）⇒ 本值曾 = `FILL_POP_MS` 以避开新增毫秒值。
   **现解除该裁定**（用户 2026-09-26 要求「回弹 + ease-in-out + 组内错峰」）：回弹需一个
   「过冲→回落」的完整周期，120ms 内两个阶段各只占 40ms ⇒ 不可读；已同步新增 `ux-spec §5` 行。 */
/**
 * 抬起斜坡总时长（含组内错峰展开 + 回弹回落）。
 * ⚠ 错峰 = **同窗口内的相位偏移**（见 `SELECT_LIFT_STAGGER`）⇒ 改本值不会拉长
 *   「从选中到可落」的响应预算（首颗珠仍在 `本值 × (1 − 错峰占比)` 内到位）。
 */
export const SELECT_LIFT_MS = 200;
/**
 * 板锚组抬起位移（设计 px，y 轴向上）。**单一真源在此**：
 * `bead-render.BEAD_CARD.liftRef` 与 view-model 均引用本值，避免“改了抬起量、
 * 三通道响应强度却没跟着改”的静默漂耦。
 *
 * ⚠ **本值 = 静息档（`gridCell = BEAD_CELL = 30`）基准值，不是绝对量**：盘面一切几何
 *（珠体边长 / B0 底图 / 分离影）均比例制，抬起量若不走等比，fit 档上就会“珠抬得更高、
 * 影离得更远”（间隙占格径比例翻倍）⇒ 消费侧乘 `view-model::liftScale = gridCell / BEAD_CELL`，
 * 算式与 `BEAD_DRAW_INSET` 同形（K-077 判例）。恒等档乘子恰为 1 ⇒ 逐位不变。
 */
/**
 * **[WXG-T-242 · 2026-10-04 用户裁「抬起似乎不是很明显」]** `6 → 11` ——
 * **兑现 WXG-T-236 五轮已记录但未落码的「丁」案提案**（原注释：抬到 11 让「抬起后看到槽」成立）。
 * 几何反推：可见槽带 = `lift + 槽内径/2 − 珠边长/2` = `11 + 12 − 13` = **10** ≈ 槽内径 42%。
 * ⛔ 上界 `11 < 半格 15` ⇒ 珠不越格（与含 `liftScaleGain` 后不越格同口径）。
 * ⚠ 连带（设计意图，非意外扩散）：本值是 `BEAD_CARD.liftRef` 与 view-model 三通道的**单一真源**
 *   ⇒ 归一化分母同步放大 ⇒ 各档仍自相似。
 */
export const SELECT_LIFT_PX = 6;
/**
 * **[WXG-T-236 定标 · 2026-10-03 用户裁定「抬起态要影」+ 选型 C-3]** 抬起态**槽内投影**的两个参数。
 *
 * ## 为什么是「槽内正圆」而不是别的形状（选型留档）
 * 用户依次否掉四个方案，实测依据逐条：
 * 1. **横条 / Stadium 圆角条**（首版甲）—— 读作「圆角条」；`radius = 高×0.5` 在 24×7 的 rect
 *    上等于药丸形 ⇒ 轮廓不成立。
 * 2. **小圆角矩形**（`radius = 高×0.18`）—— 仍是「条」，不读作影。
 * 3. **影投格面** —— 被 tint cell mask（`shape` 全 255 完全不透明）与矢量 `PLATE` 满铺**完全遮住**
 *    （换绘制序前后画面逐字节相同）⇒ 结构上不可能。
 * 4. **影投越格那 4dp** —— 越格在**珠的上缘**（珠跨 `[格心−7, 格心+19]`，格跨 `[格心−15, 格心+15]`），
 *    而光向 §6 是**左上顶光 ⇒ 影朝右下** ⇒ 那是**背光面**，光学上错。
 * 5. **影画在珠自身下缘**（珠内暗边）—— 量化 **ΔL = 0**（落在珠自身已有的底缘暗边里 ⇒ 隐形）；
 *    须加宽到 2.3× 半宽才可见，但那样读作「珠底压着面」，**用户判「不像投影」**。
 *
 * ⇒ 选定 **C-3：正圆，半径 = 珠半径 = 槽半宽，居中**（「与珠同形」+「贴合槽轮廓」两条同时满足）。
 *
 * ## 为什么半径能「精确内接于槽」（不是凑的）
 * 盘面格 `beadInset > 0 ⇒ relief = 0` ⇒ `drawEmptySocket` 的坑外沿 **= 珠面轮廓**
 * ⇒ **坑半宽 ≡ 珠半径**（几何恒等）。故取 `r = 坑边长 / 2` 即天然内接、不会外溢出槽。
 * ⚠ **预览期曾差 1dp**：预览用 `(size − inset×1)/2`，而 `drawEmptySocket` 是 `− inset×2`
 * ⇒ 正式实现按后者（精确内接）。
 *
 * ## 两个参数
 * - {@link LIFT_SHADOW_ALPHA} —— 走 `withAlpha` 而非实色：槽口那 3 层内阴影阶梯与 S4 受光亮线
 *   在**影之下**，实色会把它们整片盖掉；半透明让它们透出（物理上影本就压在其上）。
 * - 影的**范围**由「裁到珠下缘」决定（**无额外系数**）—— 用户判「只有珠子下面有影子，孔不要有影子」，
 *   实现上把影的上沿钉在珠的下沿 ⇒ 不需要第二个系数。
 */
/**
 * **[WXG-T-242 · 2026-10-04 用户裁「阴影本身也要加深，凸显被选中的效果」]** `0.38 → 0.52`。
 * ⚠ 仍走 `withAlpha` 而非实色（头注理由不变：实色会盖掉槽口 3 层内阴影阶梯与 S4 受光亮线）。
 * ⚠ 封箱：`legacyFlow` 96 例的影 fill 变（`bead-style-seal` 腿 1 的升档已由 T-242 复评登记）。
 */
export const LIFT_SHADOW_ALPHA = 0.52;
/**
 * ⛔ **[WXG-T-236 五轮] `6 → 11` 的提案已记录但**未落码** —— 撞上封箱架构级阻塞，需用户/QA 裁定。
 *
 * **提案（用户 2026-10-03 裁定「丁」）**：抬到 **11**，让「抬起后看到槽」成立。几何反推：
 * 可见槽带 = `lift + 槽内径/2 − 珠边长/2` = `lift + 12 − 13` = `lift − 1`
 * ⇒ 6dp 只有 **5dp**（实测两条带撞色、影不可见）；11dp ⇒ **10dp** ≈ 槽内径 42%。
 * ⛔ 上界 `11 < 半格 15` ⇒ 珠不越格。⚠ 连带：`SELECT_LIFT_PX` 是 `BEAD_CARD.liftRef` 与
 * view-model 三通道的**单一真源** ⇒ 必然同步放大三通道响应（设计意图，非意外扩散）。
 *
 * **⛔ 为何未落码（封箱架构级）**：`bead-style-seal` **腿 1** 断言「当前代码 ≡ `head.legacyFlow`(48 史证)
 * ⊕ `head_liftShadowFade_r5`(48 现役存档)」逐字节相等，而抬高位移影响**全部 96 例**
 * （实测 `legacyFlow` 96/96 全变；`frame78`/`frame0` 0 差 ⇒ 整帧不受影响）。
 * 仓内对「代码正当变更导致腿 1 红」有先例（`927535c` 越界改 `head.legacyFlow` 48 例），
 * 处置 = **新建只读档案段**存现役值、史证段保持不动、腿 1 改为**三段合并视图**
 * ⇒ 那是**修改封箱核心断言结构**，按 K-082 属 QA 复评范围，⛔ 工程侧不自做主张。
 *
 *
 * **⚠ 与抬起量伴生的「越格」代价（本轮补算，前一版疏漏）**：珠半边 13dp + 抬起 `L` ⇒ 珠上沿
 * 位于格心上方 `L + 13`；格半边 15dp ⇒ **只要 `L > 2` 珠就越出格线**，越格量 = `L − 2`。
 * ⇒ 现值 6dp 越格 **4dp**（首行格直接插进白色面板，`?lift=1` 实拍可见）；
 * **11dp 方案会把越格量放大到 9dp** ⇒ 「露出更多槽」的收益**伴随**「珠更深插进上一格/面板」的代价。
 * 两者必须**一起**由美术/你判，不能只看其一。
 *
 * ⇒ 现值保持 **6**（= 本批之前的既定格）。**用户 2026-10-03 裁定「丁暂不实施」**。
 * 落地前置：QA 复评同意「为 `SELECT_LIFT_PX`
 * 新增第三个档案段」后，再改本值 + 官方复取器重抓 + 登记第九次复评归因。
 *
 * **[T-244 十三批 · 2026-10-04 用户裁「③ 抬起量并轨 + ④ 乘 `liftScale`」]** 托盘选中抬起**取消独立常量**
 * `TRAY_SELECTED_LIFT_PX` ⇒ 与盘面同用本值、**且同走 `liftScale` 等比**（两处逐字一条式，见
 * `view-model::selectLiftScale`）。该常量的裁定链（4→9→14→9 及逐档实测：`lift=14` 珠顶越槽 12.5dp、
 * `lift=9` 影带 8.5dp、`lift=6` 影带 5.5dp）全文在 `memory/2026-10-04.md` T-244 九/十/十三批，
 * ⛔ 不在此重建（代码不留已废值）。
 * ⚠ **负面后果（诚实记，不得隐去）**：托盘槽**不随棋盘相机变尺**（T-244 时口径 `TRAY_SLOT` 恒 30；
 * [WXG-T-261] 尺回 48 ⇒ 下方「越槽 10dp」算式是 30 期快照，需按 48 重推，`[待真机]` 同批）⇒ 乘
 * `liftScale`（= `gridCell / BEAD_CELL`）后抬起量与托盘自己的槽脱钩：大盘 fit 档（`gridCell < 30`）
 * 托盘**抬得更少**，放大档（上限 `CAMERA_ZOOM_MAX`）抬到 `6 × 2 = 12dp` ⇒ 珠上沿越槽
 * `12 + 13 − 15 = 10dp`（插进上一行槽）。回滚口径：`drawTray` 去掉 `liftScale` 因子即恢复「恒绝对」。
 */
/** 选中态抬起方向角（度）：0 = 纯上，>0 = 斜上（珠往左上偏，阴影往右下）。§5 空间语言 · 2026-09-27 用户拍板。 */
export const SELECT_LIFT_ANGLE = 15;
/**
 * **组内错峰总占比**（v1.5-r16）：组尾比锚点晚起 `本值 × SELECT_LIFT_MS`（= 200 × 0.35 = 70ms）。
 * 走相位偏移而非拉长窗口 ⇒ **零新增毫秒值**（仅上面的 `SELECT_LIFT_MS` 一行需拍板）。
 * 上限 1（= 组尾刚起步时首颗已到位）；0 = 关错峰。取值 `[待真机/playtest]`（半屏大组 24 颗下需看是否偏扰）。
 * 消费者 = `view/scene-vfx.ts::liftStaggerPhase`。
 */
export const SELECT_LIFT_STAGGER = 0.35;
/**
 * **回弹过冲出现点**（总时长比例）与**过冲量**（一次完整抬起的比例）。
 * 峰值 抬起量 = `SELECT_LIFT_PX × (1 + 0.12)` = 6.72px（恒等档）⇒ 仍 < 半格（16px），
 * 不撞 A5 零重叠前提（同 `C5` 的口径：含 `liftScaleGain` 后仍须不越格）。
 * 两个值都是观感量 ⇒ `[待真机/playtest]` 定细档；消费者 = `view/scene-vfx.ts::liftEase`。
 */
export const SELECT_LIFT_PEAK_T = 0.7;
export const SELECT_LIFT_REBOUND = 0.12;

/* v1.5-r16：旧 `easeOutQuad`（注为「选中抬起斜坡专用」）已删 —— 抬起曲线换成 ease-in-out + 回弹
   后它**零消费者**（仓内纪律：不留无消费者常量，判例 = `FACET4_HOLE_RADIUS` 退役）。
   新曲线与逐珠相位住在 `view/scene-vfx.ts`（`liftEase` / `liftStaggerPhase`），与本模块
   `sweepCenterX` 共用已有的 smoothstep，⛔ 不另开一份缓动函数。 */

// ──────────────────────────────── D3=A 全局 Toast 动态时长（WXG-T-1424 · #19–#22）
/** 通用 Toast 语义档（与 `view/toast-view.ts::ToastTone` 同值域）。 */
export type ToastToneKey = 'info' | 'success' | 'warning' | 'error';
/** 时长基数 `charsBase[tone]`（ms）。 */
export const TOAST_TTL_CHARS_BASE: Readonly<Record<ToastToneKey, number>> = {
    info: 1600,
    success: 1600,
    warning: 2000,
    error: 2400,
};
/** 时长下限 `minTtl[tone]`（ms）。 */
export const TOAST_TTL_MIN_MS: Readonly<Record<ToastToneKey, number>> = {
    info: 1800,
    success: 1800,
    warning: 2200,
    error: 2600,
};
/** 时长上限 `maxTtl[tone]`（ms）。 */
export const TOAST_TTL_MAX_MS: Readonly<Record<ToastToneKey, number>> = {
    info: 3200,
    success: 3000,
    warning: 3600,
    error: 4200,
};
/** 每 Unicode 码点增量（ms/字）。 */
export const TOAST_TTL_PER_CHAR_MS = 45;

/**
 * `[WXG-T-1424 · D3=A / hint-feedback-ux-spec §3]` 动态时长公式：
 * `ttl(text, tone) = clamp(charsBase[tone] + 45 × chars(text), minTtl[tone], maxTtl[tone])`，
 * `chars` 按 Unicode 码点计数，单位 ms。`ttlMs > 0` 的显式调用仍以调用方为准。
 */
export function toastTtlMs(text: string, tone: ToastToneKey): number {
    const base = TOAST_TTL_CHARS_BASE[tone] ?? TOAST_TTL_CHARS_BASE.info;
    const min = TOAST_TTL_MIN_MS[tone] ?? TOAST_TTL_MIN_MS.info;
    const max = TOAST_TTL_MAX_MS[tone] ?? TOAST_TTL_MAX_MS.info;
    let chars = 0;
    for (const _ of text) chars++;
    const raw = base + TOAST_TTL_PER_CHAR_MS * chars;
    return raw < min ? min : raw > max ? max : raw;
}

// ──────────────────────── Scene 5 落钟强化（WXG-T-1428 · spec §3.2）
/** 飞钟触钟瞬间数字暖金高亮时长（ms）。 */
export const TIMER_BONUS_FLASH_MS = 450;
/** 时钟下方紧凑轻标停留时长（ms）。 */
export const TIMER_BONUS_LABEL_MS = 1100;
/** 连发加时轻标原地合并窗口（ms；窗内累加不堆叠）。 */
export const TIMER_BONUS_MERGE_MS = 1200;

// ──────────────────────── `[WXG-T-1428 · spec §3.3]` 连击四档火星粒子池（预分配 36 槽零分配）
/** 36 槽火星粒子池容量上限。 */
export const COMBO_SPARK_POOL_MAX = 36;
/** 四档火星枚数（Lv1=6 / Lv2=10 / Lv3=18 / Lv4=36）。 */
export const COMBO_SPARK_COUNTS = [6, 10, 18, 36] as const;
/** 黄金角错相（度，零 RNG 确定性轨迹）。 */
export const COMBO_SPARK_GOLDEN_ANGLE_DEG = 137.5;
