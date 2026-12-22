// [WXG-T-1372] Wave B1 拆分片：锚点解算、作品墙、字模招牌与缩略档（原 `config/tuning/menu.ts`，由 barrel 重导出）。

import { ARCS } from '../arcs.js';

import { BEAD_CELL, BEAD_GAP } from './board.js';

import { DESIGN_H, DESIGN_W, SAFE_BOTTOM_H, SAFE_EDGE_MARGIN, SAFE_TOP_H, getDevSafeInsets, menuTopbarTop } from './layout.js';

import { BEAD_DRAW_INSET } from './visual.js';

/** {@link menuAnchors} 入参（全部**屏幕逻辑 px / dp**，接口原值；宿主无该接口时传 **`null`** ⇒ 兜底）。 */
export interface MenuAnchorsInput {
  /** `safeArea.top`（dp）；**0 = 合法值**（非刘海机）；`null`（web/node 无接口）⇒ `SAFE_TOP_H` 兜底。 */
  readonly safeTopDp: number | null;
  /** `PlatformInfo.capsuleBottomDp`；`null`/≤0 ⇒ 顶栏走 `MENU_TOPBAR_TOP_FALLBACK`。 */
  readonly capsuleBottomDp: number | null;
  /** `PlatformInfo.safeAreaBottom`（= windowH − safeArea.bottom，dp，**窗口底基准** · WXG-T-447）；0 = 无 Home 条；`null` ⇒ `SAFE_BOTTOM_H`。 */
  readonly safeBottomDp: number | null;
  /** `getWindowInfo().windowWidth`（dp）⇒ 换算系数 k = 750/它；≤0 ⇒ k 无效全走兜底。 */
  readonly windowWidthDp: number;
  /** 系高 H（设计 px）= Viewport **动态档实际值**（宽恒定 ⇒ 逐机 1334~1630）；≤0 ⇒ `DESIGN_H`。 */
  readonly designHeight: number;
}

/**
 * 逐机输入解算产物。
 *
 * `[WXG-T-585]` 2026-11-07 切生产后**只留四件**：v2 版面是坐标图绝对坐标，全部件位置由
 * `MENU_V2` + `menuBackdropTopPad(H, btTopY, st, sb)` 定 ⇒ 输入侧只剩「屏高 / 上下安全区 /
 * 顶栏钮顶」需要逐机算。v1 的 gap/sign/case/cta 链式字段（`zone` / `gapTop` / `gapBot` /
 * `signTopY` / `signBotY` / `barTopY` / `caseTopY` / `caseBotY` / `ctaTopY` / `ctaBotY` /
 * `caseCenterY`）已随 `anchoredGeoV1` 一并删除，⛔ 不要按旧文档再补回来。
 * 输出已翻成视图设计空间（**y 向上**、原点左下）。
 */
export interface MenuAnchors {
  readonly H: number;
  /** 顶隙换算后的 st（设计 px，裸换算）。 */
  readonly st: number;
  /** 底 inset（设计 px，裸换算）。 */
  readonly sb: number;
  /** 顶栏钮**顶缘**（y-up）= H − bt，bt = cap+4（走 `menuTopbarTop`，+4 只此一处）。 */
  readonly btTopY: number;
}

/**
 * 输入 → 逐机四件（**纯函数**：只接五个数，不 import cc/wx/DOM ⇒ Node 可测，L2/L3）。
 *
 * 接口优先语义沿用 v1.75（判例 K-124）：接口在场就只信接口，⛔ 不 `max` 静态宏。
 * ⚠ 与 `safeEdgeInset` 的一处**有意差异**：顶/底 inset 的 **0 是合法接口值**（非刘海机顶隙 0/
 * 无 Home 条机底隙 0，落地单 §4 SE・Android 两档即此），只有 `null`（宿主读不到接口）才走兜底；
 * 胶囊底维持旧口径（真值恒 > 0，适配层已把脏值归一 `null`）。
 * ⚠ **裸换算**（`round(dp×k)`）：本函数内 ⛔ 不 +`SAFE_EDGE_MARGIN`
 * （唯一例外 = bt，经 `menuTopbarTop` 自带 +4，与落地单 `bt = cap + 4` 同值不双加）。
 */
export function menuAnchors(input: MenuAnchorsInput): MenuAnchors {
  const { safeTopDp, capsuleBottomDp, safeBottomDp, windowWidthDp, designHeight } = input;
  const k = windowWidthDp > 0 ? DESIGN_W / windowWidthDp : 0;
  // dev 测具（harness `?st=&cap=&sb=`）优先：真机接口的 safeArea 在浏览器里读不到，
  // 不注入则 6 档机型全走兜底、胶囊差异看不出来。宿主/单测不注入 ⇒ 下面三行逐字不变。
  const dev = getDevSafeInsets();
  const st = dev ? dev.st : (safeTopDp !== null && safeTopDp >= 0 && k > 0 ? Math.round(safeTopDp * k) : SAFE_TOP_H);
  const sb = dev ? dev.sb : (safeBottomDp !== null && safeBottomDp >= 0 && k > 0 ? Math.round(safeBottomDp * k) : SAFE_BOTTOM_H);
  const H = designHeight > 0 ? designHeight : DESIGN_H;
  const bt = dev ? dev.cap + SAFE_EDGE_MARGIN : menuTopbarTop(capsuleBottomDp, windowWidthDp);
  // 翻 y-up（原点左下）
  return { H, st, sb, btTopY: H - bt };
}


// ─────────── 作品墙（EP12-S6 §5.1 L1「木框橱窗」；主菜单与 `levels` overlay **共用**同一组几何
//             ⇒ 陈列序与格口径单源。旧 `meta-view::levelsLayout()` 内 `cols=4/cellSize=120/gap=22`
//             三枚字面即本组常量（§3.0 D-1「沿用实装值零新常量」的落点）。
/** 作品墙列数（`wall_capacity` 派生项之一；EP13-FU-1 · tls §3 v1.3 由 4 收到 **3** ⇒ 与现池 9 关恰满）。 */
export const WALL_COLS = 3;
/** 作品墙行数（9 关现状 = 单层墙，⛔ 轮播/分带归 S6 Out）。 */
export const WALL_ROWS = 3;
/** 作品格边长（≥ `TOUCH_MIN` 88 ⇒ 热区达标）。 */
export const WALL_CELL = 120;
/** 作品格间距。 */
export const WALL_GAP = 22;
/**
 * 一屏作品格容量 = `wall_capacity`（§3.0 D-1 实装值 12）。**容量语义（EP13-S2 起）**：
 * 墙集合 = 本大关清单（`arcs.ts::levelRefs` 展开）⇒ 本值只封**单大关清单**的展示上限；
 * 清单短于容量的槽由视图读成 `undefined` ⇒ 空槽、零事件；清单超容量本版 ⛔ 不实现分页
 * （`tls §8.2 TODO-2`：本版 9 ≤ 12 不触发 Q12）。
 */
export const WALL_CAPACITY = WALL_COLS * WALL_ROWS;
/** 木框内衬（纸底边缘 → 网格外沿），线框 22（与 `WALL_GAP` 同档，非新数值）。 */
export const WALL_FRAME_INSET = 22;
/**
 * 主菜单网格**上沿** y（= 第 1 行作品格的**上边**；本设计空间 y 向上，`meta-view::pushWallCells`
 * 由此逐行下推）。橱窗框带由它派生：
 * 顶 = `WALL_GRID_TOP + WALL_FRAME_INSET` = **920**，底 = 顶 −（墙高 404 + 2×INSET）= **472**。
 * ⚠ `[待实测]` 回填偏差登记：`menu-architecture §5.1` 建议橱窗带 y∈[540,940]（高 400），而
 * 墙高实算 `3×120 + 2×22 = 404` **放不下内衬** ⇒ 本批按「框带 ≥ 墙高 + 2×INSET」实算取
 * [472,920]（顶 −20、底 −68）；主钮顶 448 与框底 472 间隙 24，slogan 底（968−14）与框顶 920 间隙 34。
 */
export const WALL_GRID_TOP = 898;
/** 空槽虚线段长（`§5.4`「未解锁 = 虚线空槽（既有语言）」；同 `view-model::drawDashedRect` 的 6/4 判例值）。 */
export const WALL_SLOT_DASH = 6;
/** 空槽虚线间隔（同上；⚠ 与 `view-model` 私有实现的 6/4 **同值不同源**，归并需授权 ⇒ 本批不越界改该文件）。 */
export const WALL_SLOT_DASH_GAP = 4;

// ─────────── 走马灯小卡常量组（`CAROUSEL_W/H/THUMB_N/THUMB_AREA/TEXT_BAND`）已随白卡退场
//   （`[WXG-T-281]` 用户裁定：走马灯中间只展示 Boss 图、未通关置灰、点图进选关 ⇒
//   menu-architecture §1.3「单卡进度展示」被本裁覆盖；卡位/热区 = `anchoredGeo.bossBox`，历史坐标读 git 史）。


// ─────────── 招牌珠拼 `beadText` 档（EP12-S6 · 子单 T-2B · WXG-T-269-S6）
//   正本 = `games/beads/design/art/specs/menu-wall-signage-spec.md`（林绘澄 T-1）**§1.4 档公式重算 / §1.5 位表档 /
//          §0.4 珠面地板三口径 / §0.7 新常量落点**；版面口径 = `menu-architecture.md §5.3`（该节预登记
//          `SIGN_*` 命名 ⇒ 本组同名，回写行见 T-1 §6.4）。
// ⛔ **不进 `systems-index §3`**（菜单屏不在 §3.1 带表 ⇒ 零 §3 变更；art-owned 版面派生值，
//   判例同 `DIFFICULTY`（`Object.freeze` 组）与 `PAUSE_PANEL_H` / 本文件 `MENU_*`·`WALL_*`（`const` 冻结）
//   —— 本组沿用 `WALL_*` 同族 **flat `SIGN_*` 命名**，以便与 T-1 §0.7 建议名逐字对齐、零第二口径）。
// 不变式（T-1 §1.4，本组的**存在理由**）：令 `n·d = 120` ⇒ 总宽 `5.5·n·d = 660`、单字框 `120×120`、
//   字间 `(n/2)·d = 60` **皆与 `n` 无关** ⇒ 升档对版面零扰动，代价全落在 `d` 与珠数 `n²` 上。
/**
 * 字模阵边长 `n`（位表 = `n×n` 布尔方阵，真源 `config/sign-glyphs.ts`）。
 * **10** = 主理人裁定档（8×8 经 T-1 §1.3 判「行预算不足 + 三类结构损失」不可辨 ⇒ 升档落用户预授权）。
 */
export const SIGN_MATRIX_N = 10;
/**
 * 招牌珠距 `d`（= 字模格距，设计 px）。**12** 是「守宽上限」与「口径 B 地板下限」**恰好重合**的唯一一档
 * （`d_max = ⌊702 / (5.5·10)⌋ = 12 = d_min(B)`，T-1 §1.4 注 2）⇒ 既无放大余地也无缩小的余地（除非换 `n`）。
 * ⚠ 验收③ 的「`d ∈ [10,15]`」由 {@link signPitchFor} 的档换算式覆盖（`n=8→15`、`n=10→12`、`n=12→10` 破地板）。
 */
export const SIGN_BEAD_PITCH = 12;
/** 字间 / 单字框 之比（`menu-wall-signage-spec §0.5`「字间 = 半字宽」⇒ 120×0.5 = 60）。 */
export const SIGN_GLYPH_GAP_RATIO = 0.5;
/**
 * 总宽系数（T-1 §1.4 重算式）：`总宽 = 4·n·d + 3·(n/2)·d = 5.5·n·d`；`n=8` 时退化 = 原 §5.3 的 `44d`。
 * ⇒ 由 {@link signPitchFor} 反解上界 `d ≤ 702 / (5.5·n)`。
 */
export const SIGN_WIDTH_COEF = 5.5;
/** 屏边距（`tokens.md §4` `space_screen_edge` = **24**，在册值 ⇒ 可用宽 `750 − 2×24 = 702`）。 */
export const SIGN_PAGE_EDGE = 24;
/** 珠面地板（T-1 §0.4 的 ≥8 下界；主理人裁**口径 B = 真几何**为准、A 为对照）。 */
export const SIGN_FACE_FLOOR = 8;
/**
 * 真几何内缩比（口径 B）：`1 − 2·BEAD_DRAW_INSET / BEAD_CELL` = **26/30 ≈ 0.8667**。
 * ⚠ 与 `drawFilledBead` 的等比内缩通道**同一条算式**（`bead-render.ts` `inset = drawInset·outer/BEAD_CELL`）
 *   ⇒ 传 `targetColorIdx` 即吃到它，本值不是新引入的尺子（`tuning.ts:67–72` 现装注）。
 * ⚠ T-1 §0.4 表内「珠面恒 = 0.733 × 外缘」= `BEAD_DRAW_INSET` **改 4→2 之前**的遗留读数；
 *   现值 26/30 与 §3.2 实测表（32.9 / 19.1 / 8.67）逐档吻合 ⇒ 差异列入回写清单（交主理人中转 art）。
 */
export const SIGN_FACE_RATIO = (BEAD_CELL - 2 * BEAD_DRAW_INSET) / BEAD_CELL;
/** 口径 B（真几何）下满足地板的最小 `d`（`(d−2)·26/30 ≥ 8 ⇒ d ≥ 11.23 ⇒ 12`）。 */
export const SIGN_PITCH_MIN_B = 12;
/** 口径 A（§5.3 字面 `d − BEAD_GAP`）下的最小 `d`（= 10）；仅作对照列，⛔ 不作落码判据。 */
export const SIGN_PITCH_MIN_A = 10;
/** 旧 §5.3 大档上限（`n=8` 时 `d = 15`；亦即验收③区间的上端）。 */
export const SIGN_PITCH_MAX = 15;
/** 回落档字模阵（T-1 §3.8 回退序 **5**：性能不达标时招牌回落 `8×8`，省 343 命令，代价 = 不可辨性回归）。 */
export const SIGN_FALLBACK_MATRIX_N = 8;
/**
 * 招牌珠色索引（S0 硬约束③ ⇒ **既有珠色**，走 `beadInksFor`/`endpointOf` 通道，⛔ 不取 UI token）。
 * **0 = art 未定值**（T-1 §1.7 明文「本轮不写死」，索引待 `[待真机]` 观感裁定后由回写单定）
 *   ⇒ 视图侧按该节给出的**建议口径**确定性派生 = 「demo 十色中 `relativeLuminance` 最高的一档」；
 *   art 回写填 `1..10` 后即覆盖派生（一行改值、无第二通道）。⛔ 不得在此填十六进制。
 */
export const SIGN_INK_IDX = 0;
/** 单字外接框边长 = `n·d`（= **120**，与 `WALL_CELL` 同值但**不同语义**，勿互推）。 */
export const SIGN_GLYPH_BOX = SIGN_MATRIX_N * SIGN_BEAD_PITCH;
/** 字间 = `(n/2)·d`（= **60**；不变式下与 `n` 无关）。 */
export const SIGN_GLYPH_GAP = SIGN_GLYPH_BOX * SIGN_GLYPH_GAP_RATIO;
/** 招牌总宽 = `5.5·n·d`（= **660** ≤ {@link SIGN_AVAIL_W} 702 ⇒ 守宽上限）。 */
export const SIGN_TOTAL_W = SIGN_WIDTH_COEF * SIGN_MATRIX_N * SIGN_BEAD_PITCH;
/** 可用宽 `W_avail = DESIGN_W − 2·space_screen_edge`（= **702**）。 */
export const SIGN_AVAIL_W = DESIGN_W - 2 * SIGN_PAGE_EDGE;

/**
 * 档换算（T-1 §1.4 上界反解）：给定字模阵 `n` ⇒ **守版面宽度上限**的 `d = ⌊W_avail / (5.5·n)⌋`，
 * 并钳进验收③区间 `[SIGN_PITCH_MIN_A, SIGN_PITCH_MAX]`。纯函数、零分配。
 */
export function signPitchFor(n: number): number {
  const raw = Math.floor(SIGN_AVAIL_W / (SIGN_WIDTH_COEF * n));
  return Math.min(SIGN_PITCH_MAX, Math.max(SIGN_PITCH_MIN_A, raw));
}
/** 口径 B（真几何，**主理人裁定的地板口径**）：`face = (d − BEAD_GAP) × 26/30`。 */
export function signFaceB(d: number): number {
  return (d - BEAD_GAP) * SIGN_FACE_RATIO;
}
/** 口径 A（`menu-architecture §5.3` 字面）：`face = d − BEAD_GAP`；仅对照，⛔ 不作判据。 */
export function signFaceA(d: number): number {
  return d - BEAD_GAP;
}
/** 该字模阵在口径 B 下是否可行（`d = signPitchFor(n)` ⇒ 面 ≥ {@link SIGN_FACE_FLOOR}）。 */
export function signTierOk(n: number): boolean {
  return signFaceB(signPitchFor(n)) >= SIGN_FACE_FLOOR;
}

// ─────────── 作品格珠拼缩略档（EP12-S6 · 子单 T-2B；正本 = `menu-wall-signage-spec` §3.1/§3.2/§3.3/§3.4）
//   主理人裁定：**案乙**（缩略区 84、现装占位几何不动）+ **5×5 主色块聚合** + **单格 ≤ 25 珠硬判据**。
//   同 `SIGN_*` 纪律：art-owned 派生版面值，⛔ 不进 §3。
/**
 * 缩略字模阵 `n`（**5** = 推荐档）。档上限由案乙的 84 区收到 **7**（面 8.67 压线；8×8 的 7.37 越地板，
 * T-1 §3.4）⇒ 回退杠杆（§3.8 序 2/3）走 **5 → 4 → 3**，⛔ 不越 7。
 */
export const THUMB_MATRIX_N = 5;
/** 缩略区顶内缩（格顶 → 缩略区顶，= 8；T-1 §3.4 案乙，值标 `[待实测]`）。 */
export const THUMB_TOP_INSET = 8;
/** 格底文字带（星位所在，= 28；⚠ 编号已随 T-2B「缩略 + 星」退场 ⇒ 本带只承载星 ⇒ 差值登记回写清单）。 */
export const THUMB_STAR_BAND = 28;
/** 缩略区边长 = `WALL_CELL − THUMB_TOP_INSET − THUMB_STAR_BAND`（= **84**，由三件派生 ⇒ 无第二份可漂移读数）。 */
export const THUMB_AREA = WALL_CELL - THUMB_TOP_INSET - THUMB_STAR_BAND;
/**
 * 单格珠数**硬上限** = `THUMB_MATRIX_N²`（= **25**，T-1 §3.3「K-6 关键输入，请作为判据入册」）。
 * ⚠ 本上限只押在 `n²`、与关卡规模**解耦**（聚合规则自动兜住 L10+ 的大盘）⇒ 这正是本规则的性能安全性来源，
 *   `tests/menu-thumb-primitives.test.ts` 以「任意 pattern ⇒ 珠数 ≤ 25」的构造反例正面钉住。
 */
export const THUMB_BEADS_MAX = THUMB_MATRIX_N * THUMB_MATRIX_N;

// ─────────── 选关版面（`[WXG-T-503]` 改判回弹窗；正本 = `design/ux/level-select-page-layout.md` v0.7 §2）
//   弹窗 600×720 内 3×3 格 = **`WALL_CELL`(120) / `WALL_GAP`(22)**（与作品墙同一套，⛔ 不造第二套格径），
//   缩略 = `THUMB_AREA`(84)；返回 240×88 @ 板底 +50。
//   ⚠ 原整页档 `LEVELS_CELL/GAP/GRID_*/THUMB_AREA/BACK_*/NAV_*` 已随 WXG-T-503 退场（ADR-0032 D5 改判）。

/**
 * `[WXG-T-271 / ADR-0031 DEC=C′]` boss 关缩略**静态位图**映射（`level.id` → `textureId`）。
 *
 * 命中**且**宿主已装载该 `textureId` ⇒ `drawLevelThumb` 发**一条** `blit` 将原图按面铺满缩略区；
 * 未命中 / 未就绪 ⇒ 逐字节回退程序化缩略（§19「未命中一律矢量回退」）。
 * ⛔ src 不存 Cocos 资产路径（bundle/path 属宿主 `beads-blit-carrier.ts`）；
 * `BeadsLevelRaw` 不带 `kind`（boss 只在生成期排序标）⇒ 映射按显式 `id` 键，新 boss 关追加条目。
 * EP13-S4：键/图**按大关表派生**（每行 `levelRefs` 末区间 `to` = 该大关收尾关，图 = 行内 `textureId`）；
 * 旧码硬取首行 `OPEN_ARCS[0]` ⇒ 多过大关时后几行会错用首关图，已消除。
 * `[WXG-T-1023]` 两章 `showcase` 已按用户裁定退场（themes 运行时副本删除）⇒ 本表**当前为空**；
 * 未来配位图展品 = 章文件加回 `showcase` + 重生成 + 投放 themes 副本（机制零改动接回）。
 */
export const BOSS_THUMB_TEXTURES: Readonly<Record<number, string>> = (() => {
  const map: Record<number, string> = {};
  for (const arc of ARCS) {
    const last = arc.levelRefs[arc.levelRefs.length - 1];
    if (last !== undefined && arc.textureId !== undefined) map[last[1]] = arc.textureId;
  }
  return Object.freeze(map);
})();
/**
 * `[WXG-T-1023]` **boss 关号键集**（各大关收尾关，1-based）——与展品映射**解耦**：
 * `isBossLevelId` / 结算发豆分档只认章结构（`levelRefs` 末关），不依赖该章是否配位图展品。
 * 旧实现经 {@link BOSS_THUMB_TEXTURES} 派生，展品退场会把 boss 关判定一并清空（断发豆分档）。
 */
export const BOSS_LEVEL_IDS: Readonly<Record<number, true>> = (() => {
  const map: Record<number, true> = {};
  for (const arc of ARCS) {
    const last = arc.levelRefs[arc.levelRefs.length - 1];
    if (last !== undefined) map[last[1]] = true;
  }
  return Object.freeze(map);
})();
/**
 * boss 关判定（`levelId` = **1-based 关号** = 某大关收尾关）。
 *
 * 与 {@link BOSS_LEVEL_IDS} **同源派生**（同一份 `ARCS.levelRefs` 末区间）——
 * ⛔ 不新建第二份 boss 真源：`BeadsLevelRaw` 本就不带 `kind`（boss 只在生成期排序标）。
 * 用途 = 结算发豆分档（Boss 关首通 40/60/80、复刷 10/2；普通关 20/30/40、5/1）。
 */
export function isBossLevelId(levelId: number): boolean {
  return Object.prototype.hasOwnProperty.call(BOSS_LEVEL_IDS, levelId);
}

/**
 * `[WXG-T-923]` 关号 → 所属大关区间 `[from, to]`（1-based，含两端）；未命中 ⇒ `undefined`。
 * 与 {@link isBossLevelId} 同源（`ARCS.levelRefs`），供通关画面「本章总览」取行范围；
 * ⛔ 不写死关号、⛔ 不在生成物 `arcs.ts` 里加手写函数（会被 `levels:sync` 覆盖）。
 */
export function arcRangeOfLevel(levelId: number): readonly [number, number] | undefined {
  for (const arc of ARCS) {
    const first = arc.levelRefs[0]?.[0];
    const last = arc.levelRefs[arc.levelRefs.length - 1]?.[1];
    if (first !== undefined && last !== undefined && levelId >= first && levelId <= last) {
      return [first, last];
    }
  }
  return undefined;
}

/** 回退档序（§3.8 序 2/3 预置杠杆，逐级触发、不并行）。 */
export const THUMB_TIERS: readonly number[] = Object.freeze([5, 4, 3]);
/** 虚线空槽档回退（§3.8 序 4：空格改 48 档格径 ⇒ 48 条 line/格 降为 20 条）。 */
export const WALL_SLOT_FALLBACK_CELL = 48;

/** 缩略格距 = `THUMB_AREA / n`（5 档 = **16.8**，与 T-1 §3.2 实测表同值）。 */
export function thumbPitchFor(n: number): number {
  return THUMB_AREA / n;
}
/** 缩略珠的**绘制外缘**（喂给 `drawFilledBead` 的 `size`）= `d − BEAD_GAP` ⇒ 面 = 外缘 × 26/30 = 口径 B。 */
export function thumbOuterFor(n: number): number {
  return thumbPitchFor(n) - BEAD_GAP;
}
