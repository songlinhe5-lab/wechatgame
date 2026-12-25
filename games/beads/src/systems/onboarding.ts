/**
 * `[WXG-T-1153 · TODO-FLOW-06]` 首关 15 秒零文字 3 步软引导**纯函数解析器**（spec §3）。
 *
 * 三步叙事（ux-spec §6.1 v1.5 / 计划 §3.5）：
 *  - **Step 0 建洞**：指向一颗「取回后自身可落」的盘面错位珠（`[WXG-T-1318]` 自落位守卫：
 *    珠色已有同色空洞，或与另一颗错位珠构成双色交换环——判据由 WXG-T-1153 spec §3 的
 *    「露出的洞可被其他错位珠直填」收紧，偏差已登记台账）；
 *  - **Step 1 取回露洞**：指向托盘最前空槽（点空槽收纳；2C 二次轻点同通道兼容）；
 *  - **Step 2 盘内直填**：先指同色空洞可直填的错位珠（2a），选中后指最近同色空洞（2b）。
 *
 * 引擎无关、零游戏状态、非锁死（只给提示指针，不拦截任何合法操作）。
 * 热路径纪律：结果复写调用方传入的 `out`；颜色统计固定复用模块级静态
 * `Int16Array(32)` ⇒ ⛔ 每次调用零堆分配（无 new / Set / Map / 字面量集合）。
 * 判定优先级 = spec §3 逐字锁定：2b → 2a → 1 → 0 → 兜底 → 安全退化 `-1`（绝不抛错）。
 */

import { GRID_MAX_COLS, GRID_MAX_ROWS } from '../config/tuning/board-grid.js';

/** 引导步号：`-1` = 无引导；`0` 建洞；`1` 取回露洞；`2` 盘内直填（2a/2b 共用步号）。 */
export type OnboardingStep = -1 | 0 | 1 | 2;

/** 自主退场门（用户拍板）：仅经托盘归位完成 ≥ 本值**组** ⇒ 才与颗数门共同判完成。 */
export const ONBOARDING_AUTONOMOUS_GROUPS = 3;
/** 自主退场门（用户拍板）：归位颗数 ≥ 本值 ⇒ 才与组数门共同判完成。 */
export const ONBOARDING_AUTONOMOUS_BEADS = 6;

/** 解析结果（调用方持有复用实例，逐帧原地复写；字段与快照引导腿一一对应）。 */
export interface OnboardingGuideResult {
  step: OnboardingStep;
  hintRow: number;
  hintCol: number;
  guideSlot: number;
}

/** 解析输入：只读盘面 / 托盘 / 锚事实（投影已写好的稳定缓冲，⛔ 不持状态）。 */
export interface OnboardingGuideInput {
  readonly gridRows: number;
  readonly gridCols: number;
  readonly cells: readonly {
    readonly void: boolean;
    readonly state: 'empty' | 'filled' | 'locked';
    readonly colorIdx: number;
    readonly beadColorIdx: number;
  }[];
  readonly traySlots: readonly {
    readonly state: 'free' | 'holding' | 'selected';
    readonly colorIdx: number;
  }[];
  readonly boardSelectedRow: number;
  readonly boardSelectedCol: number;
  readonly activeColorIdx: number;
  readonly emptyColorMask: number;
}

/** 各 `beadColorIdx`（1..31）的盘面错位珠总数（模块级复用，Pass 1 清零重算）。 */
const MISPLACED_COLOR_COUNTS = new Int16Array(32);

/**
 * `[WXG-T-1318]` 交换环掩码：`SWAP_TARGETS[u]` 的 bit `b` = 存在一颗珠色 `b` 的错位珠
 * 坐在目标色 `u` 的格上（模块级复用，Pass 1 清零重算）。珠色 `b` 坐在目标色 `t` 的格上 ⇒
 * `b` 有落点 ⇔ 洞色位图含 `b` 或 `SWAP_TARGETS[b]` 含 `t`（拿开对方即互落）。
 */
const SWAP_TARGETS = new Uint32Array(32);

/** 安全退化：四字段全归位（无目标可导 ⇒ 视图零图元）。 */
function retire(out: OnboardingGuideResult): void {
  out.step = -1;
  out.hintRow = -1;
  out.hintCol = -1;
  out.guideSlot = -1;
}

/**
 * 3 步引导解析（spec §3 判定优先级逐字实现）。
 * ⛔ 零堆分配：`out` 复写 + `MISPLACED_COLOR_COUNTS` 复用；越界 / 空盘 / 满槽
 * 等一切病态输入稳定走 `retire`，绝不抛错（spec §6 Scenario 8）。
 */
export function resolveOnboardingGuide(input: OnboardingGuideInput, out: OnboardingGuideResult): void {
  const rows = input.gridRows;
  const cols = input.gridCols;
  const cells = input.cells;
  const slots = input.traySlots;
  const total = rows * cols;
  const mask = input.emptyColorMask;
  const selected = input.boardSelectedRow >= 0;

  // ── 优先级 ① Step 2b：已选中与盘面空洞同色的错位珠 ⇒ 指最近同色空洞（切比雪夫，并列行主序）。
  if (selected && input.activeColorIdx > 0 && (mask & (1 << input.activeColorIdx)) !== 0) {
    let best = -1;
    let bestDist = 0x7fffffff;
    for (let i = 0; i < total; i++) {
      const c = cells[i]!;
      if (c.void || c.state !== 'empty' || c.colorIdx !== input.activeColorIdx) continue;
      const r = (i / cols) | 0;
      const col = i % cols;
      const dist = Math.max(Math.abs(r - input.boardSelectedRow), Math.abs(col - input.boardSelectedCol));
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    }
    if (best >= 0) {
      out.step = 2;
      out.hintRow = (best / cols) | 0;
      out.hintCol = best % cols;
      out.guideSlot = -1;
      return;
    }
  }

  // ── 优先级 ② Step 2a：盘面已有空洞，且存在与任一空洞底色同色的错位珠 ⇒ 行主序首颗。
  for (let i = 0; i < total; i++) {
    const c = cells[i]!;
    if (c.void || c.state !== 'filled') continue;
    if (c.beadColorIdx === c.colorIdx || c.beadColorIdx <= 0) continue;
    if (c.beadColorIdx < 32 && (mask & (1 << c.beadColorIdx)) !== 0) {
      out.step = 2;
      out.hintRow = (i / cols) | 0;
      out.hintCol = i % cols;
      out.guideSlot = -1;
      return;
    }
  }

  // ── 优先级 ③ Step 1：已选中盘面错位珠、盘面尚无直填洞、托盘有空槽 ⇒ 最前空槽。
  if (selected) {
    for (let i = 0; i < slots.length; i++) {
      if (slots[i]!.state === 'free') {
        out.step = 1;
        out.hintRow = -1;
        out.hintCol = -1;
        out.guideSlot = i;
        return;
      }
    }
  }

  // ── 优先级 ④ Step 0：开局态 ⇒ 优选「取回后自身可落」的错位珠（[WXG-T-1318] 自落位守卫）。
  // Pass 1（单遍）：托盘空槽数、交换环掩码、各错位色总数。
  MISPLACED_COLOR_COUNTS.fill(0);
  SWAP_TARGETS.fill(0);
  let freeSlots = 0;
  for (let i = 0; i < slots.length; i++) {
    if (slots[i]!.state === 'free') freeSlots++;
  }
  for (let i = 0; i < total; i++) {
    const c = cells[i]!;
    if (c.void || c.state !== 'filled') continue;
    const bead = c.beadColorIdx;
    if (bead <= 0 || bead === c.colorIdx || bead >= 32) continue;
    MISPLACED_COLOR_COUNTS[bead] = (MISPLACED_COLOR_COUNTS[bead] ?? 0) + 1;
    if (c.colorIdx >= 0 && c.colorIdx < 32) SWAP_TARGETS[c.colorIdx] = (SWAP_TARGETS[c.colorIdx] ?? 0) | (1 << bead);
  }
  // Pass 2（行主序）：自落位候选（`[WXG-T-1318]`）= 珠色已在洞色位图（取回立刻能填），
  // 或存在双色交换对（对方错位珠的珠色 = 本格底色，且对方格底色 = 本珠珠色 ⇒ 互落）；
  // 同类中优先「整组可收纳」（count ≤ freeSlots）、再「组更小」（小块优先，15 秒内可完成）、
  // 再行主序首格；全盘无自落位候选 ⇒ 降级取行主序首个错位格（教学不空转）。
  let loopRow = -1;
  let loopCol = -1;
  let loopFits = false;
  let loopCount = 0;
  let firstRow = -1;
  let firstCol = -1;
  for (let i = 0; i < total; i++) {
    const c = cells[i]!;
    if (c.void || c.state !== 'filled') continue;
    const bead = c.beadColorIdx;
    if (bead <= 0 || bead === c.colorIdx) continue;
    const r = (i / cols) | 0;
    const col = i % cols;
    if (firstRow < 0) {
      firstRow = r;
      firstCol = col;
    }
    if (bead >= 32) continue;
    const tgt = c.colorIdx;
    // [WXG-T-1318] 自落位守卫：珠色已有同色洞，或与某错位珠构成双色交换环。
    if (
      (mask & (1 << bead)) === 0
      && (tgt < 0 || tgt >= 32 || (SWAP_TARGETS[bead]! & (1 << tgt)) === 0)
    ) {
      continue;
    }
    const count = MISPLACED_COLOR_COUNTS[bead] ?? 0;
    const fits = count <= freeSlots;
    if (
      loopRow < 0
      || (fits && !loopFits)
      || (fits === loopFits && count < loopCount)
    ) {
      loopRow = r;
      loopCol = col;
      loopFits = fits;
      loopCount = count;
    }
  }
  if (loopRow >= 0 || firstRow >= 0) {
    out.step = 0;
    out.hintRow = loopRow >= 0 ? loopRow : firstRow;
    out.hintCol = loopRow >= 0 ? loopCol : firstCol;
    out.guideSlot = -1;
    return;
  }

  // ── 优先级 ⑤ 兜底：盘面已无错位珠，但托盘有可落空格的珠 ⇒ 指托盘珠 + 首个同色空格。
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i]!;
    if (s.state === 'free' || s.colorIdx <= 0 || s.colorIdx >= 32) continue;
    if ((mask & (1 << s.colorIdx)) === 0) continue;
    for (let k = 0; k < total; k++) {
      const c = cells[k]!;
      if (!c.void && c.state === 'empty' && c.colorIdx === s.colorIdx) {
        out.step = 2;
        out.hintRow = (k / cols) | 0;
        out.hintCol = k % cols;
        out.guideSlot = i;
        return;
      }
    }
  }

  // ── 安全退化（spec §6 Scenario 8：0×0 / 全 void / 全就位 / 全 locked / 满槽无洞）。
  retire(out);
}

/** 自主退场判据（spec §3）：组数与颗数**双门同满**才算完成。 */
export function isAutonomousOnboardingComplete(placedGroups: number, placedBeads: number): boolean {
  return placedGroups >= ONBOARDING_AUTONOMOUS_GROUPS && placedBeads >= ONBOARDING_AUTONOMOUS_BEADS;
}

// ───────────────────────── `[WXG-T-1428 · spec §3.1]` Layer A 场景 1 目标解析 ─────────────────────────

/** 场景 1 目标格解析结果（调用方持有复用对象，逐帧只写值；零分配）。 */
export interface Scene1TargetResult {
  row: number;
  col: number;
  colorIdx: number;
  /** `[WXG-T-1434]` 目标连通簇包围盒（无命中时四字段置 -1）。 */
  minRow: number;
  maxRow: number;
  minCol: number;
  maxCol: number;
}

/** 场景 1 簇 BFS 模块级复写缓冲（`GRID_MAX_ROWS × GRID_MAX_COLS`）。 */
const _s1Visited = new Uint8Array(GRID_MAX_ROWS * GRID_MAX_COLS);
const _s1Queue = new Int16Array(GRID_MAX_ROWS * GRID_MAX_COLS);

/**
 * 场景 1 步 3/5：找**连片同色错位豆簇**（4-邻接同珠色错位格，珠数 ≥ 2）。
 * `colorFilter > 0` 时只认该珠色（步 5 = 腾出洞的底色）；否则行主序首个合格簇。
 * 命中时 `out` = 簇首（行主序首格）与珠色；零堆分配（模块级 visited / 队列复用）。
 */
export function findScene1MisplacedCluster(
  grid: {
    readonly rows: number;
    readonly cols: number;
    cell(row: number, col: number): { readonly void: boolean; readonly state: string; readonly colorIdx: number; readonly beadColorIdx: number } | undefined;
  },
  colorFilter: number,
  out: Scene1TargetResult,
): boolean {
  const rows = grid.rows;
  const cols = grid.cols;
  if (rows <= 0 || cols <= 0 || rows > GRID_MAX_ROWS || cols > GRID_MAX_COLS) {
    out.minRow = -1; out.maxRow = -1; out.minCol = -1; out.maxCol = -1;
    return false;
  }
  const total = rows * cols;
  _s1Visited.fill(0, 0, total);
  for (let i = 0; i < total; i++) {
    if (_s1Visited[i] === 1) continue;
    const r = (i / cols) | 0;
    const c = i - r * cols;
    const seed = grid.cell(r, c);
    if (!seed || seed.void || seed.state !== 'filled') continue;
    const bead = seed.beadColorIdx;
    if (bead <= 0 || bead === seed.colorIdx) continue;
    if (colorFilter > 0 && bead !== colorFilter) continue;
    // 4-邻接同珠色错位格连通簇（visited 防重）；BFS 同步写全簇包围盒（零堆分配）。
    let head = 0;
    let tail = 0;
    _s1Queue[tail++] = i;
    _s1Visited[i] = 1;
    let compMinRow = r;
    let compMaxRow = r;
    let compMinCol = c;
    let compMaxCol = c;
    while (head < tail) {
      const cur = _s1Queue[head++]!;
      const cr = (cur / cols) | 0;
      const cc = cur - cr * cols;
      // up / down / left / right
      let ni = -1;
      if (cr > 0) ni = cur - cols;
      if (ni >= 0 && _s1Visited[ni] !== 1) {
        const nr = (ni / cols) | 0;
        const nc = ni - nr * cols;
        const n = grid.cell(nr, nc);
        if (n && !n.void && n.state === 'filled' && n.beadColorIdx === bead && bead !== n.colorIdx) {
          _s1Visited[ni] = 1;
          _s1Queue[tail++] = ni;
          if (nr < compMinRow) compMinRow = nr;
          if (nr > compMaxRow) compMaxRow = nr;
          if (nc < compMinCol) compMinCol = nc;
          if (nc > compMaxCol) compMaxCol = nc;
        }
      }
      if (cr + 1 < rows) {
        ni = cur + cols;
        if (_s1Visited[ni] !== 1) {
          const nr = (ni / cols) | 0;
          const nc = ni - nr * cols;
          const n = grid.cell(nr, nc);
          if (n && !n.void && n.state === 'filled' && n.beadColorIdx === bead && bead !== n.colorIdx) {
            _s1Visited[ni] = 1;
            _s1Queue[tail++] = ni;
            if (nr < compMinRow) compMinRow = nr;
            if (nr > compMaxRow) compMaxRow = nr;
            if (nc < compMinCol) compMinCol = nc;
            if (nc > compMaxCol) compMaxCol = nc;
          }
        }
      }
      if (cc > 0) {
        ni = cur - 1;
        if (_s1Visited[ni] !== 1) {
          const nr = (ni / cols) | 0;
          const nc = ni - nr * cols;
          const n = grid.cell(nr, nc);
          if (n && !n.void && n.state === 'filled' && n.beadColorIdx === bead && bead !== n.colorIdx) {
            _s1Visited[ni] = 1;
            _s1Queue[tail++] = ni;
            if (nr < compMinRow) compMinRow = nr;
            if (nr > compMaxRow) compMaxRow = nr;
            if (nc < compMinCol) compMinCol = nc;
            if (nc > compMaxCol) compMaxCol = nc;
          }
        }
      }
      if (cc + 1 < cols) {
        ni = cur + 1;
        if (_s1Visited[ni] !== 1) {
          const nr = (ni / cols) | 0;
          const nc = ni - nr * cols;
          const n = grid.cell(nr, nc);
          if (n && !n.void && n.state === 'filled' && n.beadColorIdx === bead && bead !== n.colorIdx) {
            _s1Visited[ni] = 1;
            _s1Queue[tail++] = ni;
            if (nr < compMinRow) compMinRow = nr;
            if (nr > compMaxRow) compMaxRow = nr;
            if (nc < compMinCol) compMinCol = nc;
            if (nc > compMaxCol) compMaxCol = nc;
          }
        }
      }
    }
    if (tail >= 2) {
      out.row = r;
      out.col = c;
      out.colorIdx = bead;
      out.minRow = compMinRow;
      out.maxRow = compMaxRow;
      out.minCol = compMinCol;
      out.maxCol = compMaxCol;
      return true;
    }
  }
  out.minRow = -1; out.maxRow = -1; out.minCol = -1; out.maxCol = -1;
  return false;
}

/** 场景 1 步 6：找行主序首个「底色 = `colorIdx` 的空可填格」（刚腾出的同色空位），
 * `[WXG-T-1434]` 并对该空洞做同色 4-邻接 BFS 写整片空位簇包围盒（零堆分配）。 */
export function findScene1EmptyOfColor(
  grid: {
    readonly rows: number;
    readonly cols: number;
    cell(row: number, col: number): { readonly void: boolean; readonly state: string; readonly colorIdx: number } | undefined;
  },
  colorIdx: number,
  out: Scene1TargetResult,
): boolean {
  const rows = grid.rows;
  const cols = grid.cols;
  if (colorIdx <= 0 || rows <= 0 || cols <= 0 || rows > GRID_MAX_ROWS || cols > GRID_MAX_COLS) {
    out.minRow = -1; out.maxRow = -1; out.minCol = -1; out.maxCol = -1;
    return false;
  }
  const total = rows * cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cell = grid.cell(r, c);
      if (!cell || cell.void || cell.state !== 'empty' || cell.colorIdx !== colorIdx) continue;
      _s1Visited.fill(0, 0, total);
      let head = 0;
      let tail = 0;
      const seed = r * cols + c;
      _s1Queue[tail++] = seed;
      _s1Visited[seed] = 1;
      let compMinRow = r;
      let compMaxRow = r;
      let compMinCol = c;
      let compMaxCol = c;
      while (head < tail) {
        const cur = _s1Queue[head++]!;
        const cr = (cur / cols) | 0;
        const cc = cur - cr * cols;
        let ni = -1;
        if (cr > 0) ni = cur - cols;
        if (ni >= 0 && _s1Visited[ni] !== 1) {
          const nr = (ni / cols) | 0;
          const nc = ni - nr * cols;
          const n = grid.cell(nr, nc);
          if (n && !n.void && n.state === 'empty' && n.colorIdx === colorIdx) {
            _s1Visited[ni] = 1;
            _s1Queue[tail++] = ni;
            if (nr < compMinRow) compMinRow = nr;
            if (nr > compMaxRow) compMaxRow = nr;
            if (nc < compMinCol) compMinCol = nc;
            if (nc > compMaxCol) compMaxCol = nc;
          }
        }
        if (cr + 1 < rows) {
          ni = cur + cols;
          if (_s1Visited[ni] !== 1) {
            const nr = (ni / cols) | 0;
            const nc = ni - nr * cols;
            const n = grid.cell(nr, nc);
            if (n && !n.void && n.state === 'empty' && n.colorIdx === colorIdx) {
              _s1Visited[ni] = 1;
              _s1Queue[tail++] = ni;
              if (nr < compMinRow) compMinRow = nr;
              if (nr > compMaxRow) compMaxRow = nr;
              if (nc < compMinCol) compMinCol = nc;
              if (nc > compMaxCol) compMaxCol = nc;
            }
          }
        }
        if (cc > 0) {
          ni = cur - 1;
          if (_s1Visited[ni] !== 1) {
            const nr = (ni / cols) | 0;
            const nc = ni - nr * cols;
            const n = grid.cell(nr, nc);
            if (n && !n.void && n.state === 'empty' && n.colorIdx === colorIdx) {
              _s1Visited[ni] = 1;
              _s1Queue[tail++] = ni;
              if (nr < compMinRow) compMinRow = nr;
              if (nr > compMaxRow) compMaxRow = nr;
              if (nc < compMinCol) compMinCol = nc;
              if (nc > compMaxCol) compMaxCol = nc;
            }
          }
        }
        if (cc + 1 < cols) {
          ni = cur + 1;
          if (_s1Visited[ni] !== 1) {
            const nr = (ni / cols) | 0;
            const nc = ni - nr * cols;
            const n = grid.cell(nr, nc);
            if (n && !n.void && n.state === 'empty' && n.colorIdx === colorIdx) {
              _s1Visited[ni] = 1;
              _s1Queue[tail++] = ni;
              if (nr < compMinRow) compMinRow = nr;
              if (nr > compMaxRow) compMaxRow = nr;
              if (nc < compMinCol) compMinCol = nc;
              if (nc > compMaxCol) compMaxCol = nc;
            }
          }
        }
      }
      out.row = r;
      out.col = c;
      out.colorIdx = colorIdx;
      out.minRow = compMinRow;
      out.maxRow = compMaxRow;
      out.minCol = compMinCol;
      out.maxCol = compMaxCol;
      return true;
    }
  }
  out.minRow = -1; out.maxRow = -1; out.minCol = -1; out.maxCol = -1;
  return false;
}
