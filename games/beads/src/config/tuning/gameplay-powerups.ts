// [WXG-T-1372] Wave B1 拆分片：§3.6 道具、售价、沙漏与升级（原 `config/tuning/gameplay.ts`，由 barrel 重导出）。

// ─────────────────────────────────────────────────────────── §3.6 powerups
/**
 * v1.22（WXG-T-137，用户裁定）：三道具从「清托盘珠」反转为**解环器 = 自动归位棋盘
 * 错位珠**，次序即卡片左 → 右（§3.6）。
 *
 *  `solver`        — 归位**行主序第 1 颗**错位珠；
 *  `solverPlus`    — 归位前 `SOLVER_PLUS_COUNT` 颗错位珠（不足不补）；
 *  `solverRandom`  — 用注入 `Rng` 抽 `SOLVER_RANDOM_COUNT` 颗错位珠（不足不补）。
 *
 * 道具目标 = 棋盘错位珠；托盘**零读写**（错位珠在 grid 内直移 / 交换闭环）。
 */
export const POWERUP_TYPES = ['windowRestore', 'randomRestore', 'trayRestore'] as const;
/**
 * ~~`solverPlus`：一次最多归位的错位珠数~~ ⛔ v1.95 作废（WXG-T-419 道具体系
 * 换版，systems-index §3.6；判例 K-053 死值留档）。
 */
export const SOLVER_PLUS_COUNT = 3;
/** ~~`solverRandom`：一次抽取归位的错位珠数~~ ⛔ v1.95 作废，死值留档，同上。 */
export const SOLVER_RANDOM_COUNT = 1;
/**
 * `windowRestore`（熨贴片）：作用窗口边长（§3.6 v2.39，WXG-T-1517：6→5，与三道具能力价格对等）。
 * 盘面任一边小于 5 时窗口贴边收缩为整盘（`min(SIDE, rows/cols)`）。
 */
export const SIDE = 5;
/** `randomRestore`（挑色盘）：一次按色优先收孤豆归位的颗数上限（§3.6 v2.39：16→24；不足时可顺补托盘同色）。 */
export const RANDOM_RESTORE_COUNT = 24;
/**
 * ⛔ v1.22 作废（WXG-T-137 解环器反转，systems-index §3.6）：「清**槽**」语义随道具
 * 目标改换而整体消失 ⇒ 窗口长度与随机抽珠数失去消费方。**死值保留**（§3.2 / §3.4
 * 同款口径：清槽玩法复活零成本；删除需先复活 `regionWindow` 与其调用面）。
 */
/** ~~`region`：清连续这么多槽。~~ ⛔ 作废死值，见上。 */
export const REGION_CLEAR_SLOTS = 6;
/** ~~`random`：等概率抽至多这么多颗持有珠。~~ ⛔ 作废死值，见上。 */
export const RANDOM_CLEAR_COUNT = 5;
/**
 * Free uses of *each* powerup — three independent counters (§3.6, A5).
 *
 * ⚠ **v1.95 语义变更**（WXG-T-419，用户 2026-10-26 拍板）：值仍为 1，但寿命从
 * 「**每关**重置」改为「**账号级永久**每型 1 次」——用掉即永久耗尽（入档
 * `powerupFreeUsedWindow/Random/Tray` 三布尔，新关 / 失败重试 / 暂停重玩 /
 * 换关**均不恢复**）。新手引导演示不消耗该额度（明示例外）。
 */
export const POWERUP_FREE_USES = 1;
/**
 * In-level rewarded-video placements: 3 powerup cards + tray expansion (§3.6).
 * Layout A (WXG-T-057): all four are `ad_badge` placeholders this round — the
 * only live placement is the fail-page continue (§3.11).
 */
export const AD_PLACEMENTS = 4;
/**
 * 豆子购买单价（§3.6，用户拍板）。
 *
 * ~~v1.80 定标「最低档消耗品 ≤ 0.5 天免费产出」（20/30/45）~~ ⛔ 已作废（K-053 划线留档）。
 * ~~**v1.95 三件统一 100**（WXG-T-419）~~ ⛔ **v2.23 划线退役**（WXG-T-1270，用户 2026-12-10
 * 拍板 D-3 选甲恢复三档梯度 150 / 80 / 60，systems-index §3.6；单值常量按 K-053 划线退役、
 * ⛔ 不保留两套并行价格真源）。判据 = 普通关「免费 1 次 + 全部必要购买」总成本 > 首通 90 豆
 *（不许首通赚豆，207 关复跑 0 违例见 `phase1-p0-bot-sim-20261210.md §1`）。
 * 购买**不设次数上限**，价格是唯一门槛（v2.1 裁定 C）。
 */
/** 熨贴片（`windowRestore`）豆子购买单价（§3.6 v2.39：150→100，三道具价格能力对等）。 */
export const POWERUP_BUY_PRICE_WINDOW = 100;
/** 挑色盘（`randomRestore`）豆子购买单价（§3.6 v2.39：80→100，原「抖豆筛」）。 */
export const POWERUP_BUY_PRICE_RANDOM = 100;
/** 扫豆刷（`trayRestore`）豆子购买单价（§3.6 v2.40：90→100，三件主动道具统一 100 豆）。 */
export const POWERUP_BUY_PRICE_TRAY = 100;
/**
 * ~~每关豆子购买合计上限~~ / ~~每型每关子限~~ ⛔ v1.95 作废（WXG-T-429 冻结表
 * 已划线）：「不设上限、只靠价格」为用户明示取舍。死值删除（无复用前景），
 * 引用面随本批一并清理。
 */
/** 豆子不足 / 达上限时的轻提示（`powerups §2.6` 占位轻提示同族，非广告文案）。 */
export const POWERUP_BUY_DENIED_HINT = '豆子不足或已购满';
/** 托盘空时点击扫豆刷的明确指引文案（避免误弹「豆子不足或已购满」）。 */
export const POWERUP_TRAY_EMPTY_HINT = '托盘里还没有豆子哦';
/**
 * `[WXG-T-994]` EP15 §8-10 托管轻提示（`bot-replay-spec §3.4/§5`）——复用同一「轻提示」通道
 * （`snapshot.powerupHint` ⇒ 道具带下方一行字），⛔ 不新造 toast / 弹窗。
 * - 接管：托管中玩家点棋盘 / 托盘 / 道具卡 ⇒「已接管」，停留 ≤400ms（ux §5 表）；
 * - 停机：无合法动作 / 动作触顶 ⇒「托管已停止」+ 自动暂停，文字可读更久。
 */
export const ASSIST_TAKEOVER_HINT = '已接管';
export const ASSIST_TAKEOVER_HINT_MS = 400;
export const ASSIST_STOPPED_HINT = '托管已停止';
export const ASSIST_STOPPED_HINT_MS = 2000;
/** A powerup identity — the frozen tuple's element type. */
export type PowerupType = (typeof POWERUP_TYPES)[number];

/**
 * 冻结价格查表（§3.6 v2.23，WXG-T-1270）：三型梯度 150 / 80 / 60。
 * 梯度真源只在上方三原子行，本表纯派生（K-174：能派生不另写第二份数值）。
 */
export const POWERUP_BUY_PRICES: Readonly<Record<PowerupType, number>> = Object.freeze({ windowRestore: POWERUP_BUY_PRICE_WINDOW, randomRestore: POWERUP_BUY_PRICE_RANDOM, trayRestore: POWERUP_BUY_PRICE_TRAY });

/** 某型道具的豆子购买单价（唯一取价点：logic 与 view 都读这里）。v2.23：查表返回三档梯度；v2.37：扩签全 4 型查表（旧 3 型调用面全兼容）。 */
export function powerupBuyPrice(type: AllPowerupType): number {
  return ALL_POWERUP_BUY_PRICES[type];
}

// ─────────────────── §3.6 v2.37（WXG-T-1356 · Wave 3-A）道具库存化 + 定格沙漏 ───────────────────
/** 全 4 型枚举（§3.6 v2.37）：老三件一字不动 + 新增 `hourglass`（定格沙漏）。 */
export const ALL_POWERUP_TYPES = ['windowRestore', 'randomRestore', 'trayRestore', 'hourglass'] as const;
/** 全 4 型联合（§3.6 v2.37 派生类型）。 */
export type AllPowerupType = (typeof ALL_POWERUP_TYPES)[number];
/** 定格沙漏（`hourglass`）豆子购买单价（§3.6 v2.40 四档 100/100/100/90）。 */
export const POWERUP_BUY_PRICE_HOURGLASS = 90;
/**
 * 全 4 型冻结价表（§3.6 v2.37/v2.38）：纯派生，数值真源只在上方四原子行（K-174）。
 */
export const ALL_POWERUP_BUY_PRICES: Readonly<Record<AllPowerupType, number>> = Object.freeze({ windowRestore: POWERUP_BUY_PRICE_WINDOW, randomRestore: POWERUP_BUY_PRICE_RANDOM, trayRestore: POWERUP_BUY_PRICE_TRAY, hourglass: POWERUP_BUY_PRICE_HOURGLASS });
/** 沙漏单次冻结时长比例系数（§3.6 v2.38：0.12→0.15）。 */
export const HOURGLASS_FREEZE_RATIO = 0.15;
/** 沙漏冻结时长下限（秒，§3.6 v2.38：12→15）。 */
export const HOURGLASS_FREEZE_MIN_S = 15;
/** 沙漏冻结时长上限（秒，§3.6 v2.38：24→30）。 */
export const HOURGLASS_FREEZE_MAX_S = 30;
/** 沙漏每关使用上限（§3.6 v2.37；计数随换关 / 重试 / 开冲刺清零，禅意禁用）。 */
export const HOURGLASS_MAX_USES_PER_LEVEL = 1;
/** 解冻前提醒阈值（秒，§3.6 v2.37；剩余 ≤ 本值恰发一次 `hourglass:thaw-warn`）。 */
export const HOURGLASS_THAW_WARN_S = 2;
/**
 * 定格沙漏单次冻结时长（秒）= `clamp(round(levelTime × 0.15) + minB, 15 + minB, 30 + maxB)`
 * （§3.6 v2.38）：非有限 / ≤0 回落 `15 + minB`；Lv1 [15,30] / Lv2 [20,38] / Lv3 [25,45]。
 */
export function hourglassFreezeSeconds(levelTime: number, level: PowerupLevel = 1): number {
  const [minB, maxB] = HOURGLASS_FREEZE_LEVEL_RANGE_BONUS_S[level] ?? [0, 0];
  const minS = HOURGLASS_FREEZE_MIN_S + minB;
  const maxS = HOURGLASS_FREEZE_MAX_S + maxB;
  if (!Number.isFinite(levelTime) || levelTime <= 0) return minS;
  return Math.min(maxS, Math.max(minS, Math.round(levelTime * HOURGLASS_FREEZE_RATIO) + minB));
}
/** I-5 演出短冻结（秒，§3.6 v2.37；⛔ 绝不累加 `_freezeTotalSec`，不参与 I-3 补偿）。 */
export const POWERUP_CAST_FREEZE_S = 0.8;
/** I-5 演出短冻结每关触发上限（§3.6 v2.37）。 */
export const POWERUP_CAST_FREEZE_MAX_PER_LEVEL = 2;
/** 单型常规库存上限（§3.6 v2.37；Soft Cap 源绕过）。 */
export const POWERUP_INV_CAP_PER_TYPE = 3;
/** 常规库存总上限（§3.6 v2.37；四型合计，Soft Cap 源绕过）。 */
export const POWERUP_INV_CAP_TOTAL = 8;
/** 近 7 自然日滚动周预算（豆/周，§3.6 v2.40：280→300；仅 `daily_drop` 计入并拦截，匹配 100+90+100=290）。 */
export const POWERUP_WEEKLY_BUDGET_COINS = 300;
/** 常规投放溢出件固定折豆（豆/件，§3.6 v2.37）。 */
export const POWERUP_OVERFLOW_CONVERT_COINS = 20;

// ──────────────────────────────────────────────────────── §3.6 2B 道具升级与灵光心流
/** 道具升级等级（Lv1 基础 / Lv2 / Lv3 满阶；`[WXG-T-1358 · spec §2.1]`）。 */
export type PowerupLevel = 1 | 2 | 3;
/** 升级最高阶（`[WXG-T-1358 · spec §2.1]`）。 */
export const POWERUP_MAX_LEVEL = 3;
/** 升阶豆耗单参兜底（Lv1→2 = 250，Lv2→3 = 500；`[WXG-T-1448]` v2.38）。 */
export const POWERUP_UPGRADE_COSTS: Readonly<Record<2 | 3, number>> = Object.freeze({ 2: 250, 3: 500 });
/** 按型升阶豆耗（§3.6 v2.39 对等收拢：四型均 250/500，合计 3,000 豆；`[WXG-T-1517]`）。 */
export const POWERUP_UPGRADE_COSTS_BY_TYPE: Readonly<Record<AllPowerupType, Readonly<Record<2 | 3, number>>>> = Object.freeze({
  trayRestore: Object.freeze({ 2: 250, 3: 500 }),
  randomRestore: Object.freeze({ 2: 250, 3: 500 }),
  hourglass: Object.freeze({ 2: 250, 3: 500 }),
  windowRestore: Object.freeze({ 2: 250, 3: 500 }),
});
/** `windowRestore` 各阶取窗尺寸（Lv1=5×5≤25、Lv2=5×6/6×5≤30、Lv3=6×6≤36；`[WXG-T-1517]` v2.39）。 */
export const WINDOW_RESTORE_DIMS: Readonly<Record<PowerupLevel, readonly [number, number]>> = Object.freeze({ 1: [SIDE, SIDE], 2: [5, 6], 3: [6, 6] });
/** `windowRestore` 各阶取窗边长（兼容旧读口；Lv1/Lv2 = 5，Lv3 = 6）。 */
export const WINDOW_RESTORE_SIDES: Readonly<Record<PowerupLevel, number>> = Object.freeze({ 1: SIDE, 2: SIDE, 3: 6 });
/** `randomRestore`（挑色盘）各阶归位颗数上限（Lv1 = 24，Lv2 = 30，Lv3 = 36；`[WXG-T-1517]` v2.39）。 */
export const RANDOM_RESTORE_COUNTS: Readonly<Record<PowerupLevel, number>> = Object.freeze({ 1: RANDOM_RESTORE_COUNT, 2: 30, 3: 36 });
/** `trayRestore`（扫豆刷）各阶最大清理底槽数（Lv1 = 24，Lv2 = 36，Lv3 = 48；`[WXG-T-1518]` v2.40）。 */
export const TRAY_RESTORE_SLOT_CAPS: Readonly<Record<PowerupLevel, number>> = Object.freeze({ 1: 24, 2: 36, 3: 48 });
/** `trayRestore`（扫豆刷）各阶额外盘面尾扫颗数（v2.40 取消尾扫归零，保留导出兼容）。 */
export const TRAY_RESTORE_BONUS_COUNTS: Readonly<Record<PowerupLevel, number>> = Object.freeze({ 1: 0, 2: 0, 3: 0 });
/** 沙漏各阶冻结区间加成 `[minB, maxB]`（秒；Lv1=[0,0], Lv2=[5,8], Lv3=[10,15]；`[WXG-T-1448]`）。 */
export const HOURGLASS_FREEZE_LEVEL_RANGE_BONUS_S: Readonly<Record<PowerupLevel, readonly [number, number]>> = Object.freeze({ 1: [0, 0], 2: [5, 8], 3: [10, 15] });
/** 沙漏各阶冻结时长下限加成（秒；Lv1 = 0，Lv2 = +5，Lv3 = +10；兼容旧读口）。 */
export const HOURGLASS_FREEZE_LEVEL_BONUS_S: Readonly<Record<PowerupLevel, number>> = Object.freeze({ 1: 0, 2: 5, 3: 10 });
/** 灵光心流 A′ 充能所需达标通关次数（`[WXG-T-1358 · spec §2.4]`）。 */
export const FLOW_AURA_CHARGE_REQUIRED = 2;
/** 灵光心流 A′ 计充能的最低连击档（`[WXG-T-1358 · spec §2.4]`）。 */
export const FLOW_AURA_MIN_COMBO_TIER = 2;
/** 灵光心流 A′ 毕业态每次触发赏豆（`[WXG-T-1358 · spec §2.4]`）。 */
export const FLOW_AURA_GRADUATED_COINS = 10;
/** 灵光心流 A′ 毕业赏豆每日上限（`[WXG-T-1358 · spec §2.4]`）。 */
export const FLOW_AURA_DAILY_COIN_CAP = 30;

// ──────────────────────────────────────────────────────── §3.6 4 选 3 携带槽（Loadout）
/** 局内道具携带槽位数（`[2026-12-30 用户拍板 A]`：3 槽紧凑居中露出左右下角给台面垫）。 */
export const POWERUP_LOADOUT_SIZE = 3;
/** 局内携带的 3 件唯一道具类型元组（下标即底栏左→右槽位）。 */
export type PowerupLoadout = readonly [AllPowerupType, AllPowerupType, AllPowerupType];
/** 默认携带老三件（熨贴片 / 挑色盘 / 扫豆刷；定格沙漏作第 4 件替补自由替换）。 */
export const DEFAULT_POWERUP_LOADOUT: PowerupLoadout = Object.freeze([
  'windowRestore',
  'randomRestore',
  'trayRestore',
]);

function isAllPowerupType(value: unknown): value is AllPowerupType {
  for (let i = 0; i < ALL_POWERUP_TYPES.length; i += 1) {
    if (ALL_POWERUP_TYPES[i] === value) return true;
  }
  return false;
}

/** 归一化携带槽：去重保序保留合法型（最多 3 件），缺位按默认槽序→全表补齐。 */
export function normalizePowerupLoadout(raw: unknown): [AllPowerupType, AllPowerupType, AllPowerupType] {
  const out: AllPowerupType[] = [];
  if (Array.isArray(raw)) {
    for (let i = 0; i < raw.length && out.length < POWERUP_LOADOUT_SIZE; i += 1) {
      const item = raw[i];
      if (!isAllPowerupType(item)) continue;
      if (out.indexOf(item) >= 0) continue;
      out.push(item);
    }
  }
  for (let i = 0; i < DEFAULT_POWERUP_LOADOUT.length && out.length < POWERUP_LOADOUT_SIZE; i += 1) {
    const item = DEFAULT_POWERUP_LOADOUT[i]!;
    if (out.indexOf(item) < 0) out.push(item);
  }
  for (let i = 0; i < ALL_POWERUP_TYPES.length && out.length < POWERUP_LOADOUT_SIZE; i += 1) {
    const item = ALL_POWERUP_TYPES[i]!;
    if (out.indexOf(item) < 0) out.push(item);
  }
  return [out[0]!, out[1]!, out[2]!];
}

/** 返回当前未上阵的唯一替补道具（4 选 3 下恒存在 1 件）。 */
export function benchPowerupOf(loadout: PowerupLoadout): AllPowerupType {
  for (let i = 0; i < ALL_POWERUP_TYPES.length; i += 1) {
    const candidate = ALL_POWERUP_TYPES[i]!;
    if (loadout[0] !== candidate && loadout[1] !== candidate && loadout[2] !== candidate) {
      return candidate;
    }
  }
  return ALL_POWERUP_TYPES[ALL_POWERUP_TYPES.length - 1]!;
}

/** 将 `incoming` 放入 `slotIndex`：若已在其他槽位则对调两槽，否则直接替换（保持 3 件唯一）。 */
export function swapPowerupSlot(
  loadout: PowerupLoadout,
  slotIndex: 0 | 1 | 2,
  incoming: AllPowerupType,
): [AllPowerupType, AllPowerupType, AllPowerupType] {
  const next: [AllPowerupType, AllPowerupType, AllPowerupType] = [loadout[0], loadout[1], loadout[2]];
  const existingIdx = next.indexOf(incoming);
  if (existingIdx === slotIndex) return next;
  if (existingIdx >= 0) {
    const prev = next[slotIndex];
    next[slotIndex] = incoming;
    next[existingIdx] = prev;
    return next;
  }
  next[slotIndex] = incoming;
  return next;
}

/** 一键将指定槽位与当前替补道具互换。 */
export function swapSlotWithBench(
  loadout: PowerupLoadout,
  slotIndex: 0 | 1 | 2,
): [AllPowerupType, AllPowerupType, AllPowerupType] {
  return swapPowerupSlot(loadout, slotIndex, benchPowerupOf(loadout));
}
