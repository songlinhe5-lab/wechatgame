/**
 * BeadGrid — the S3 runtime pattern matrix, the single progress authority.
 *
 * v2.0 (错位归位, bead-grid §2.2): `filled` is no longer one terminal state.
 * It splits by **bead colour vs 底色 (pattern-required colour)**:
 *   - `filled(就位)` — bead colour == required colour: **terminal**, no
 *     outgoing transition (not even retrieve; §2.2「就位珠不可转移」);
 *   - `filled(错位)` — bead colour != required colour: the only outgoing edge
 *     is **retrieve** (`retrieve()` → `empty`, precondition: tray has a free
 *     slot, enforced by the adjudicator in `systems/retrieve.ts`).
 *
 * Per-cell colour model (v2.0): `colorIdx` is now ALWAYS the 底色 — the colour
 * the pattern requires at that cell (0 for locked/void); `beadColorIdx` is the
 * colour of the bead currently occupying the cell (0 = none). `misplaced` =
 * filled && beadColorIdx !== colorIdx.
 *
 * The charset was validated at BOOT (validateBeadsLevel); this class keeps only
 * defensive assertions (bead-grid §2.1 — the two layers do not repeat work).
 * Character decoding is NOT re-implemented here: it comes from
 * `config/bead-charset.ts`, the single table shared with the validator.
 * Row 0 of the pattern is the TOP row (ADR-0004 authoring order), matching
 * `rowCenterY(i)` (§3.3).
 */

import { colorIndexOfChar } from '../config/bead-charset.js';

export type CellState = 'empty' | 'filled' | 'locked';

export interface GridCell {
  state: CellState;
  /** 底色 — the colour the pattern requires here; 0 for locked/void cells. */
  colorIdx: number;
  /**
   * Colour of the bead currently on the cell (v2.0); 0 when empty. Differs
   * from `colorIdx` exactly on misplaced cells. Locked/void: always 0.
   */
  beadColorIdx: number;
  /**
   * True for `.` cells: outside the pattern shape — not fillable, never
   * counted for completion, rendered as background. Mechanically a `locked`
   * variant (levels-spec §4 counts 可填格 = coloured cells only).
   */
  void: boolean;
}

export class BeadGrid {
  readonly rows: number;
  readonly cols: number;
  private readonly _cells: GridCell[];
  private readonly _fillableTotal: number;
  /** `[WXG-T-1056]` 非 void 格的**列轴跨度**（含 `x` 锁定格，口径同缩略墨界 T-1055）；全 void ⇒ `cols`。
   * 构造期一次算好 ⇒ 初始 fit 读它零扫描、零分配。 */
  private readonly _contentCols: number;
  private readonly _contentRows: number;
  /** 非 void 实豆包围盒（构造期一次计算，含端点；相机边界夹取用）。 */
  readonly contentMinRow: number;
  readonly contentMaxRow: number;
  readonly contentMinCol: number;
  readonly contentMaxCol: number;
  private _filledCount = 0;
  /** Misplaced (`filled` with bead ≠ 底色) counter, maintained incrementally. */
  private _misplacedCount = 0;
  /** `[WXG-T-1396]` 单调写版本号：仅实际改盘时自增（快照/导航脏标缓存读它）。 */
  private _version = 1;

  constructor(pattern: readonly string[]) {
    this.rows = pattern.length;
    this.cols = pattern[0]?.length ?? 0;
    this._cells = [];
    let fillable = 0;
    let inkMinR = this.rows;
    let inkMaxR = -1;
    let inkMinC = this.cols;
    let inkMaxC = -1;
    for (let i = 0; i < this.rows; i++) {
      const row = pattern[i]!;
      for (let j = 0; j < this.cols; j++) {
        const ch = row[j]!;
        if (ch !== '.') {
          if (i < inkMinR) inkMinR = i;
          if (i > inkMaxR) inkMaxR = i;
          if (j < inkMinC) inkMinC = j;
          if (j > inkMaxC) inkMaxC = j;
        }
        if (ch === 'x') {
          // Locked bead: not fillable, not counted (decoration/教学).
          this._cells.push({ state: 'locked', colorIdx: 0, beadColorIdx: 0, void: false });
        } else if (ch === '.') {
          // Outside the pattern shape.
          this._cells.push({ state: 'locked', colorIdx: 0, beadColorIdx: 0, void: true });
        } else {
          // The 底色 this cell requires (v2.0: boot assembly may place a
          // DIFFERENT bead here; that assembly lives in E5/BOOT, the
          // constructor still yields an empty board).
          // ⚠️ Decoding goes through the ONE charset table (§3.2 v1.55 / 判据 X1).
          // This used to be a hand-inlined `ch === 'A' ? 10 : charCodeAt - 48`,
          // i.e. the third copy of the mapping in the repo — the copy that made
          // `.x1-9A-Z` a three-way change per colour added.
          const decoded = colorIndexOfChar(ch);
          const colorIdx = typeof decoded === 'number' ? decoded : 0;
          fillable++;
          this._cells.push({ state: 'empty', colorIdx, beadColorIdx: 0, void: false });
        }
      }
    }
    this._fillableTotal = fillable;
    this.contentMinRow = inkMaxR < 0 ? 0 : inkMinR;
    this.contentMaxRow = inkMaxR < 0 ? Math.max(0, this.rows - 1) : inkMaxR;
    this.contentMinCol = inkMaxC < 0 ? 0 : inkMinC;
    this.contentMaxCol = inkMaxC < 0 ? Math.max(0, this.cols - 1) : inkMaxC;
    this._contentCols = inkMaxC < 0 ? this.cols : inkMaxC - inkMinC + 1;
    this._contentRows = inkMaxR < 0 ? this.rows : inkMaxR - inkMinR + 1;
  }

  /** 内容列跨度（非 void 格的最小/最大列含端点差 + 1）⇒ 初始 fit 的墨界基准（WXG-T-1056）。 */
  contentColSpan(): number {
    return this._contentCols;
  }

  /** 内容行跨度（非 void 格的最小/最大行含端点差 + 1）⇒ 双向 fit 的墨界基准（WXG-T-1475）。 */
  contentRowSpan(): number {
    return this._contentRows;
  }

  /** `[WXG-T-1396]` 写版本号（构造为 1，每次实际改盘 +1；只读）。 */
  get version(): number {
    return this._version;
  }

  cell(row: number, col: number): GridCell | undefined {
    if (row < 0 || row >= this.rows || col < 0 || col >= this.cols) return undefined;
    return this._cells[row * this.cols + col];
  }

  /** `[WXG-T-1396]` 扁平索引只读访问（投影全格拷贝免行/列除法）。 */
  cellAt(flatIndex: number): GridCell | undefined {
    return this._cells[flatIndex];
  }

  /** The 底色 the pattern requires at (row, col); 0 for locked/void cells. */
  requiredColor(row: number, col: number): number {
    return this.cell(row, col)?.colorIdx ?? 0;
  }

  isFillable(row: number, col: number): boolean {
    return this.cell(row, col)?.state === 'empty';
  }

  /** v2.0 — `misplaced(cell) = filled 且 bead ≠ 底色` (bead-grid §2.1). */
  isMisplaced(row: number, col: number): boolean {
    const cell = this.cell(row, col);
    return !!cell && cell.state === 'filled' && cell.beadColorIdx !== cell.colorIdx;
  }

  get misplacedCount(): number {
    return this._misplacedCount;
  }

  /**
   * `empty → filled`. `beadColorIdx` defaults to the required colour (a
   * placement that matched, i.e. 就位); pass a different colour only when
   * assembling the v2.0 misplaced board (BOOT swaps — E5) or in tests.
   * Returns false when the cell is not empty (no state change).
   */
  fill(row: number, col: number, beadColorIdx?: number): boolean {
    const cell = this.cell(row, col);
    if (!cell || cell.state !== 'empty') return false;
    const bead = beadColorIdx ?? cell.colorIdx;
    cell.state = 'filled';
    cell.beadColorIdx = bead;
    this._filledCount++;
    if (bead !== cell.colorIdx) this._misplacedCount++;
    this._version++;
    return true;
  }

  /**
   * v2.0 retrieve — the ONLY outgoing edge of `filled`: 错位珠 → `empty`.
   * A 就位珠 (bead == 底色) is terminal and refuses; locked/empty refuse too.
   * @returns the removed bead's colour, or 0 when nothing was removed.
   */
  retrieve(row: number, col: number): number {
    const cell = this.cell(row, col);
    if (!cell || cell.state !== 'filled' || cell.beadColorIdx === cell.colorIdx) return 0;
    const bead = cell.beadColorIdx;
    cell.state = 'empty';
    cell.beadColorIdx = 0;
    this._filledCount--;
    this._misplacedCount--;
    this._version++;
    return bead;
  }

  /**
   * v2.0 BOOT 装配原语（E5 `swaps` 交换构造消费；测试手工构造局面用）：
   * overwrite the bead on a FILLED fillable cell without going through the
   * retrieve/place edges — 就位⇄错位互转在这里是合法的，因为装配发生在玩法
   * 状态机接管之前（bead-grid §2.1 初始装配）。Returns false on
   * locked/void/empty cells.
   */
  setBead(row: number, col: number, beadColorIdx: number): boolean {
    const cell = this.cell(row, col);
    if (!cell || cell.void || cell.state !== 'filled') return false;
    if (cell.beadColorIdx === beadColorIdx) return true;
    if (cell.beadColorIdx !== cell.colorIdx) this._misplacedCount--;
    cell.beadColorIdx = beadColorIdx;
    if (beadColorIdx !== cell.colorIdx) this._misplacedCount++;
    this._version++;
    return true;
  }

  /**
   * `[WXG-T-1204]` D-03 崩溃恢复原语：`filled → empty` **无条件**清格。
   * `retrieve` 只放行错位珠 ⇒ 清不掉初盘装配的就位珠；恢复腿要把快照位图 `'0'`
   * 忠实盖回（旧码只补不清 ⇒ 恢复盘恒回初盘满盘，进度重置），必须有无条件出边。
   * 合法性窗口与 `applyMisplacedToGrid` 同源（bead-grid §2.1：玩法状态机接管前的
   * BOOT/恢复段）；locked/void/empty 拒绝。@returns 是否真的清了格。
   */
  clearCell(row: number, col: number): boolean {
    const cell = this.cell(row, col);
    if (!cell || cell.void || cell.state !== 'filled') return false;
    if (cell.beadColorIdx !== cell.colorIdx) this._misplacedCount--;
    cell.state = 'empty';
    cell.beadColorIdx = 0;
    this._filledCount--;
    this._version++;
    return true;
  }

  get fillableTotal(): number {
    return this._fillableTotal;
  }

  get filledCount(): number {
    return this._filledCount;
  }

  /**
   * v2.0 completion predicate (bead-grid §2.3 路径 B 第 4 步): every fillable
   * cell carries a bead **and zero of them are misplaced** (= 错位珠全部归位).
   * A full board holding one misplaced bead is NOT complete (负例判据 §8-5).
   */
  isComplete(): boolean {
    return this._fillableTotal > 0 && this._filledCount === this._fillableTotal && this._misplacedCount === 0;
  }

  /**
   * Still-needed colour counts (index 0 unused; 1..10). Initial value for the
   * tray's needed-colour projection (architecture-beads §2 note ①).
   */
  neededColorCounts(): number[] {
    const counts = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (const cell of this._cells) {
      if (cell.state === 'empty' && cell.colorIdx > 0) counts[cell.colorIdx]!++;
    }
    return counts;
  }
}

/** 零分配计数可填格（与 `BeadGrid` 构造器同口径：非 `x` 非 `.`）；空盘/空行返 0。 */
export function countFillableCells(pattern: readonly string[]): number {
  const cols = pattern[0]?.length ?? 0;
  let fillable = 0;
  for (let i = 0; i < pattern.length; i++) {
    const row = pattern[i]!;
    for (let j = 0; j < cols; j++) {
      const ch = row[j]!;
      if (ch !== 'x' && ch !== '.') fillable++;
    }
  }
  return fillable;
}

/**
 * 错位珠组选（flood fill 闭包）—— **WXG-T-162 用户裁定（2026-09-18）**，覆盖 WXG-T-157 旧口径：
 * 选中一颗错位珠（锚）⇒ 组 = **从锚起 8 向（含对角）连通、同色、错位珠的完整连通块，
 * 不限步数**（「寻找相邻直到找不到相邻」）。就位珠/锁定格/空格阻断传播，
 * 异色错位珠不入选且同样阻断 ⇒ 自动修复旧 5×5 窗「隔珠同色连选」问题。
 *
 * 输入路径调用（选中一次一次），非每帧热路径 ⇒ 数组/Set 分配可接受。
 * @returns 组内格列表（行主序，含锚）；起点非错位珠 ⇒ 空数组。
 */
export function collectMisplacedGroup(
  grid: BeadGrid,
  row: number,
  col: number,
): { row: number; col: number }[] {
  if (!grid.isMisplaced(row, col)) return [];
  const color = grid.cell(row, col)!.beadColorIdx;
  const cols = grid.cols;
  const out: { row: number; col: number }[] = [{ row, col }];
  const seen = new Set<number>([row * cols + col]);
  // BFS 沿 8 邻域生长；out 兼作队列（head 指针），直到找不到可连的邻居。
  for (let head = 0; head < out.length; head++) {
    const cur = out[head]!;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const r = cur.row + dr;
        const c = cur.col + dc;
        const key = r * cols + c;
        if (seen.has(key)) continue;
        if (!grid.isMisplaced(r, c)) continue; // 就位/锁定/空格 ⇒ 阻断传播（isMisplaced 对越界返回 false）
        if (grid.cell(r, c)!.beadColorIdx !== color) continue; // 异色阻断（留盘）
        seen.add(key);
        out.push({ row: r, col: c });
      }
    }
  }
  out.sort((a, b) => a.row * cols + a.col - (b.row * cols + b.col));
  return out;
}
