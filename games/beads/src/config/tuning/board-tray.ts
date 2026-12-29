// [WXG-T-1372] Wave B1 拆分片：托盘常量、命中余量与托盘布局（原 `config/tuning/board.ts`，由 barrel 重导出）。

import { BEAD_DRAW_INSET } from './visual.js';

import { BEAD_CELL } from './board-grid.js';

import { DESIGN_W, TRAY_BAND } from './layout.js';

// ───────────────────────────────────────────────────────────── §3.4 tray
/**
 * 托盘容量**三档**（§3.4 v1.83，用户 2026-10-25 拍板）：**基础 12 → 首次激励视频 24 →
 * 二次激励视频 48，上限 48**。
 *
 * 依据（实测，非估算）：同一 BAC 策略 bot 在三档容量下重跑现池 10 关，基础槽 24→12 后
 * 步数普遍上升（L2 30→64、L8 22→43、L9 183→225），而 24/48 档对多数盘仍显著更低
 * （L2 30/22、L9 183/113）⇒ **容量本身构成一条难度轴**：小关在 12 槽下 2★ 紧平衡、
 * 3★ 需靠扩容（用户口径，已落为定价公式的基准档，见 `measuredLevelTime`）。
 * ⚠ 该轴**不单调**（bot 贪心：L5 48 槽 110 步 > 12 槽 64 步；L3/L7 24 槽略差于 12 槽）
 * ⇒ 用途限于「同一策略的相对读数」，⛔ 不得当「扩容必胜」的依据。
 *
 * 版面：`panelH(rows) = 54·rows + 18` ⇒ 1 行 72 / 2 行 126 / 3 行 180 / **4 行 234 = 带高
 * `TRAY_BAND` 234，恰好铺满、零溢出**（v1.24 定带高时的口径）。`btn_expand` 视觉
 * y∈[236,284] 在 1/2 行态不被压；3 行态压 14dp、4 行态整块覆盖——但 4 行 = 顶档，
 * 按钮本就该消失（`canExpand` 为假）⇒ 该重叠不可达。
 *
 * A1 语义不变：每关内有效、重开/换关重置（`Tray.reset()` 回第 0 档）。
 */
export const TRAY_TIER_SLOTS: readonly number[] = Object.freeze([12, 24, 48]);
/** 基础（未看广告）容量 = 第 0 档 = **12 槽（1 行）**。 */
export const TRAY_BASE_SLOTS = TRAY_TIER_SLOTS[0]!;
/** 顶档容量 = **48 槽（4 行，恰好铺满托盘带）= 广告可解锁的上限**。 */
export const TRAY_MAX_SLOTS = TRAY_TIER_SLOTS[TRAY_TIER_SLOTS.length - 1]!;
/** 可看的扩容广告次数 = 档数 − 1 = **2**（本关内计数，`Tray.reset()` 清零）。 */
export const TRAY_AD_EXPAND_COUNT = TRAY_TIER_SLOTS.length - 1;
/** Slots per tray row. */
export const TRAY_COLS = 12;
/**
 * Slot edge length.
 *
 * **[WXG-T-1248 方案 D · 2026-12-12]** 缩档 **48 → 42**（新版面诉求：旧 48 档下 `panelH` 三态
 * 放不下 666×138 定高槽位区，见 `trayPreviewFits`）⇒ `pitch 54 → 48`、12 列行宽 **642 → 570**、
 * `TRAY_BEAD_SIZE 44 → 38`、`TRAY_HIT_SIZE 60 → 54`（§3.4 / §3.8 同批顶版，changelog v2.22）。
 * 以下引 [WXG-T-261] 历史裁定原文（48/6 系快照，⛔ 不是现值）。
 * **[WXG-T-261 · 2026-10-06 用户裁定「托盘整体放大一些，两边离边缘不要太远 + 格缝加大」]**
 * 推翻 WXG-T-237 v4.0 的「1:1 不缩放」（当时 48→30），**尺回到旧 48/6 系**；但**保留 v4.0 的
 * mask 接线**（托盘槽用盘面 `cell` mask、珠用 `bead` mask，按 `size / BEAD_CELL` 等比缩放，
 * ⛔ 不另建托盘专属 mask）：
 * · `TRAY_SLOT = 48` · `TRAY_GAP = 6` ⇒ `pitch = 54`
 * · 12 列行宽 `12×48 + 11×6` = **642** ⇒ 每边留白 `(750 − 642) / 2` = **54**（v4.0 是 184）
 * · 托盘珠 `outer = TRAY_SLOT` ⇒ 珠面 = `48 − 2×(2×48/30)` ≈ **41.6**（等比内缩，⚠ 不是
 *   `TRAY_BEAD_SIZE` 那条 `48 − 4 = 44`，见其注）
 *
 * ⚠ **负面后果（诚实记，不隐去）**：3 行展开态 `panelH = 3×54 − 6 + 2×12 = 180` ⇒ 面板底
 * y=270 压到 `btn_expand` 视觉框（y∈[236,284]）≈14dp（最深一行**槽**只压 2dp）；2 行基础态
 * `panelH 126` ⇒ 底 y=324 不碰。该重叠在 v1.x 旧尺下同样存在，属在册 **E2 `[待真机]`** 同族，
 * ⛔ 不作本批判据。`systems-index §3` 冻结表随之顶版（§6 变更记录同批登记）。
 */
export const TRAY_SLOT = 48;
/**
 * 托盘珠绘制边长。**§3.4 v1.57（WXG-T-207-A）由 `view/bead-render.ts` 的私有绝对量升为
 * §3 派生常量**（K-012 补漏：它一直被 `view/view-model.ts` 与 `tests/bead-render.test.ts`
 * 消费，却不在冻结表内）。⚠️ 其中「4」= 槽内单边内缩 2px，是**未标定的绝对值**，
 * 随本单挂 `[待林绘澄]`（assets-spec §1.10.9 托盘族行：本单零改动）。
 *
 * ⚠️ **v1.57 引入的视觉反转（如实登记，assets-spec §1.10.8）**：旧尺 盘珠 50 > 托盘珠 44；
 * 32 基后 **盘珠 30 < 托盘珠 44**（托盘珠屏上径 = 盘珠 2.0×，旧尺为 1.16×）。可辩护理由
 * = 托盘是取子入口・大热区有利，但属**观感判断** ⇒ `[待真机]`；真机若判不可接受
 * ⇒ 同尺方案 `TRAY_SLOT 48→32`（连带重开 v1.42 三行态与 `btn_expand` 重叠 48px 的 E2
 * 真机重验）**属另案，不并入本单**。
 */
/**
 * **[WXG-T-237 v4.0]** 托盘珠的**名义边长**（不是 `drawFilledBead` 的 `outer`）。
 * `outer` 现取 `TRAY_SLOT`，内缩按 `outer / BEAD_CELL` **等比** ⇒ 实际珠面 = `SLOT − 2×(2×SLOT/30)`
 * ⛔ 本常量是**绝对**内缩 4，故 `SLOT ≠ 30` 时两者不等（SLOT=48 ⇒ 本值 44 vs 珠面 ≈41.6）。
 * 消费面（2026-10-06 grep 实测）= `TRAY_HIT_SIZE` 与 `bead-render.ts` 的 re-export，
 * **绘制路径不读它** ⇒ 本值是「命中框基准」而非视觉尺。
 * ⚠ 原值 44 属「托盘格 48 独立体系」；WXG-T-261 把 `TRAY_SLOT` 回到 48 后本值**随之回到 44**。
 */
export const TRAY_BEAD_SIZE = TRAY_SLOT - 2 * BEAD_DRAW_INSET;
/**
 * Slot gap. **[WXG-T-261 · 2026-10-06 用户裁定「托盘格子之间增加一些间隔」]** = **6**
 * ⇒ `pitch = 54`（v4.0 的 `BEAD_GAP 2` / pitch 32 一并推翻，尺回旧 6/54 系）。
 */
export const TRAY_GAP = 6;
/**
 * 托盘一行（12 列）总宽 = `TRAY_COLS × pitch − TRAY_GAP` = **[v2.22]** **570**（旧 48 档 642），
 * 每边留白 `(750 − 570) / 2` = **90**。
 * 派生自 §3.4 冻结族，⛔ 另硬编行宽。
 */
export const TRAY_ROW_WIDTH = TRAY_COLS * (TRAY_SLOT + TRAY_GAP) - TRAY_GAP;
/** 托盘面板竖向内边距（面板高 = rows×`pitch` − `TRAY_GAP` + 2×本值；**[v2.22]** pitch 48 / pad 24）。 */
export const TRAY_PANEL_PAD = 12;

/**
 * `[WXG-T-1073]` 托盘面板下沿被 `btn_expand` 压住的重叠量（dp）。
 *
 * 用户 2026-11-25 令「扩展按钮应该压住一部分底槽」。面板贴上沿 `TRAY_BAND.yMax`、自然高度只够
 * 槽区 ⇒ 1 行档面板底 378 vs 按钮顶 284 留 **94dp** 空隙、2 行档 40dp ⇒ 按钮读作浮在托盘外。
 * 面板底因此取 `按钮顶 − 本值`（少行档）。`[WXG-T-1082]` 由 12 收到 **8**：面板高改回自然高度后，
 * 1 行档「末行槽底 = 面板底 + PAD(12)」，12 会让槽底正好落在按钮顶（压线）；8 留 4dp 余量 ⇒
 * 按钮只轻微盖住面板下沿、不碰槽。
 */
export const TRAY_PANEL_BTN_OVERLAP = 8;
/**
 * 托盘**整体宽度**（面板外宽）= **666**（钉值）。
 * ⚠ **[WXG-T-1248 v2.22]** 槽缩 42 后派生式 `TRAY_ROW_WIDTH + 2×TRAY_PANEL_PAD` = 570 + 48 =
 * **618**，本值**不随槽缩被动收到 618**，仍钉 666 = 下述 v1.65 定的 fit 档横向目标宽沿用
 * （缩槽是为腾出版面，不是把盘面「适配」档一起缩）。
 * **[WXG-T-262 三续裁 v1.65]** = fit 档**横向目标宽度**正本：用户裁「（适配）放大效果还是
 * 不够宽，宽度需要对齐托盘整体宽度」⇒ `computeFitZoom` 钉到面板外框（⛔ 不是槽行宽）。
 */
export const TRAY_PANEL_WIDTH = 666;
/**
 * `btn_expand` 视觉尺寸（§3.4 v1.20 ← `assets-spec §1.3`：132×48、圆角旧 24）。
 * 热区高 88 来自 `accessibility C1`（48 < `TOUCH_MIN` ⇒ 视觉不变、热区扩大），
 * 二者同心，因此视觉在带下沿居中于热区（y∈[236,284]，热区 y∈[216,304]；
 * **v1.97** 随 `TRAY_BAND` 下沿 230→216 整体 −14，旧读数 [250,298]/[230,318]）。
 */
export const EXPAND_BTN_W = 132;
export const EXPAND_BTN_H = 48;
/** [EP12-S3] 木化 T4 档（tokens.md §2 `radius_btn_small` 16，原 §1.3 胶囊 24 作废）。 */
export const EXPAND_BTN_RADIUS = 16;
export const EXPAND_BTN_HIT_H = 88;
/** 按钮内 ▶ 三角边长（§1.3：12px）。 */
export const EXPAND_BTN_GLYPH_EDGE = 12;
/** ▶ 与文字间距（§1.3 未定，本项派生）。 */
export const EXPAND_BTN_GLYPH_GAP = 12;
/** 按钮文字（§1.3：「扩展」28px 白字；字宽由 `estimateLabelWidth` 运行时估出，⛔ 不硬编）。 */
export const EXPAND_BTN_LABEL = '扩展';
/** 无广告位时的限免扩槽按钮文字（12 → 24 槽免费直开）。 */
export const EXPAND_FREE_BTN_LABEL = '限免';
/**
 * [2026-12-24 用户反馈 #3/#11/#12] `btnConfirm9s` 九宫格木面（台面）视觉中心相对按钮几何中心的偏移。
 * 源纹 `456×160@2x` 台面 y≈4..138（底部阴影带占 ~18），映射到 48 高按钮后台面中心
 * ≈ `bottom + h/2 + 3`；文字 / 图标按此居中，而非按钮几何中心。
 */
export const EXPAND_BTN_DECK_CY_OFFSET = 3;
/** `baseline: 'middle'` 下 28px 中文墨迹中心比锚点高 1.5px（实测回针）⇒ 文字锚点回填。 */
export const EXPAND_BTN_TEXT_INK_DY = 1.5;

// ──────────────────────────────────────────────────────── §3.8 accessibility
/** Min hit area for *UI controls* (buttons/cards/gear). */
export const TOUCH_MIN = 88;
/**
 * 棋盘/托盘珠的外扩命中余量（设计 px）。**§3.8 v1.57（WXG-T-207-A）新冻结**：
 * 取代旧散文「名义尺寸外扩 8px」⇒ **冻规则不冻数字**（热区数值一律由本值派生）。
 */
export const BEAD_HIT_PAD = 8;
/**
 * Board/tray beads are the documented exception（不扩至 `TOUCH_MIN`，防跨格误触），
 * 相邻重叠按格心最近命中（S2 `input-control §2.2`，对齐 art `accessibility.md` F2）。
 *
 * **§3.8 v1.57 公式化**（随 §3.3 同批）：
 *  • `GRID_HIT_SIZE = BEAD_CELL + 2×BEAD_HIT_PAD` = **46**（旧字面 66 = 50+16，随基尺落 46）；
 *  • `TRAY_HIT_SIZE = TRAY_BEAD_SIZE + 2×BEAD_HIT_PAD` = **[v2.22]** **54**（旧 48 档 60）。
 * ⚠️ **旧 62 无出处，本单订正为 60**：`git log -S "TRAY_HIT_SIZE = 62"` 追至 `1c83776`，
 * `TRAY_SLOT+16 = 64` 与 `TRAY_BEAD_SIZE+16 = 60` 两条算法都得不出 62，而网格侧一致用
 * **珠名义**（`BEAD_CELL` 而非 pitch）⇒ 托盘侧对齐珠名义 = 60。−2px 触控方向 = 缩小与
 * `btn_expand` 的既存重叠（利好 E2 待验项），但仍是触控变化 ⇒ `[待真机]`。
 *
 * **三条与基尺无关的结构性不变式**（替代旧快照式 `52z < 66z`，由 `tests/tuning.test.ts` 钉住）：
 *  ① `GRID_HIT_SIZE > BEAD_PITCH` ⇔ `2×PAD > GAP`（16 > 2）⇒ **无死区**（ADR-0015 §3.3-4）；
 *  ② `GRID_HIT_SIZE ≥ BEAD_CELL`；
 *  ③ 相邻热区重叠量 = `GRID_HIT_SIZE − BEAD_PITCH = 2×PAD − GAP` = **14px，新旧同值**
 * （旧 66−52 = 14、新 46−32 = 14）⇒ `IMPACT-0020a` 的「HIT/PITCH 1.269→1.941」是**比值假警报**，
 * 真正要守的是重叠量与无死区，两者都没变。热区**不需上界**（相邻重叠本就是设计意图）。
 */
export const GRID_HIT_SIZE = BEAD_CELL + 2 * BEAD_HIT_PAD;
export const TRAY_HIT_SIZE = TRAY_BEAD_SIZE + 2 * BEAD_HIT_PAD;


// ───────────────────────────────────────────────────────── §3.4 tray layout

/**
 * 托盘面板 / 槽位派生几何（§3.4）。**单一真源**：渲染（`view-model.drawTray`）与
 * 命中（`beads-game/hit-test.hitTraySlot`）必须共用本函数 —— 各写一份就会出现「画出来的槽」
 * 与「点击落点」不一致的静默漂移（`powerupCardRects()` / `gridLayoutFor()` 判例，
 * WXG-T-062）。
 *
 * 垂直锚定：面板**贴上沿**（v1.20，原「带内居中」）—— 槽簇上移后，带下沿才能
 * 容下 `btn_expand` 的 88 热区而不与槽热区重叠（实测净空 11px）。
 * ⚠ 旧文此处写的是 **62 槽热区**；§3.8 v1.57 公式化后 `TRAY_HIT_SIZE = 60`（−2px）
 * ⇒ 与 `btn_expand` 的既存重叠**变小**（方向利好 v1.42 E2 待验项）。但旧括注的「实测净空
 * 11px」本身是**以 62 为热区量取证的快照数**，换 60 后需重测 ⇒ 不得当作仍成立，`[待真机]`。 */
export interface TrayLayout {
  readonly rows: number;
  /** 槽间距 = `TRAY_SLOT + TRAY_GAP` = **[v2.22]** 48（旧 48 档 54）。 */
  readonly pitch: number;
  /** 一行槽的总宽（12 列 = **[v2.22]** 570，旧 48 档 642）。 */
  readonly rowWidth: number;
  /** 槽行左缘（水平居中）。 */
  readonly left: number;
  readonly panelX: number;
  readonly panelBottom: number;
  readonly panelW: number;
  readonly panelH: number;
  /** 第 `col` 列槽心 x。 */
  slotCenterX(col: number): number;
  /** 第 `row` 行槽心 y（`row` 0 = 最上排，贴带上沿）。 */
  slotCenterY(row: number): number;
}

export function trayLayout(rows: number, width: number = DESIGN_W): TrayLayout {
  const pitch = TRAY_SLOT + TRAY_GAP;
  const rowWidth = TRAY_ROW_WIDTH;
  const left = (width - rowWidth) / 2;
  const naturalH = rows * pitch - TRAY_GAP + TRAY_PANEL_PAD * 2;
  // `[WXG-T-1082 · 用户 2026-11-25 令]` **面板高度只按槽行数（自然高度），靠整体下移去贴道具区**：
  // 用户实帧报「默认底槽太高了，只要满足两行的高度即可……整体槽要贴着下面道具区域」。
  // T-1073 曾把少行档面板**向下延伸**到按钮内（1/2 行 178 vs 自然 72/126）⇒ 面板读作一块高白板。
  // 现口径：`panelH = 自然高度`；底缘取「贴带顶」与「按钮轻微压住下沿」中**更靠下**的那个 ⇒
  // 少行档整体下移贴住 `btn_expand`（再往下就是道具区），多行档自然占满整带、依旧贴道具区。
  const btnTop = TRAY_BAND.yMin + (EXPAND_BTN_HIT_H - EXPAND_BTN_H) / 2 + EXPAND_BTN_H;
  const panelBottom = Math.min(TRAY_BAND.yMax - naturalH, btnTop - TRAY_PANEL_BTN_OVERLAP);
  return {
    rows,
    pitch,
    rowWidth,
    left,
    panelX: (width - TRAY_PANEL_WIDTH) / 2,
    panelBottom,
    panelW: TRAY_PANEL_WIDTH,
    panelH: naturalH,
    slotCenterX: (col: number) => left + TRAY_SLOT / 2 + pitch * col,
    // `[WXG-T-1082]` 槽位从**面板底往上排**（row = rows−1 贴面板下沿）：面板已整体下移贴按钮/道具区，
    // 槽随之下移同体；锚在**底**而非顶 ⇒ 槽位只依赖 `panelBottom`（1/2 行档同值 276）⇒ 与「是否画
    // 预览行」解耦，既有测试按 `ceil(capacity/12)` 取的槽心不会错位。
    slotCenterY: (row: number) =>
      panelBottom + TRAY_PANEL_PAD + TRAY_SLOT / 2 + pitch * (rows - 1 - row),
  };
}

/**
 * 虚线预览行是否留位（§3.4 v2.22 三档制的视觉配套）。
 *
 * 判据 = 再加一行后面板底是否仍在 `btn_expand` **视觉框上沿**之上：
 * · 基础档 1 行 + 1 预览 ⇒ 加行后最底行槽底 288 ≥ btnTop 284 ✅ 留（玩家看得到「还差一行」）；
 * · 24 槽 2 行 + 1 预览 ⇒ 加行后最底行槽底 282 < 284 ⛔ 不留（WXG-T-1302 槽 48 / PAD 12 后越界，
 *   GDD §3 TRAY_SLOT 行：「12 槽档留、24 槽档不留」）；
 * · 48 槽 3 行 ⇒ panelH 180 已满 TRAY_BAND 234 加不进第四行 ⇒ ⛔ 不留。
 * ⛔ 不另硬编 288/282/284：两侧都由 `trayLayout()` 与 `EXPAND_BTN_*` 派生。
 */
export function trayPreviewFits(unlockedRows: number): boolean {
  const btnTop = TRAY_BAND.yMin + (EXPAND_BTN_HIT_H - EXPAND_BTN_H) / 2 + EXPAND_BTN_H;
  // 方案 D 底槽三档适配（一档 666×138 / 二档 666×186 / 三档 666×234）：
  // 只要加绘预览行后末行槽底仍在扩展按钮视觉顶（btnTop = 284）之上（不遮槽），即保留虚线预览行。
  // 1 行档 300 ≥ 284 ✅ / 2 行档 288 ≥ 284 ✅ / 3 行档 240 < 284 ⛔。
  return trayLayout(unlockedRows + 1).slotCenterY(unlockedRows) - TRAY_SLOT / 2 >= btnTop;
}

/** 由托盘容量与可扩态推导实际绘制行数（含虚线预览行，与 `drawTray` / `trayDrawRows` 同源）。 */
export function trayDisplayRowsForCapacity(capacity: number, canExpand: boolean): number {
  const unlocked = Math.ceil(capacity / TRAY_COLS);
  return unlocked + (canExpand && trayPreviewFits(unlocked) ? 1 : 0);
}

/** 托盘面板视觉顶缘 Y（设计坐标 Y-up；1/2 行态 348/402，3/4 行态 450 = `TRAY_BAND.yMax`）。 */
export function trayTopY(rows: number): number {
  const lay = trayLayout(rows);
  return lay.panelBottom + lay.panelH;
}


/**
 * `btn_expand` 几何（§3.4 v1.20）：带**下沿**居底，视觉 132×48 居中于 132×88 热区。
 * 热区 = 命中框（`input-control §2.2` 对「按钮类 ≥ 88 用名义框」的例外，依 `accessibility C1`）。
 */
export function expandButtonLayout(): {
  readonly x: number;
  readonly bottom: number;
  readonly w: number;
  readonly h: number;
  readonly hitX: number;
  readonly hitBottom: number;
  readonly hitW: number;
  readonly hitH: number;
} {
  const x = (DESIGN_W - EXPAND_BTN_W) / 2;
  return {
    x,
    bottom: TRAY_BAND.yMin + (EXPAND_BTN_HIT_H - EXPAND_BTN_H) / 2,
    w: EXPAND_BTN_W,
    h: EXPAND_BTN_H,
    hitX: x,
    hitBottom: TRAY_BAND.yMin,
    hitW: EXPAND_BTN_W,
    hitH: EXPAND_BTN_HIT_H,
  };
}
