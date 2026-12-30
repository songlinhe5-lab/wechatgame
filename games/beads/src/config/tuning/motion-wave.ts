// [WXG-T-1372] Wave B1 拆分片：过关波浪、单色波浪、LOD 与烫豆终演（原 `config/tuning/motion.ts`，由 barrel 重导出）。

import { BEAD_CELL } from './board.js';

import { SELECT_LIFT_PX } from './motion-feedback.js';

/* G4 `vfx_complete_wave` — 过关庆祝波浪（WXG-T-146，同属 T-128 落码②）。
   规格正本 = assets-spec §1.6.4；毫秒真源 = ux-spec §5「过关庆祝」行（800ms + 20ms/列）。
   ⚠️ `WAVE_BEAD_LOD_LAYERS` = **7** 而**不是** §1.6.4 初稿的 6：v1.5-r6 按 B′ 重算后
   可砍集不得包含 **L11 垫**（垫 = 静态谜面载体，三条理由见§1.6.4 LOD 行）
   ⇒ 保留集 = L0b+L1+L2+L3+L4c ⊕ 垫（**旧文此处还列 L5 符号层**，该层已随
      `bead-visual-style-spec` v1.5-r8（2026-09-23，WXG-T-203 `c8d2fe8`）整层删除
      ⇒ WXG-T-207-A 注释核销；是否因此应重数为 6 = art/QA 另案，本单不动值）。
   ⚠ **层数与渲染基尺无关** ⇒ 本值不随 §3.3 v1.57 复算，`assets-spec §11.2` 图元基线同理。 */
export const WAVE_MS = 800;
export const WAVE_COL_DELAY_MS = 20;
export const WAVE_SCALE_PEAK = 1.08;
export const WAVE_RISE_RATIO = 0.35;
/** 微抬幅度（与 `WRONG_SHAKE_PX` 同量级；单峰非震动）。⚠ **静息档基准值**，同 `SELECT_LIFT_PX`：
 *  实际位移 = 本值 × `gridCell / BEAD_CELL`（`view-model::liftScale`）—— 波浪与珠体/底图同屏对照，不得走绝对值。 */
export const WAVE_LIFT_PX = 3;
/**
 * clamp 下限：逐列窗口 W = max(240, 800 − 20×(N−1)) 在 N ≥ 29 时恒 = **240（触及下限）**
 * ⇒ 大盘下波浪从"递降"退化为"全体同窗口"，观感需复核（v1.37 GRID_MAX 50 同样触底）；
 * 240 兜底仍保留防异常（原注「13 ⇒ W=560」随 §3.3 v1.33 作废）。
 */
export const WAVE_WINDOW_MIN_MS = 240;
/**
 * [T-244 十七批] **单色对齐波浪**（用户裁「跳得更明显、和选中的高度一致、时间更短、节奏更紧」）。
 * 三值**全部派生**，零新造数字：
 * · 高度 = `SELECT_LIFT_PX`（与选中抬起**同一个真源** ⇒ 「同高」是可证的而非目测）
 * · 时长与列错峰 = G4 的一半 ⇒ 同一段曲线、更紧的拍子（形状/缓动仍同一族）
 * 窗口沿用 `waveWindowMs` **同一个式**（只换两个入参）。
 * ⚠ 与 G4 **同一天花板**（见上方 `WAVE_WINDOW_MIN_MS` 注）：cols ≥ 17 时窗口触底 240，
 *   而进度分母恒 = 本值 ⇒ 大盘末列的包络在尾部被截（G4 当日同构，已登记）。
 */
export const COLOR_WAVE_MS = WAVE_MS / 2;
export const COLOR_WAVE_COL_DELAY_MS = WAVE_COL_DELAY_MS / 2;
export const COLOR_WAVE_LIFT_PX = SELECT_LIFT_PX;
/**
 * [T-244 十九批 · 用户裁「所有该色珠子**从左到右再亮一遍**，像单光源掠过去」] `pulse` 档的**光带横扫**时序。
 *
 * 为什么要与 `jump` 分家（不是观感锅，是可算的时间事实）：十七那套沿用 G4 的比例
 * ⇒ cols=6 时**单珠闪烁窗 350ms** 对**列间错峰 50ms**（闪烁窗 ≫ 错峰）⇒ 50ms 内整批已全亮
 * ⇒ 眼睛读到的是「一起亮」而不是「扫过」；且错峰量随大盘列数变，同一段光不两段。
 * 本档钉死两件事：**横穿用时恒定 + 单珠闪烁窗恒定**（错峰量 = 两者派生 ÷ 列间距数）
 * ⇒ 任何尺寸的盘扫过去都是同一段节奏，且 `travel + flash = 通道全长`（末列恰在通道关闭那帧收尾，无截尾）。
 * ~~两者之比 **3:1**（量的多少由下面 `COLOR_WAVE_SWEEP_MS` 定，二十批改过一次）：
 * 单珠闪窗 = “被看见的一下”量级，横穿 = 光带走完全程。~~（**二十一批改判 = 1:1**，旧 3:1 留档不静默删，K-053：
 * 闪窗 200ms 对称包络高于半峰仅 ≈100ms ⇒ 读作「一闪而过」；把时序从横穿挪给单珠才是“被看见的一下”）
 * ⚠ 仍非 systems-index §3 冻结常量。
 */
/**
 * [T-244 二十批 · 用户裁「一道光横着扫过的时间慢一些」] `pulse` 通道全长另开一条，**回到 G4 的 `WAVE_MS`**。
 * 旧值 300ms 横穿在 60fps 下只有 18 帧（归一进度还会吃掉末尾几帧）⇒ 眼睛跟不住光带移动。
 * ~~现值：横穿 600ms + 单珠闪 200ms~~（**二十一批改判：横穿 400ms + 单珠闪 400ms**，通道仍 800）。
 * ⛔ 不新造时长：800ms 是 `WAVE_MS`（G4 全场波浪）既有真源、400 = 800/2 派生；`jump` 档不连坐（十七批那条“紧凑”仍为 400ms）。
 */
/**
 * [WXG-T-1211 二十一批 · 用户裁「光影不明显且过快」] `pulse` 档可感知性升级的**时序腿**：
 * 800ms 通道内把时序从横穿挪给单珠（600/200 → **400/400**，比例 3:1 → 1:1）+ 单峰换快起慢落
 * （`scene-vfx::colorWavePulse`）+ 罩层/环墨按亮度分流（`palette::cueInks`，见该文件）。
 * ⛔ 通道总长 `COLOR_WAVE_SWEEP_MS` 不动 ⇒ 禁软预选窗零变、`FeedbackFx._colorWaveTotalMs()`
 * 乘数对与 `iron-finale` 常量守卫零波及（K-052：时长常量决定事件帧 ⇒ 属玩法时序，本单只重分配不延长）。
 * 派生事实：cols=6 ⇒ 错峰 120→80ms；cols=14 ⇒ 46→31ms；单珠闪窗 200→400ms（半峰可读段 ≈100→≈200ms）。
 */
export const COLOR_WAVE_SWEEP_MS = WAVE_MS;
export const COLOR_WAVE_TRAVEL_MS = COLOR_WAVE_SWEEP_MS / 2;
export const COLOR_WAVE_FLASH_MS = COLOR_WAVE_SWEEP_MS - COLOR_WAVE_TRAVEL_MS;
/** 逐列错峰量 = 横穿用时 ÷ 列间距数（cols ≤ 1 ⇒ 0，不除零）。 */
export function colorWaveColDelayMs(cols: number): number {
  return cols < 2 ? 0 : COLOR_WAVE_TRAVEL_MS / (cols - 1);
}
/**
 * [T-244 十八批 · 用户裁「几种方案都实现出来对比」] 单色齐备提示的**亮度通道**峰值（格底罩层 α / 锁边环 α）。
 * ⛔ 只走亮度（~~墨 = 本格目标色的 `endpoints.lit` = `mix(base, #FFF, 0.38)`，端点表内既有档~~
 *   **二十一批 [WXG-T-1211] 墨改「宣告墨」`palette::cueInks` 按亮度分流**——浅珠 `lit ≈ base` 近乎零对比，
 *   改走既有暗墨 `shadeMid`、中暗珠走既有暖白 `TRAY_DOT_INK` ⇒ 仍不新增色相，K-053 旧口径留档；
 *   不占用 `lift`/`scale`（那是落位动画的专属通道，十七批的冲突根因）不变）。
 * 峰值取法与 `wrong`/`named`/`denied` 同族（状态环 α ∈ (0,1]），非目测拍脑袋：
 * · 环 0.9 = 与 `wrong` 满闪同级（一次性宣告必须看得见）
 * · 罩层 ~~0.14 = `PANEL_SCRIM_ALPHA` 0.35 的一半不到 ⇒ 打底光不糊珠体~~
 *   **0.42（二十一批）**：旧 0.14 对 `lit` 墨的实际提亮仅 ≈ 0.14×0.38 ≈ 5% ⇒ 真机/harness 均读作「几乎看不出」；
 *   0.42 = `PANEL_SCRIM_ALPHA` 0.35 上浮一档，配合暗/暖白宣告墨后是「看得见的打底光」而非糊珠体（浅珠走暗墨方向相反，不会糊白）。
 */
export const COLOR_WAVE_GLAZE_ALPHA = 0.42;
export const COLOR_WAVE_RING_ALPHA = 0.9;
/**
 * [WXG-T-1211 二十一批] `pulse` 状态环线宽（`drawStateRing` 默认 2 → 显式 3）：
 * 同族既有显式档 `FOCUS_RING_LINEWIDTH = 2` / `DENIED_RING_LINEWIDTH = 1` ⇒ 一次性宣告取最粗一档。
 * ⛔ `lock` 常驻环不吃本常量（仍默认 2，常驻不能抢读感）。
 */
export const COLOR_WAVE_RING_LINEWIDTH = 3;
/** 常驻锁定态的环 α（弱于脉冲：常驻不能抢读感）。 */
export const COLOR_WAVE_LOCK_RING_ALPHA = 0.5;
/**
 * G4 波浪期的**降档层集标记**（含垫，见上方⚠️）：L0b+L1+L2+L3+L4c + L11（旧文此处还列已删的 L5 符号层）。
 *
 * **WXG-T-211-B1 / §12.2 C7 拆名**：旧名 `WAVE_LOD_LAYERS` 一词两义（本波浪降档 +
 * 下方 zoom LOD 层集共用一个常量），已拆为 `WAVE_BEAD_LOD_LAYERS`（本常量）与
 * `ZOOM_LOD_LAYERS` 两名单值仍是 **7**（值不变更，行为不变，盘面逐帧不变）。
 * 视图侧只判 `!== undefined` ⇒ 数值从不参与算术、纯标记（C7 实测注）。
 */
export const WAVE_BEAD_LOD_LAYERS = 7;
/**
 * ADR-0017 甲案 · zoom 自适应 LOD 的**触发阈值**（工程通道；本轮只落「满层 / 降档」两态）。
 * 触发量 = 珠屏幕径 `layout.cell = BEAD_CELL × zoom` ⇒ 不必给快照新增 zoom 字段。
 *
 * **动因（实测）**：24×31 / 26×26 关在 fit 档每帧 **2833–2953 条绘制命令，与 zoom 完全无关**
 * （视口剔除已落，但 fit 档全盘可见 ⇒ 剔不到）；Node 侧建模仅 0.10 ms/帧 ⇒ 瓶颈在真机
 * canvas 执行那 2900 条命令× 60fps。缩到 0.37（珠 19px）时一半以上质感层本来就分辨不出。
 *
 * 阈值：`BEAD_LOD_CELL` 的出身是**比例**而非绝对地板——取 ADR-0017 建议档起点
 * `zoom 0.9`。故 **§3.8/§3.3 v1.57（WXG-T-207-A）公式化 = `0.9 × BEAD_CELL` = 27**，
 * 与 `BEAD_CELL` **同批提交**（P0：若只翻基尺不翻本值，旧 45 在新尺下永不达标
 * ⇒ **盘面永久降档**，中心孔与质感层集体缺席）。
 * 公式化后降档触发点仍是 `zoom < 0.9`，与旧尺**行为同构** ⇒ `IMPACT-0020a 摘要③`
 * 「LOD 档结构性失效 / 默认视角恒降档」不成立（其前提是把 45 当绝对px，变更单 §7 修正一）。
 * ⚠ 阈值仍未真机验（`ADR-0017` 状态仍 Proposed），且 27 是**格径**而非珠面径
 * ⇒ 「降档时珠面只余 27−2×inset ≈ 19px，可省的层是否还值得省」= `[待真机 + art]`。
 * 降档层集**= `ZOOM_LOD_LAYERS`（7 层，art 已在 WXG-T-146 冻结；C7 拆名后与波浪降档
 * 各自一名、值仍同 7，⛔ 不得据此自造新层集）**；
 * ADR 的中/低三档细分待 art 冻结后再分。红线不变：**L11/B0 目标色底图与 L1c 中心孔
 * 任何档不砍**（旧文此处写的“L5 符号”已随 v1.5-r8 整层删除，见上方核销注）。
 */
export const BEAD_LOD_CELL = BEAD_CELL * 0.9;
/**
 * ADR-0017 zoom 自适应 LOD 的**降档层集标记**（C7 拆名产物：从旧 `WAVE_LOD_LAYERS`
 * 的 zoom 消费者一侧独立命名；值 7 与波浪降档同源同值，去留另见 ADR-0023 §9-1）。
 */
export const ZOOM_LOD_LAYERS = 7;
/**
 * 滞回带宽（ADR-0017 §2.1「滞回必需」）：降档 < 27、升档 ≥ 29.5 ⇒ 阈值附近缩放不闪。
 *
 * ⚠️ **v1.57 裁定 = 保持绝对 2.5，不随基尺派生**（主理人任务单 207-A 口径 = art 起始表
 * `assets-spec §1.10.9`「`BEAD_LOD_HYST` 2.5 不动」）。**诚实登记口径冲突**：变更单 §0.1 曾拟
 * 派生 `BEAD_CELL/20 = 1.5`；采绝对 2.5 后，带宽占格径比例由旧尺 5% 升到 **9.3%**
 * ⇒ 升档点从 `0.95×CELL` 变为 `0.983×CELL`（仍 < 1，不会“升不回去”）。后果可接受且**不阻塞**，
 * 但它是**触控以外的第二个观感项** ⇒ 随 `BEAD_LOD_CELL` 一起挂 `[待真机]`，派生化留另案。 */
export const BEAD_LOD_HYST = 2.5;

/** LOD 滞回状态机（纯函数、可单测）：输入当前珠屏幕径与上帧降档态，输出本帧是否降档。 */
export function nextBeadLod(cell: number, wasLow: boolean): boolean {
  return wasLow ? cell < BEAD_LOD_CELL + BEAD_LOD_HYST : cell < BEAD_LOD_CELL;
}


/* G8 `vfx_iron_finale` — 过关 4 拍式「手作烫熨融合成型」（WXG-T-1164 → WXG-T-1353 v4.6）。
   规格正本 = ux-spec §5「过关庆祝」行 + v4.6 spec §2.1。
   ⚠ K-052：本组毫秒决定音震 / 面板 / 快进发生在哪一帧 ⇒ 属玩法时序，game 侧
   （`FeedbackFx`）与视图侧（`scene-vfx::ironFinaleEnvelope`）**共用同一真源**。
   ⚠ 非 systems-index §3 冻结常量（Q2/Q3=A：§3 零修改）；`WAVE_MS = 800` 保留作
   `COLOR_WAVE_*` 派生真源与旧纯函数口径，⛔ 不再作过关窗长。 */
/** 演出通道全长（方案 3 慢享高定 `3200ms`，方案 1 备选 `3000ms`：拍1 归位锁边 + 拍2 1.1s 慢熔 + 拍3 揭纸封釉 + 拍4 1.15s 成品亮相与烟花）。 */
export const IRON_FINALE_MS = 3200;
/** 拍1 归位锁边窗（0–350ms）：相机丝滑归位全景 + 暖金温控边光亮起。 */
export const IRON_STAGE1_MS = 350;
/** 拍2 起点 = 拍1 终点（慢速热压熔合起播帧，`onIronSteam` 触发点）。 */
export const IRON_STAGE2_START_MS = IRON_STAGE1_MS;
/** 拍2 终点（1450ms，`ironFused` 置位与 `onIronPeel` 揭纸触发帧；1100ms 完整慢熔看清豆面闭缝）。 */
export const IRON_STAGE2_END_MS = 1450;
/** 拍3 起点 = 拍2 终点（揭纸亮面封釉起播帧）。 */
export const IRON_STAGE3_START_MS = IRON_STAGE2_END_MS;
/** 拍3 终点（2050ms，600ms 完整揭纸 + 清透瓷釉反光扫过）。 */
export const IRON_STAGE3_END_MS = 2050;
/** 拍4 起点 = 拍3 终点（成品无遮挡浮起亮相 + 3 朵真烟花礼花束绽放起播帧）。 */
export const IRON_STAGE4_START_MS = IRON_STAGE3_END_MS;
/** 拍4 终点 = 通道全长（3200ms，留足 1150ms 欣赏成品豆面与烟花后再弹结算面板）。 */
export const IRON_STAGE4_END_MS = IRON_FINALE_MS;
/** `onIronDing`（`sfx_clear` 叮 + `success` 震动 + 拍 4 烟花点火）触发帧（2050ms）。 */
export const IRON_DING_MS = IRON_STAGE4_START_MS;
/** 单格融合窗（180ms 从容去孔闭缝，让玩家肉眼看清逐排由有孔熔成光滑一体瓷面）。 */
export const IRON_CELL_FUSE_MS = 180;
/** 缩减版 `compact`（非首次 3★ / 复刷 / 非普通模式）通道总长：1700ms 轻快定型防审美疲劳。 */
export const IRON_COMPACT_FINALE_MS = 1700;
/** 缩减版拍 1 归位窗（0–200ms）。 */
export const IRON_COMPACT_STAGE1_MS = 200;
/** 缩减版拍 2 起点（200ms）。 */
export const IRON_COMPACT_STAGE2_START_MS = IRON_COMPACT_STAGE1_MS;
/** 缩减版拍 2 终点（820ms，620ms 快速热熔压平出布纹，无熨斗本体）。 */
export const IRON_COMPACT_STAGE2_END_MS = 820;
/** 缩减版拍 3 起点（820ms）。 */
export const IRON_COMPACT_STAGE3_START_MS = IRON_COMPACT_STAGE2_END_MS;
/** 缩减版拍 3 终点（1120ms，300ms 轻快瓷釉斜掠）。 */
export const IRON_COMPACT_STAGE3_END_MS = 1120;
/** 缩减版拍 4 起点 / 叮响与单组烟花点火帧（1120ms）。 */
export const IRON_COMPACT_STAGE4_START_MS = IRON_COMPACT_STAGE3_END_MS;
/** 缩减版拍 4 终点（1700ms）。 */
export const IRON_COMPACT_STAGE4_END_MS = IRON_COMPACT_FINALE_MS;
/** 缩减版 `onIronDing` 触发帧（1120ms）。 */
export const IRON_COMPACT_DING_MS = IRON_COMPACT_STAGE4_START_MS;
/** 缩减版单格融合窗（130ms）。 */
export const IRON_COMPACT_CELL_FUSE_MS = 130;
/** 缩减版拍 4 轻抬峰值（1.04×）。 */
export const IRON_COMPACT_LIFT_PEAK_SCALE = 1.04;
/** 完整尊享版（首次 3★）物理小熨斗位图键（纯净去豆版，零程序化兜底）。 */
export const IRON_SWEEPER_TEXTURE = 'bitmap__vfx_iron_sweeper';
/** 快进解锁点：500ms 起任意点击立即跳至定型展示态（不卡急着推关的老手，且防穿透面板钮）。 */
export const IRON_SKIP_UNLOCK_MS = 500;
/** D1（`reduceMotion`）退化窗：400ms 静态暖光晕 + 均匀去缝，随时可跳过。 */
export const IRON_REDUCE_MOTION_MS = 400;
/** 拍4 整幅轻抬峰值（`grand` 弹性托起定格：1.00 → 1.09 → 1.04 → 1.025，强化成品装裱亮相质感）。 */
export const IRON_LIFT_PEAK_SCALE = 1.09;
/** `[WXG-T-1486]` 拍 3→4 相框装裱期豆面缩放适配系数（留出四边均称装裱画芯留白）。 */
export const IRON_FRAME_FIT_SCALE = 0.84;
/** 助烫纸暖白底罩稳态 α（拍1 终 / 拍2 稳态 / 拍3 起无缝一致，复用 `palette.panel` 色）。 */
export const IRON_PAPER_BASE_ALPHA = 0.32;
/** 45° 扫光锋线峰值 α（拍2 移动光带；D1 下不绘）。 */
export const IRON_PAPER_EDGE_ALPHA = 0.80;
/** 拍4 星屑枚数（黄金角确定性布点，⛔ Math.random，L4）。 */
export const IRON_SPARKLE_COUNT = 8;
/** 段2 热烫音倍率。**[WXG-T-1165 退役]** 蒸汽音已转正为专用 clip `sfx_iron_steam`
 *（原速独占），本值零消费保留导出仅作 AV-01 回滚锚（回滚 = 恢复 `sfx_dissolve@0.65` 借道）。 */
export const IRON_STEAM_AUDIO_RATE = 0.65;

/* [WXG-T-1177 / WXG-T-1353] 烫豆「熔融感知」升级——表现层常量，⛔ 非 systems-index §3 冻结常量。 */
/** 鼓胀过冲峰值 px（保留导出兼容旧注；新渲染改走等比 `IRON_BULGE_RATIO`）。 */
export const IRON_BULGE_PX = 3.2;
/** 鼓胀过冲等比系数（`gridCell × 0.12 × sin(π·fuseP)`，仅 0<fuseP<1 且非 D1，强化热熔 Q 弹闭缝感）。 */
export const IRON_BULGE_RATIO = 0.12;
/** 拍3 光泽扫带峰值 α（复用 palette.woodSheen）。 */
export const IRON_SHEEN_ALPHA = 0.62;
/** 拍2 柔雾热汽枚数（确定性布点，⛔ Math.random，L4；严格钳在盘面内容包围盒内）。 */
export const IRON_STEAM_COUNT = 9;
/** 扫光窗内蒸汽生命周期数。 */
export const IRON_STEAM_CYCLES = 3;
/** 蒸汽上升距离 px（Y-up 为正）。 */
export const IRON_STEAM_RISE_PX = 36;
/** 蒸汽基础半径 px（r = 基值 × (0.5 + 0.5×life)）。 */
export const IRON_STEAM_R_PX = 6.5;
/** 拍3 揭纸右上斜向卷角滑出位移 px。 */
export const IRON_PEEL_DRIFT_PX = 76;

/**
 * 裁定 1（用户 2026-09-16）：结算面板**延迟开**——庆祝先行放完再落遮罩。
 * [WXG-T-1164] 窗长由 `WAVE_MS` 改挂 `IRON_FINALE_MS`（3 段式演出放完才开木牌；
 * 300ms 起可点击快进，见 `IRON_SKIP_UNLOCK_MS`，代价上限已被快进对冲）。
 */
export const CLEAR_PANEL_DELAY_MS = IRON_FINALE_MS;
