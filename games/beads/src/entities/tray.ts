/**
 * Tray — the S4 slot array: the single authority for bead possession.
 *
 * v2.2 (WXG-T-158 用户裁定①②, tray-spawner §2.1): two new invariants —
 *   - **同色归类**: non-free beads sit compact from slot 0 as contiguous
 *     same-colour blocks (no free slot between blocks); a retrieved bead
 *     auto-inserts at the tail of its colour's block (`insertGrouped`) — the
 *     player no longer picks a landing slot;
 *   - **同色全组选中**: `selected` marks the WHOLE same-colour block; tapping
 *     any holding bead selects its group, tapping a bead of the selected
 *     group again silently clears the whole group (`select` → 'deselected').
 *     At most ONE colour group is selected at a time (anchor mutex lives in
 *     BeadGame / input-control §2.1).
 * The tray also carries the "still-needed colours" projection: initialised
 * from the grid at level/stage load, decremented for each `bead:placed`
 * (architecture §2 note ① — a data projection, not an event; S3 and S4 never
 * call each other).
 */

import { TRAY_BASE_SLOTS, TRAY_TIER_SLOTS } from '../config/tuning/board-tray.js';


export type SlotState = 'free' | 'holding' | 'selected';

export interface TraySlot {
  state: SlotState;
  /** Held colour (1-based palette index); 0 when free. */
  colorIdx: number;
}

/** v2.2 组选结果（原 'already-selected' 幂等语义被 'deselected' 整组取消推翻）。 */
/**
 * [WXG-T-240] `'unchanged'` = **同色再点的幂等结果**（选中态**保持**，不取消）。
 * ⛔ `'deselected'` **保留在类型里但 `select()` 已不再产生它**（去掉 toggle，见 `select` 头注）
 *   —— 保留是为了不破坏外部穷举分支（`beads-game` 仍按它做兜底）；新逻辑请走 `'unchanged'`。
 */
export type SelectResult = 'selected' | 'unchanged' | 'deselected' | 'invalid';

export class Tray {
  private readonly _slots: TraySlot[];
  /** 容量档位（0 = 基础 12 槽；1 = 24；2 = 48 顶档）。§3.4 v1.83 三档制。 */
  private _tier = 0;
  /** Still-needed colour counts; index 1..10 (0 unused). */
  private readonly _needed: number[] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

  constructor(baseSlots: number = TRAY_BASE_SLOTS) {
    this._slots = [];
    for (let i = 0; i < baseSlots; i++) this._slots.push({ state: 'free', colorIdx: 0 });
  }

  get capacity(): number {
    return this._slots.length;
  }

  /** 当前容量档位（0 基）。 */
  get tier(): number {
    return this._tier;
  }

  /** 还能不能再开一次扩容广告（§3.4 v1.83：顶档 48 槽后为假 ⇒ 按钮消失）。 */
  get canExpand(): boolean {
    return this._tier < TRAY_TIER_SLOTS.length - 1;
  }

  /** 已扩容过（任一档）= 旧布尔语义，视图/结算分仍读它。 */
  get expanded(): boolean {
    return this._tier > 0;
  }

  slot(index: number): TraySlot | undefined {
    return this._slots[index];
  }

  /**
   * 升一档（per-level only; reset() reverts，A1）。三档制下可连调两次：
   * 12 → 24 → 48（§3.4 v1.83）。已顶档 ⇒ `false`（调用方据此不再拉广告）。
   */
  expand(): boolean {
    if (!this.canExpand) return false;
    this._tier += 1;
    const target = TRAY_TIER_SLOTS[this._tier]!;
    while (this._slots.length < target) {
      this._slots.push({ state: 'free', colorIdx: 0 });
    }
    return true;
  }

  /** Whole-tray reset (S5 §2.4 item 3+4: clear beads + expansion back to base). */
  reset(): void {
    this._slots.length = TRAY_BASE_SLOTS;
    for (const slot of this._slots) {
      slot.state = 'free';
      slot.colorIdx = 0;
    }
    this._tier = 0;
    this._needed.fill(0);
  }

  // ───────────────────────────────────────────── needed-colour projection

  /** Initialise the projection from a freshly built grid (level or stage load). */
  initNeeded(counts: readonly number[]): void {
    this._needed.fill(0);
    for (let i = 0; i < counts.length && i < this._needed.length; i++) {
      this._needed[i] = counts[i] ?? 0;
    }
  }

  /** Consume one placed bead from the projection (via the `bead:placed` event). */
  consumeNeeded(colorIdx: number): void {
    if (colorIdx >= 1 && colorIdx < this._needed.length && this._needed[colorIdx] > 0) {
      this._needed[colorIdx]--;
    }
  }

  /** Read-only view: colour → still-needed count. */
  neededCount(colorIdx: number): number {
    return colorIdx >= 1 && colorIdx < this._needed.length ? this._needed[colorIdx]! : 0;
  }

  /**
   * How many beads of `colorIdx` the tray currently holds (holding + selected).
   * Paired with {@link neededCount} by the spawner's A′ supply invariant
   * `held ≤ demand` (tray-spawner §2.4 / WXG-T-086): a colour is only feedable
   * while its held count stays below the board's remaining demand, so the tray
   * can never accumulate undroppable overflow (the tail soft-lock GAP-06).
   */
  heldCount(colorIdx: number): number {
    let n = 0;
    for (const slot of this._slots) {
      if (slot.state !== 'free' && slot.colorIdx === colorIdx) n++;
    }
    return n;
  }

  /** True when at least one colour is still needed (defensive spawn guard). */
  hasNeededColors(): boolean {
    for (let i = 1; i < this._needed.length; i++) {
      if (this._needed[i]! > 0) return true;
    }
    return false;
  }

  // ─────────────────────────────────────────────────────── slot operations

  get selectedSlot(): number {
    for (let i = 0; i < this._slots.length; i++) {
      if (this._slots[i]!.state === 'selected') return i;
    }
    return -1;
  }

  get selectedColor(): number {
    const idx = this.selectedSlot;
    return idx >= 0 ? this._slots[idx]!.colorIdx : 0;
  }

  /** v2.2：选中组（同色连续块）的**尾槽**；无选中 ⇒ -1。批量归位从尾部取珠 ⇒ 保持归类紧凑不变式。 */
  get selectedLastSlot(): number {
    for (let i = this._slots.length - 1; i >= 0; i--) {
      if (this._slots[i]!.state === 'selected') return i;
    }
    return -1;
  }

  /** v2.2 组选：当下被选中的珠数（= 同色连续块长度；无选中 = 0）。 */
  get selectedCount(): number {
    let n = 0;
    for (const slot of this._slots) {
      if (slot.state === 'selected') n++;
    }
    return n;
  }

  get holdingCount(): number {
    let n = 0;
    for (const slot of this._slots) {
      if (slot.state !== 'free') n++;
    }
    return n;
  }

  get freeCount(): number {
    return this._slots.length - this.holdingCount;
  }

  /**
   * v2.2 组选（tray-spawner §2.1 裁定②，覆盖旧「单槽选中/双击幂等」）：
   * 点任一 holding 珠 ⇒ 托盘内该色**全部**珠进入 `selected`（换选时旧组整组回
   * `holding`）；再点已选组任一颗（含同一颗）⇒ **整组静默取消**（'deselected'，
   * 调用方零事件，锚回 `none`）。@returns 结果，调用方据此决定是否广播
   * `tray:selected {slot, colorIdx, count}`。
   */
  /**
   * 选中托盘珠（**同色组**）。
   *
   * [WXG-T-240 · 2026-10-04 用户裁定「再点击能取消，这个是错误的」]
   * ⛔ **去掉 toggle**：原先「点已选中的同色珠 ⇒ `deselectAll` 取消」是**错误行为**。
   *    现在同色再点 = **幂等保持选中**（返回 `'unchanged'`，零副作用、零事件）——
   *    与盘面 `selectBoardBead` 的「同一颗幂等（双击零新事件，§8-6 同型判例）」**同构**。
   *    取消选中的**唯一路径**变成：① 选别的色（换选）② 落子 / 取回（`retrieveBead` 侧清组）。
   *    ⇒ 理由（用户视角）：托盘珠是「**取珠意图**」，点第二下就撤销意图会让「已拿珠、点格失败、再点珠」
   *      这类操作流变得易失；意图一旦建立就由后续动作（落子/换选）终止。
   */
  select(slotIndex: number): SelectResult {
    const slot = this._slots[slotIndex];
    if (!slot || slot.state === 'free') return 'invalid';
    const color = slot.colorIdx;
    const prev = this.selectedSlot;
    // 同色已选中 ⇒ 幂等保持（⛔ 不再 `deselectAll`；`unchanged` 让调用方零事件）
    if (prev >= 0 && this._slots[prev]!.colorIdx === color) return 'unchanged';
    this.deselectAll();
    for (const s of this._slots) {
      if (s.state === 'holding' && s.colorIdx === color) s.state = 'selected';
    }
    return 'selected';
  }

  /** v2.2：整组取消选中（`selected → holding`，零事件；锚互斥清除半边共用）。 */
  deselectAll(): void {
    for (const slot of this._slots) {
      if (slot.state === 'selected') slot.state = 'holding';
    }
  }

  /**
   * v2.2 自动归类插入（tray-spawner §2.1 归类不变式，用户裁定①）：新珠落到
   * **同色块尾部**（无同色块则追加紧凑序列末尾），其余珠整体右移一位保持紧凑。
   * 输入路径调用（取回/供料复活），非每帧热路径 ⇒ 移位写入可接受。
   * @returns 实际落位槽号；无空槽 ⇒ -1（满槽禁取珠前提由调用方/S3 把守）。
   */
  insertGrouped(colorIdx: number): number {
    if (this.freeCount === 0) return -1;
    const n = this.holdingCount; // 紧凑不变式 ⇒ 珠占 [0..n-1]
    let pos = n; // 默认：无同色块 ⇒ 追加序列末尾
    for (let i = 0; i < n; i++) {
      const s = this._slots[i]!;
      if (s.colorIdx === colorIdx) {
        while (i + 1 < n && this._slots[i + 1]!.colorIdx === colorIdx) i++;
        pos = i + 1; // 同色块尾部之后
        break;
      }
    }
    for (let i = n - 1; i >= pos; i--) {
      const src = this._slots[i]!;
      const dst = this._slots[i + 1]!;
      dst.state = src.state;
      dst.colorIdx = src.colorIdx;
      src.state = 'free';
      src.colorIdx = 0;
    }
    const target = this._slots[pos]!;
    target.state = 'holding';
    target.colorIdx = colorIdx;
    return pos;
  }

  /**
   * Store a bead into a specific free slot (primitive; tests/fixtures and the
   * dead spawner path only)。**玩法取回落槽不走本方法** —— 恒走
   * {@link insertGrouped} 自动归类（同色成块 + 紧凑无洞，WXG-T-204 恢复 v2.1 裁定①，
   * 推翻 WXG-T-168 的 `insertRun` 点槽定落位）；本方法不维持任何布局不变式，
   * 仅供夹具在指定槽摆珠。
   */
  storeInto(slotIndex: number, colorIdx: number): boolean {
    const slot = this._slots[slotIndex];
    if (!slot || slot.state !== 'free') return false;
    slot.state = 'holding';
    slot.colorIdx = colorIdx;
    return true;
  }

  /**
   * Dead path (v2.0 供料关停, kept for spawner revival): put a spawned bead
   * into a free slot. Returns false when occupied/void.
   */
  spawnInto(slotIndex: number, colorIdx: number): boolean {
    return this.storeInto(slotIndex, colorIdx);
  }

  /**
   * First free slot index ≥ `from`, or -1. (The *random* choice lives in the
   * spawner — this is only a linear scan helper.)
   */
  firstFree(from = 0): number {
    for (let i = from; i < this._slots.length; i++) {
      if (this._slots[i]!.state === 'free') return i;
    }
    return -1;
  }

  /**
   * A bead left the tray (placement accepted / powerup cleared). Selected state
   * clears together with the bead (tray-spawner §2.4).
   *
   * v2.2 (§8-6b 归类不变式)：离珠后**左移补位** —— 批量归位从组块尾倒序取珠，
   * 被清空的中间块若留下块间空洞，后侧块与 `insertGrouped` 的紧凑前提
   * （珠占 `[0..holdingCount-1]`）都会失守。输入路径调用，O(capacity) 可接受。
   */
  takeBead(slotIndex: number): boolean {
    const slot = this._slots[slotIndex];
    if (!slot || slot.state === 'free') return false;
    slot.state = 'free';
    slot.colorIdx = 0;
    for (let i = slotIndex + 1; i < this._slots.length; i++) {
      const src = this._slots[i]!;
      if (src.state === 'free') break; // 不变式 ⇒ 首个 free 之后无珠
      const dst = this._slots[i - 1]!;
      dst.state = src.state;
      dst.colorIdx = src.colorIdx;
      src.state = 'free';
      src.colorIdx = 0;
    }
    return true;
  }

  /**
   * 快照恢复唯一写口：先扩容至快照所需档位（12→24→48，顶档不越界），再逐槽覆盖；
   * 有效色号（`> 0`）置 `'holding'`，其余/短快照尾槽/原 `'selected'` 一律复位 `'free' / 0`。
   */
  restoreSlots(slots: readonly { readonly colorIdx: number }[]): void {
    while (this.capacity < slots.length && this.expand()) { /* 升一档 */ }
    for (let i = 0; i < this._slots.length; i++) {
      const slot = this._slots[i]!;
      const s = i < slots.length ? slots[i] : undefined;
      if (s && s.colorIdx > 0) {
        slot.state = 'holding';
        slot.colorIdx = s.colorIdx;
      } else {
        slot.state = 'free';
        slot.colorIdx = 0;
      }
    }
  }

  /** Clear specific slots (S6 `powerup:used` exit; name-compatible reserve). */
  clearSlots(slotIndices: readonly number[]): number[] {
    const cleared: number[] = [];
    for (const i of slotIndices) {
      if (this.takeBead(i)) cleared.push(i);
    }
    return cleared;
  }
}
