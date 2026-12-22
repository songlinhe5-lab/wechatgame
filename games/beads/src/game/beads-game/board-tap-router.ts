/**
 * PLAYING 相位的托盘 / 网格点击分派（5a 错位珠选取 · 5b 空格归位 · 5c 就位忽略 · 托盘 4a/4b），
 * 从 `BeadsGame._routeTap` 拆出。
 *
 * 职责：根据点击落点与当前锚（`BoardAnchor` = 棋盘选豆点，托盘选中 = `tray.selectedSlot`）决定
 * 派发到哪条玩法动作：选取 / 换选 / 取回 / 归位 / 盘内直填 / 轻提示。
 * 边界：归位裁决（`_placeSelected`）、选取 / 取回的规则本体仍在 `BeadsGame`，经
 * {@link BoardTapRouterHost} 注入；本类只做「哪条路」的判定与对应的表现层登记。
 *
 * ⚠ 分支次序与拆分前逐字一致（托盘带 4a/4b；网格 5a/5b/5c；5b 内先托盘锚归位、再盘内直填、再轻提示）。
 */
import { planGroupFill } from '../../systems/placement.js';
import type { BeadGrid } from '../../entities/grid.js';
import type { Tray } from '../../entities/tray.js';
import type { BeadsEvents } from '../beads-game-types.js';
import type { GameMode } from '../state.js';
import type { FeedbackFx } from './feedback-fx.js';

/** 棋盘选豆锚（拾取锚）：`row/col` 为展示用头珠，`anchorRow/Col` 为选豆点（建立后恒定）。 */
export interface BoardAnchor {
  row: number;
  col: number;
  /** 选豆点（拾取锚）：建立后恒定，消费序 BFS 的唯一根。 */
  anchorRow: number;
  anchorCol: number;
  /** 组色 = 锚珠色（组内恒同色）。 */
  color: number;
  /** 消费序（拾取时一次算好，已消费的前缀随锚更新裁掉）；渲染层只当集合用。 */
  order: readonly { row: number; col: number }[];
}

/** 宿主接口：托盘 / 网格分派需要的状态面与动作入口（由 `BeadsGame` 以 getter / 方法接线）。 */
export interface BoardTapRouterHost {
  readonly grid: BeadGrid;
  readonly tray: Tray;
  readonly boardSelected: BoardAnchor | null;
  setBoardSelected(anchor: BoardAnchor | null): void;
  readonly fx: FeedbackFx;
  readonly mode: GameMode;
  emit<K extends keyof BeadsEvents>(type: K, payload: BeadsEvents[K]): void;
  checkConservation(op: string): void;
  completeStage(): void;
  requestLevelClear(): void;
  countAction(ok: boolean): boolean;
  /** 录制上报（EP15-S3）：落子成功（含盘内直填）后上报一次 `tapGridCell`。 */
  reportCommand(type: 'tapGridCell', args: Readonly<Record<string, number | string>>): void;
  placeSelected(row: number, col: number): boolean;
  selectTraySlot(slot: number): boolean;
  selectBoardBead(row: number, col: number): boolean;
  retrieveSelectedGroup(): boolean;
  /**
   * `[WXG-T-1205 · spec §3.5]` 已选中托盘槽再次轻点 ⇒ 雷达定位（触摸路由手势腿）。
   * 零玩法写入、不增 `tapsPlaying`、不上报录制命令；低层 `selectTraySlot` 幂等不变。
   */
  locateSelectedTrayTarget(): void;
  /** 本次点击已被消费（直填路径）。 */
  markConsumed(): void;
  armDenied(row: number, col: number): void;
  /** [WXG-T-1151 · TODO-FLOW-05 DEC-2] 直填清锚 ⇒ 挂起智能续选（路径 A）。 */
  armSmartSelect(path: number, refRow: number, refCol: number, color: number): void;
  /** [WXG-T-1151 · TODO-FLOW-05 DEC-1 2C] 盘面是否存在该色 `empty` 空格（纯扫格零分配）。 */
  hasEmptyOfColor(color: number): boolean;
  /** [WXG-T-1151 · TODO-FLOW-05 DEC-1 2C] 闪烁引导直填格（`DIRECT_FILL_FLASH_MS` 定时，超时自清）。 */
  armDirectFillHintForColor(color: number, row: number, col: number): void;
  /** [WXG-T-1151 · TODO-FLOW-05 DEC-1 2C] 满槽呼吸告警（`TRAY_FULL_ALERT_MS` 计时 + `tray:full` 音效）。 */
  triggerTrayFullAlert(): void;
  /**
   * `[WXG-T-1349 · spec §3.6]` 选中态错色拒填计数：连 `ERROR_HINT_WRONG_STREAK` 次 ⇒ 宿主
   * 当场轻环同色空格 / 挡路豆（满槽绕行）。零玩法写入、零事件。
   */
  noteWrongTap(): void;
  /** `[WXG-T-1349 · spec §3.6]` 无选中态盲点计数：连 `ERROR_HINT_BLIND_STREAK` 次 ⇒ 轻亮 1 颗可动错位珠。 */
  noteBlindTap(): void;
  /**
   * `[WXG-T-1349 · spec §3.6]` 点 `PUZZLE_BAND` 内 `void` 空白底面 ⇒ 静默取消选中
   * （`armDeselectDrop` 110ms 缓落，零事件 / 零音效 / 零动作计量）。
   * `[WXG-T-1351 · spec §2.5 Delta-2]` 透传点击坐标 `(tapX, tapY)` 供宿主保护带校验。
   * `[T-Fix-05]` 保护带内命中（含无锚）同样返回 true 安全吸收（不计盲点、不播错音）。
   * @returns true = 已消费/吸收（原先有锚静默取消 或 保护带内吸收）；false = 无锚且带外，续走既有 5c 口径。
   */
  cancelSelectionOnVoid(tapX?: number, tapY?: number): boolean;
  /**
   * [WXG-T-1153 · TODO-FLOW-06] 盘内直填确认落盘且守恒核验通过 ⇒ 回调宿主（引导退场门）。
   * [WXG-T-1286 · spec §3.3] 扩展 3 个可选参（向后兼容）：`lastRow/lastCol` = 本批最后
   * 成功落格坐标（动作拍连击飘字锚点）、`pushedFlight` = 本批是否至少一颗成功登记
   * 盘→盘飞行（真 ⇒ 动作拍待末珠触底帧引爆；假 = 池满退化无飞行 ⇒ 宿主当帧立即点火）。
   */
  onDirectFillCompleted(placedCount: number, lastRow?: number, lastCol?: number, pushedFlight?: boolean): void;
}

export class BoardTapRouter {
  /** 盘内直填点击热路径复用缓冲（零临时数组/闭包/对象分配；WXG-T-1373）。 */
  private readonly _aliveBuf: { row: number; col: number }[] = [];
  private readonly _targetsBuf: { row: number; col: number }[] = [];
  private readonly _headTarget = { row: 0, col: 0 };
  private readonly _remainOrderBuf: { row: number; col: number }[] = [];
  private readonly _nextAnchor: BoardAnchor = {
    row: 0,
    col: 0,
    anchorRow: 0,
    anchorCol: 0,
    color: 0,
    order: this._remainOrderBuf,
  };

  constructor(private readonly _host: BoardTapRouterHost) {}

  /**
   * 路由 4 · 托盘带内部分支（input-control §2.1 v2.0，Epic T-133 E2；带级次序不变）：
   *  - **4a holding 槽** → 选中/换选（发 `tray:selected`，锚置 tray）。**满槽不例外**
   *    （WXG-T-187：旧 §8-11「满槽吞任意槽」门已删——它把禁「取回」扩成禁「换选」，
   *    而 board 锚无取消路径（`selectBoardBead` 幂等）⇒ 满槽 + 锚 = board 时托盘
   *    永久点不动（用户 2026-09-22 真机死锁实报）。满槽禁「取回」由 4b「无空槽
   *    可点」几何保证，input-control §2.4/§8-11 v2.9 同批收窄）。
   *  - **4b 空槽 且 锚 = board** → 取回（`retrieveBead`，E1 API；成功即清 board
   *    锚——珠已离格，锚不得指向空格）。
   *  - **4b 空槽 且 锚 ∈ {tray, none}** → 零事件忽略。GDD 4b 对此写「无效落点
   *    轻提示」，但轻提示通道 `FeedbackFx.showTapHint` 只有 cell / expand 两种锚点几何，
   *    托盘锚点属 E6 视觉面（本单禁改 view）⇒ 按任务口径先零事件忽略，已回传登记。
   */
  routeTraySlot(slot: number): void {
    const traySlot = this._host.tray.slot(slot)!;
    // 4a′（WXG-T-1205 · spec §3.5）：**已选中槽**再次轻点 ⇒ 雷达定位手势（提前返回）。
    // ⛔ 不重复调 `selectTraySlot`：零玩法写入、不增 `tapsPlaying`、不上报录制命令
    // （⚠ 与 `routeGridCell` 的 2C 同构：低层命令保持幂等，bot/replay 不受本路由影响）。
    if (traySlot.state === 'selected') {
      this._host.locateSelectedTrayTarget();
      return;
    }
    if (traySlot.state !== 'free') {
      // 4a holding —— 换选即转移（§8-12），**满槽不例外**（WXG-T-187：旧 §8-11
      // 「满槽 + 锚 = board 吞任意槽」门已删。它把禁「取回」扩成禁「换选」，而
      // board 锚无取消路径（`selectBoardBead` 幂等）⇒ 托盘满 + 锚 = board 时
      // 托盘永久点不动 = 玩法死锁（用户 2026-09-22 真机实报「托盘完全无法选
      // 中」）。满槽禁「取回」由 4b「无空槽可点」几何保证，无需状态门。）
      this._host.selectTraySlot(slot);
      return;
    }
    const anchor = this._host.boardSelected;
    if (!anchor) return; // 4b 无 board 锚：零事件忽略（见方法头注）
    // v2.4（WXG-T-204）：点击的空槽 = 4b 取回触发（落位由 S4 自动归类，slot 不再下传）；
    // 容量不足 ⇒ 按消费序前缀部分收纳（能收几颗收几颗）。
    this._host.retrieveSelectedGroup();
  }

  /**
   * 路由 5 · 网格带内部分支（input-control §2.1 v2.17；带级次序不变）：
   *  - **2C 同锚再点**（[WXG-T-1151 · TODO-FLOW-05 DEC-1]，先于 5a）→ 命中**当前锚珠**
   *    （`boardSelected.row/col`）⇒ 取回减税三分支：盘面有该色 `empty` 空格 ⇒ 闪烁引导
   *    直填（`armDirectFillHintForColor`，⛔ 不入托盘）；0 空格且 `freeCount > 0` ⇒
   *    `retrieveSelectedGroup`（部分收纳后余珠留 `boardSelected`）；满槽 ⇒
   *    `triggerTrayFullAlert`（呼吸告警 + `sfx_tray_full`，零状态写）。
   *    ⚠ 低层命令 `selectBoardBead` **保持幂等**（§8-6，bot/replay 不受本路由影响）。
   *  - **5a `filled(错位)`** → `selectBoardBead`（锚置 board，发 `board:selected`）。
   *    错位判定**只用 grid 派生谓词** `isMisplaced`，不在路由层复制逻辑。
   *  - **5b `empty`** → 锚 = tray ⇒ `_placeSelected`（S3 裁决 placed/rejected）；
   *    锚 ∈ {board, none} ⇒ 归位前置缺口轻提示（零事件，仅可落空格——§8-7），
   *    分支体见 `_routeGridEmpty`（`_placeSelected` 的 slot<0 分支已迁来）。
   *  - **5c locked / `filled(就位)`** → 极轻非惩罚反馈忽略（§2.4 裁定 4）。G7 极轻
   *    反馈通道**已落码**（WXG-T-152 / `assets-spec §1.6.7`）⇒ 出口接 `_armDeniedFx`
   *    （scale 1.00→0.96→1.00 + `sfx_denied`；**零事件零状态写**红线不变）。
   */
  routeGridCell(row: number, col: number, tapX?: number, tapY?: number): void {
    const anchor = this._host.boardSelected;
    // [WXG-T-1151 · TODO-FLOW-05 DEC-1 2C] 二次轻点已抬起锚珠 = 取回减税出口（触摸路由层）。
    if (anchor && anchor.row === row && anchor.col === col) {
      if (this._host.hasEmptyOfColor(anchor.color)) {
        // 盘面有同色空格 ⇒ 闪烁引导直填，⛔ 不入托盘（零状态写）。
        this._host.armDirectFillHintForColor(anchor.color, row, col);
      } else if (this._host.tray.freeCount > 0) {
        // 0 空格 + 有空槽 ⇒ 整组取回（内含部分收纳 + 露洞黄金连招挂起）。
        this._host.retrieveSelectedGroup();
      } else {
        // 满槽 ⇒ 呼吸告警 + `sfx_tray_full`，锚保留可续点。
        this._host.triggerTrayFullAlert();
      }
      return;
    }
    if (this._host.grid.isMisplaced(row, col)) {
      this._host.selectBoardBead(row, col); // 5a
      return;
    }
    if (this._host.grid.isFillable(row, col)) {
      this.routeGridEmpty(row, col); // 5b
      return;
    }
    // 5c：locked / void / filled(就位) —— 零事件零状态写；G7 极轻反馈出口
    //（void / 越界不触发的守卫集中在 `_armDeniedFx`，§1.6.7 非触发集）。
    // `[WXG-T-1349 · spec §3.6]` `void` 空白底面 + 存在选中锚 ⇒ 先静默取消选中（优先于
    // denied 反馈）；无锚 ⇒ 本次不算有效操作，续走既有 5c。
    // `[T-Fix-05]` 保护带内 `void` 命中（含无锚）由宿主返回 true 直接安全吸收，不计盲点。
    const tapped = this._host.grid.cell(row, col);
    if (tapped && tapped.void && this._host.cancelSelectionOnVoid(tapX, tapY)) return;
    this._host.armDenied(row, col);
    // 已就位珠 / 锁定格属于盲点计数集（仅无选中态；有锚时走不上本行也算无效点击）。
    if (anchor === null && this._host.tray.selectedSlot < 0) this._host.noteBlindTap();
  }

  /**
   * 5b 空格分支体，真链（`_routeGridCell`）与旁路（`tapGridCell`）共用：
   * 锚 = tray → 归位请求；否则静默（[WXG-T-1173 · K-053 划线] 旧 BD-16 文案『先选一颗珠子』
   * 腿已删，无选中改由闲置静止蓝环指路，见 `systems/idle-hint.ts`；
   * 仅 fillable 格到达——锁定/就位格走 5c 的零事件口径，两判据交界 = §8-7；真链 5b
   * 只在 empty 格到达本方法，fillable 复核是给旁路保住旧判据）。
   * 自 `_placeSelected` 的 `slot<0` 分支**迁来**（v2.0：「无选中」语义由锚表达，
   * S3 收到的归位请求必带 tray 锚；此处是迁移落点而非新增行为）。
   * @returns true only when the placement was accepted.
   */
  routeGridEmpty(row: number, col: number): boolean {
    // 有效动作计量放在汇合处：真链 `_routeTap` 直调本函数（不经 `tapGridCell`），
    // 包在调用方会让**玩家落子不计**；包在本函数出口 ⇒ 真链与四个公开命令同口径。
    // EP15-S3：录制上报同驻此汇合点（真链与旁路共用，⛔ 各写一份）。
    if (this._host.tray.selectedSlot >= 0) {
      const ok = this._host.countAction(this._host.placeSelected(row, col));
      if (ok) this._host.reportCommand('tapGridCell', { row, col });
      return ok;
    }
    // 【WXG-T-162 用户裁定 · 直填放开任意距离】board 锚：组非空 ⇒ 点「对应颜色的空格」
    // （不限距）直接归位，组保持逐颗续填。未消费（null/false）⇒ 走既有轻提示。
    const direct = this.tryDirectFill(row, col);
    if (direct !== null) {
      const ok = this._host.countAction(direct);
      if (ok) this._host.reportCommand('tapGridCell', { row, col });
      return ok;
    }
    if (this._host.grid.isFillable(row, col)) {
      // [WXG-T-241 · 2026-10-04 用户报「提示先选一颗，但盘面上已经有选中的珠子了」]
      // 按「调用返回后 `_boardSelected` 是否**仍存活**」分流：存活 ⇒ 已选中点错色格 ⇒
      // 播错珠动画（GAP-04 `wrong` 态，与 `_placeSelected` 的 `mismatch` 同一通道）。
      // [WXG-T-1173 · spec §2/§3.3] 旧「无选中 ⇒ 文案『先选一颗珠子』」腿已删（K-053 划线）：
      // 闲置改由静止蓝环指路，无锚/锚死时静默，⛔ 不再占 `hint` 通道。
      if (this._host.boardSelected) {
        this._host.fx.armWrong(row, col);
        // `[WXG-T-1349 · spec §3.6]` board 锚点错色空格 ⇒ 错色拒填计数（与 `_placeSelected`
        // 的 `mismatch` 同一通道）。
        this._host.noteWrongTap();
      } else {
        // 无锚点空槽 ⇒ 盲点计数（旧「先选一颗珠子」文案腿仍已删，⛔ 不占 `hint` 通道）。
        this._host.noteBlindTap();
      }
    }
    return false;
  }

  /**
   * 【WXG-T-162 用户裁定（2026-09-18）· 直填任意距离】board 锚直填：
   * 点「对应颜色（= 组色）的空格」（**不限距**，覆盖 WXG-T-157 的 ≤2 门）⇒ 组内错位珠
   * 直接归位（`retrieve` + `fill` 同帧两写，`_filledCount` 不变、misplaced −1、无中间态外泄）。
   * - **【用户裁定 2026-09-20 · 选豆点固定 + 同序配对】**（修 WXG-T-180 整片填写的消费序）：
   *   目标序 = 被点格 + BFS 连通同色空格（`planGroupFill` 由近及远）；组员消费序 =
   *   拾取时一次算好（见下）。两者**同序配对**——消费序首颗填最近目标，视觉上
   *   「从选豆点一片揭起、由近及远归位」（旧「逐目标就近取珠」作废）。
   * - **【WXG-T-186 用户裁定】消费序口径改写**：旧的「距选豆点**切比雪夫**升序」是几何距，
   *   与组定义（8 向连通块）不同度量 ⇒ 拐弯组会「跳缺口隔空取物」、同圈层行主序先吃最
   *   左上珠。改用 `planConsumeOrder` 剥皮序（沿组连通的图上距离 ⇒ 不吃割点 ⇒ 同层
   *   押后引路珠），与取回落槽共用同一份序。
   * - **组保持**：被填珠移出 `order`；锚珠被填 ⇒ 仅**头珠**（`row/col`，展示坐标）转移到
   *   剩余组首（不重发 `board:selected` —— 快照坐标下一帧跟随）；**选豆点不改**；组空 ⇒ 锚清除。
   * - 归位可能达成零错位 ⇒ cleared-priority（core-loop §2.2.2，同 `_placeSelected`）。
   * - 底色不匹配 ⇒ 不消费（null），走既有「无对应路径」轻提示口径。
   * @returns true = 已直填；false = 已消费但拒绝（取珠/落盘失败防御面）；null = 与 board 锚无关（调用方续走旧路径）。
   */
  private tryDirectFill(row: number, col: number): boolean | null {
    const anchor = this._host.boardSelected;
    if (!anchor) return null;
    const color = anchor.color;
    // 组员存活复核（solver / region / 其它消费可能中途清珠）：保序复用 `_aliveBuf` ⇒ 仍是消费序。
    const alive = this._aliveBuf;
    alive.length = 0;
    const order = anchor.order;
    for (let i = 0; i < order.length; i++) {
      const c = order[i]!;
      const cell = this._host.grid.cell(c.row, c.col);
      if (cell && cell.state === 'filled' && cell.beadColorIdx === color && cell.beadColorIdx !== cell.colorIdx) {
        alive.push(c);
      }
    }
    if (alive.length === 0) {
      this._host.setBoardSelected(null);
      return null;
    }
    const target = this._host.grid.cell(row, col);
    if (!target || target.void || target.state !== 'empty' || target.colorIdx !== color) return null; // 非对应色空格 ⇒ 不消费
    this._host.markConsumed(); // 直填已消费本次点击

    // 【#3 · WXG-T-180 用户裁定】一次点击 = **组批量归位**：填被点空格 + 其 8 向连通的
    // 同色空格一片（上限 = 组内可用错位珠数），对齐托盘侧 `planGroupFill` 连续填充手感。
    // 旧「逐颗续填（一点一格）」放宽为整片；retrieve+fill 同帧两写（消费序见下方同序配对）。
    const targets = this._targetsBuf;
    targets.length = 0;
    this._headTarget.row = row;
    this._headTarget.col = col;
    targets.push(this._headTarget);
    const extra = planGroupFill(this._host.grid, row, col, color, alive.length - 1);
    for (let i = 0; i < extra.length; i++) targets.push(extra[i]!);

    // 【WXG-T-186 用户裁定】消费序 = 拾取时一次算好的剥皮序（`anchor.order`，上面的存活
    // 复核天然保序）——与取回落槽共用。目标序 = 被点格 + BFS 由近及远；
    // 与消费序同序配对：consumption[i] 填 targets[i]。
    const consumption = alive;
    const ar = anchor.anchorRow;
    const ac = anchor.anchorCol;
    let placedAny = false;
    let used = 0;
    // [WXG-T-1286 · spec §3.3] 动作拍锚点：记录最后成功落格与「是否至少一颗登记了飞行」。
    let lastRow = -1;
    let lastCol = -1;
    let pushedAnyFlight = false;
    for (let ti = 0; ti < targets.length; ti++) {
      const t = targets[ti]!;
      const cell = this._host.grid.cell(t.row, t.col);
      if (!cell || cell.state !== 'empty' || cell.colorIdx !== color) continue; // 复核（被点格外均为 BFS 收集的同色空格）
      const src = consumption[used]!;
      const bead = this._host.grid.retrieve(src.row, src.col);
      if (!bead || !this._host.grid.fill(t.row, t.col, bead)) {
        if (bead) this._host.grid.fill(src.row, src.col, bead); // 防御回滚（理论不可达：目标已验 empty）
        continue; // 该员不消费，余序不变
      }
      used++;
      // [WXG-T-1166 · TODO-AV-03] 确认首颗成功落格 ⇒ 批前开批恰一次（⛔ 整批失败不误推音阶）。
      if (!placedAny) this._host.fx.beginPlaceBatch();
      // [T-244] 表现层登记：step = BFS 序（targets[0] = 被点格 ⇒ 「从当前点击的槽开始扩展」）。
      // [T-244] 表现层登记：step = 落珠序（targets[0] = 被点格 ⇒ 「从当前点击的槽开始」）。
      // [T-244 修正四批] step = **落珠序号**（同托盘路径口径）
      this._host.fx.pushGroupLand(t.row, t.col, used - 1);
      if (this._host.fx.pushBoardToBoard(src.row, src.col, t.row, t.col, bead, used - 1, targets.length)) {
        pushedAnyFlight = true;
      }
      lastRow = t.row;
      lastCol = t.col;
      this._host.emit('bead:placed', { row: t.row, col: t.col, colorIdx: bead }); // 盘内移动不经托盘 ⇒ 无 slot
      placedAny = true;
      if (used >= consumption.length) break;
    }
    if (!placedAny) return false;
    this._host.checkConservation('盘内直填 directFill'); // 在过关/换 stage 转换**之前**核（转换会重建棋盘）
    // [WXG-T-1153 · TODO-FLOW-06] 落盘 + 守恒通过后上报本批实际落格数（引导退场门消费，零状态写于此）。
    // [WXG-T-1286 · spec §3.3] 同批回传动作拍锚点（末落格坐标 + 是否有飞行在途）。
    this._host.onDirectFillCompleted(used, lastRow, lastCol, pushedAnyFlight);

    // 锚更新：组空 ⇒ 清；否则**头珠**（row/col，展示用）改指剩余组首（消费序），
    // 选豆点 anchorRow/Col 恒不变（用户裁定 2026-09-20）。
    if (used >= consumption.length) {
      this._host.setBoardSelected(null);
      // [WXG-T-1151 · TODO-FLOW-05 DEC-2 路径 A] 直填清空锚 ⇒ 挂起软预选
      //（参照点 = 末颗直填格；同色残余支 = 锚未清，不挂）。
      const last = targets[Math.min(used, targets.length) - 1]!;
      this._host.armSmartSelect(1, last.row, last.col, -1);
    } else {
      const head = consumption[used]!;
      const headRow = head.row;
      const headCol = head.col;
      const remain = this._remainOrderBuf;
      remain.length = 0;
      for (let i = used; i < consumption.length; i++) remain.push(consumption[i]!);
      const next = this._nextAnchor;
      next.row = headRow;
      next.col = headCol;
      next.anchorRow = ar;
      next.anchorCol = ac;
      next.color = color;
      next.order = remain;
      this._host.setBoardSelected(next);
    }
    // 归位后可能达成零错位 ⇒ cleared-priority（core-loop §2.2.2）
    if (this._host.grid.isComplete()) {
      if (this._host.mode === 'sprint') this._host.completeStage();
      else this._host.requestLevelClear();
    }
    return true;
  }
}
