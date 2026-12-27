/**
 * WXG-T-1356 Wave 3-A · 207 关定格沙漏/库存仿真（spec §2.5 · `SIM_2A_JSON`）。
 * ─────────────────────────────────────────────────────────────────────────────
 * 用法（裸跑即可）：`node tools/scripts/sim-powerup-2a.mjs`
 * 本仓 .mjs 引 TS 的装载约定 = `--experimental-transform-types` +
 * `tools/scripts/lib/ts-js-resolve.mjs` 钩子（先例：`beads-powerup-account.mjs` 头注）；
 * 首跑检测到未装载钩子即 spawnSync 重放自身（env 门闩防死循环）。
 *
 * 四条腿（⛔ 不复写公式，全部 import 真源，K-174）：
 *  1. 冻结时长：逐关 `hourglassFreezeSeconds(level.time) ∈ [12, 24]`；
 *  2. I-3 双补偿：同真实总耗时 E 下「冻结局判星输入 `max(0, (T−(E−F))−F)`」vs
 *     「无冻结局 `max(0, T−E)`」跑 `computeClearStars` ⇒ 星级误差 / 速度分误差。
 *     速度分按**结算口径** `Math.round(ratio × SETTLE_RATIO_SCALE)` 比对
 *     （`normalSettleScore` 正本；原始 ratio 的 1e-16 浮点结合律 ULP 不属契约误差，
 *     且不经结算量化，注释登记）。
 *  3. 不赚豆（`powerups-v2 §5.3-a` / `phase1-p0-bot-sim-20261210.md §1.2` 口径）：
 *     `∀ 关, (清零次数 − 1) × 单价 > 首通全满星 R`（普通 90 / BOSS 180；免费 1 次
 *     按本关用掉计）。清零次数取**下界模型**（每用最大归位颗数为硬顶）：
 *     熨贴片 `SIDE²`、抖豆筛 `RANDOM_RESTORE_COUNT`、扫豆刷 `TRAY_MAX_SLOTS`；
 *     下界模型成本 ≤ 真实成本 ⇒ 模型 0 违例则真实池 0 违例（保守方向）。
 *     v2.33 学徒章首通表更低 ⇒ 取正篇表为保守 R（安全垫只增，注释登记）。
 *     沙漏非清零型道具（不归位豆）⇒ 判据退化恒成立。
 *  4. 周预算/上限/折豆/7 日窗：`powerup-inventory.ts` 纯函数直调自检。
 *
 * 输出：逐腿 `ROW` + 末行 `SIM_2A_JSON:{…}`（spec §2.5-5 字段）；违例 ⇒ 退出码 1。
 */
import { spawnSync } from 'node:child_process';

if (!process.env.SIM_2A_BOOT) {
  const hook = new URL('./lib/ts-js-resolve.mjs', import.meta.url).href;
  const r = spawnSync(
    process.execPath,
    ['--experimental-transform-types', `--import=${hook}`, process.argv[1], ...process.argv.slice(2)],
    { stdio: 'inherit', env: { ...process.env, SIM_2A_BOOT: '1' } },
  );
  process.exit(r.status === null ? 1 : r.status);
}

const { LEVELS } = await import('../../games/beads/src/config/levels.js');
const {
  HOURGLASS_FREEZE_MIN_S,
  HOURGLASS_FREEZE_MAX_S,
  HOURGLASS_MAX_USES_PER_LEVEL,
  ALL_POWERUP_BUY_PRICES,
  POWERUP_OVERFLOW_CONVERT_COINS,
  POWERUP_WEEKLY_BUDGET_COINS,
  RANDOM_RESTORE_COUNT,
  SIDE,
  TRAY_MAX_SLOTS,
  SETTLE_RATIO_SCALE,
  CLEAR_COIN_FIRST,
  CLEAR_COIN_FIRST_BOSS,
  hourglassFreezeSeconds,
  computeClearStars,
  isBossLevelId,
} = await import('../../games/beads/src/config/tuning.js');
const {
  defaultPowerupInventory,
  grantPowerupItem,
  weeklyBudgetUsed,
  pruneWeeklyGrants,
} = await import('../../games/beads/src/systems/powerup-inventory.js');

const sum = (arr) => arr.reduce((a, b) => a + b, 0);
/** 首通全满星 R（正篇冻结表 = 保守口径；学徒章 v2.33 更低 ⇒ 安全垫只增）。 */
const rewardFirst = (levelId) =>
  sum(isBossLevelId(levelId) ? CLEAR_COIN_FIRST_BOSS : CLEAR_COIN_FIRST);

/** 逐关错位颗数 M：`misplaced` 初盘 vs `pattern` 对位差；缺省走 `swaps`（异色对 = 2 颗）。 */
const misplacedCount = (lv) => {
  const solid = (ch) => ch !== undefined && ch !== '.' && ch !== 'x';
  let m = 0;
  if (lv.misplaced) {
    for (let r = 0; r < lv.pattern.length; r++) {
      const p = lv.pattern[r];
      const q = lv.misplaced[r] || '';
      for (let c = 0; c < p.length; c++) {
        if (solid(p[c]) && (q[c] || '.') !== p[c]) m++;
      }
    }
    return m;
  }
  for (const [r1, c1, r2, c2] of lv.swaps || []) {
    const a = lv.pattern[r1] ? lv.pattern[r1][c1] : undefined;
    const b = lv.pattern[r2] ? lv.pattern[r2][c2] : undefined;
    if (solid(a) && solid(b) && a !== b) m += 2;
  }
  return m;
};

let fail = 0;
let poolMinFreeze = Infinity;
let poolMaxFreeze = -Infinity;
const bad = (msg) => {
  fail++;
  console.log(`FAIL ${msg}`);
};

// ── 腿 1 + 2：冻结区间 & I-3 双跑恒等 ────────────────────────────────────────
let starErrMax = 0;
let speedErrMax = 0;
for (const lv of LEVELS) {
  const T = lv.time;
  const F = hourglassFreezeSeconds(T);
  if (F < HOURGLASS_FREEZE_MIN_S || F > HOURGLASS_FREEZE_MAX_S) {
    bad(`leg1 L${lv.id} freeze=${F} ∉ [${HOURGLASS_FREEZE_MIN_S},${HOURGLASS_FREEZE_MAX_S}]`);
  }
  if (F < poolMinFreeze) poolMinFreeze = F;
  if (F > poolMaxFreeze) poolMaxFreeze = F;
  // E = 真实总耗时；覆盖 0.3T…T 与「冻结局超时钟表显」的 E = T + F/2（clamp 腿）。
  for (const E of [0.3 * T, 0.6 * T, 0.9 * T, T, T + F / 2]) {
    // 冻结局代数恒等（回拨 F）；无冻结局：主钟走 E。
    const judgeFrozen = Math.max(0, (T - (E - F)) - F);
    const judgePlain = Math.max(0, T - E);
    const a = computeClearStars(judgeFrozen, T, lv.time, 1, false, lv.starTierK);
    const b = computeClearStars(judgePlain, T, lv.time, 1, false, lv.starTierK);
    const sErr = Math.abs(a.stars - b.stars);
    // 速度分 = 结算量化项 Math.round(ratio × SCALE)（normalSettleScore 正本口径）。
    const spErr = Math.abs(Math.round(a.ratio * SETTLE_RATIO_SCALE) - Math.round(b.ratio * SETTLE_RATIO_SCALE));
    if (sErr > starErrMax) starErrMax = sErr;
    if (spErr > speedErrMax) speedErrMax = spErr;
    if (sErr !== 0 || spErr !== 0) bad(`leg2 I-3 L${lv.id} E=${E} star=${sErr} speed=${spErr}`);
    // v2.38 无回拨增益断言：撤除沙漏回拨后，冻结局星级不低于无冻局且不超 3★。
    const noRollback = computeClearStars(Math.min(T, Math.max(0, T - (E - F))), T, lv.time, 1, false, lv.starTierK);
    if (noRollback.stars < b.stars || noRollback.stars > 3) {
      bad(`leg2 v2.38 无回拨增益违例 L${lv.id} E=${E} got=${noRollback.stars} plain=${b.stars}`);
    }
  }
}
console.log(`ROW leg1-2 levels=${LEVELS.length} poolFreeze=[${poolMinFreeze},${poolMaxFreeze}] starErrMax=${starErrMax} speedErrMax=${speedErrMax}`);
// 钳位包络两端可达性（正文档 [12,24] 真身；池端点 14/24 = 关表 time 下限未触底，如实分列）。
if (hourglassFreezeSeconds(1) !== HOURGLASS_FREEZE_MIN_S || hourglassFreezeSeconds(1e6) !== HOURGLASS_FREEZE_MAX_S) {
  bad('leg1 钳位包络两端不可达');
}

// ── 腿 3：四档不赚豆 ────────────────────────────────────────────────────────
// 清零型每用硬顶颗数（真源常量）；hourglass 不在表内 = 非清零型（判据退化）。
const PER_USE_CAP = {
  windowRestore: SIDE * SIDE,
  randomRestore: RANDOM_RESTORE_COUNT,
  trayRestore: TRAY_MAX_SLOTS,
};
let noProfitViolations = 0;
for (const lv of LEVELS) {
  const M = misplacedCount(lv);
  const R = rewardFirst(lv.id);
  for (const type of ['windowRestore', 'randomRestore', 'trayRestore']) {
    const uses = Math.ceil(M / PER_USE_CAP[type]); // 清零次数下界
    const paid = Math.max(0, uses - 1); // 本关用掉账号级免费 1 次（最保守口径）
    if (paid * ALL_POWERUP_BUY_PRICES[type] <= R) {
      noProfitViolations++;
      bad(`leg3 赚豆风险 L${lv.id} ${type} M=${M} uses=${uses} cost=${paid * ALL_POWERUP_BUY_PRICES[type]} ≤ R=${R}`);
    }
  }
}
console.log(`ROW leg3 noProfitViolations=${noProfitViolations} minM=${Math.min(...LEVELS.map(misplacedCount))}`);

// ── 腿 4：周预算 / 上限 / 折豆 / 7 日窗（纯函数自检）────────────────────────
const TODAY = '2026-12-21';
const weekAgo = '2026-12-14'; // TODAY−7：窗外；TODAY−6 = '2026-12-15' 起在窗内
const empty = defaultPowerupInventory();
{
  // 预算门：daily_drop 全量估值 3×80=240 ≤ 240 ⇒ 放行；再加 1×60=300 > 240 ⇒ 整笔拒收。
  const g0 = grantPowerupItem(empty, [], 'randomRestore', 3, 'daily_drop', TODAY);
  if (g0.blockedByBudget || g0.added !== 3 || weeklyBudgetUsed(g0.weeklyGrants, TODAY) !== POWERUP_WEEKLY_BUDGET_COINS) {
    bad('leg4 预算门：3×80=240 应放行');
  }
  const g = grantPowerupItem(g0.inventory, g0.weeklyGrants, 'trayRestore', 1, 'daily_drop', TODAY);
  if (!g.blockedByBudget || g.added !== 0 || g.convertedCoins !== 0) {
    bad('leg4 预算门：240+60>240 未整笔拒收');
  }
  // 先放 2×80=160 占预算，再来 1×80=240 放行，再来 1×60=300 拒收。
  const g1 = grantPowerupItem(empty, [], 'randomRestore', 2, 'daily_drop', TODAY);
  const g2 = grantPowerupItem(g1.inventory, g1.weeklyGrants, 'hourglass', 1, 'daily_drop', TODAY);
  if (g2.blockedByBudget || weeklyBudgetUsed(g2.weeklyGrants, TODAY) !== 240) {
    bad('leg4 预算门：160+80=240 应放行');
  }
  const g2b = grantPowerupItem(g2.inventory, g2.weeklyGrants, 'trayRestore', 1, 'daily_drop', TODAY);
  if (!g2b.blockedByBudget) bad('leg4 预算门：240+60>240 未拒收');
  if (weeklyBudgetUsed(g1.weeklyGrants, TODAY) !== 160) bad('leg4 预算账 ≠ 160');
  // 7 日窗裁剪：窗外条目不计、prune 丢弃。
  const stale = [{ dateKey: weekAgo, type: 'windowRestore', count: 1, coinValue: 150 }];
  if (weeklyBudgetUsed(stale, TODAY) !== 0 || pruneWeeklyGrants(stale, TODAY).length !== 0) {
    bad('leg4 7 日窗未裁剪 TODAY−7 条目');
  }
  // 上限 + 溢出折豆：shop_buy 不占预算；5 件 → 入库 3（单型顶）折 2×20。
  const g3 = grantPowerupItem(empty, stale, 'trayRestore', 5, 'shop_buy', TODAY);
  if (g3.added !== 3 || g3.convertedCoins !== 2 * POWERUP_OVERFLOW_CONVERT_COINS || weeklyBudgetUsed(g3.weeklyGrants, TODAY) !== 0) {
    bad(`leg4 溢出折豆 added=${g3.added} conv=${g3.convertedCoins}`);
  }
  // Soft Cap 礼：绕过 3/8 与预算、0 折豆、不写账。
  const g4 = grantPowerupItem(g3.inventory, g3.weeklyGrants, 'trayRestore', 4, 'boss_first_clear', TODAY);
  if (!g4.softCap || g4.added !== 4 || g4.convertedCoins !== 0 || g4.weeklyGrants.length !== g3.weeklyGrants.length) {
    bad('leg4 Soft Cap 腿异常');
  }
  // 总上限 8：满盘后 daily_drop 小额 ⇒ 全折豆但预算照记（拦截只看预算）。
  let inv = g4.inventory; // trayRestore=7 其余 0
  const gFull = grantPowerupItem(inv, [], 'windowRestore', 2, 'shop_buy', TODAY); // 7+2=9 → 入库 1（总顶 8）折 1×20
  if (gFull.added !== 1 || gFull.convertedCoins !== POWERUP_OVERFLOW_CONVERT_COINS) {
    bad(`leg4 总上限8 腿 added=${gFull.added} conv=${gFull.convertedCoins}`);
  }
  inv = gFull.inventory;
  const g5 = grantPowerupItem(inv, [], 'hourglass', 1, 'daily_drop', TODAY); // 已 8 件 → 全折 20，预算 100 入账
  if (g5.added !== 0 || g5.convertedCoins !== POWERUP_OVERFLOW_CONVERT_COINS || g5.blockedByBudget) {
    bad('leg4 满仓 daily_drop 折豆/记账异常');
  }
  const capUsed = weeklyBudgetUsed(g5.weeklyGrants, TODAY);
  if (capUsed > POWERUP_WEEKLY_BUDGET_COINS) bad(`leg4 周预算超限 ${capUsed}`);
  console.log(`ROW leg4 budgetUsed=${capUsed}/${POWERUP_WEEKLY_BUDGET_COINS} overflowUnit=${POWERUP_OVERFLOW_CONVERT_COINS} maxUses=${HOURGLASS_MAX_USES_PER_LEVEL}`);
}

// ── 汇总 ────────────────────────────────────────────────────────────────────
const ok = fail === 0 && LEVELS.length === 207 && starErrMax === 0 && speedErrMax === 0 && noProfitViolations === 0;
const out = {
  levels: LEVELS.length,
  minFreeze: HOURGLASS_FREEZE_MIN_S,
  maxFreeze: HOURGLASS_FREEZE_MAX_S,
  starErrMax,
  speedErrMax,
  noProfitViolations,
  weeklyBudgetCap: POWERUP_WEEKLY_BUDGET_COINS,
};
console.log(`SIM_2A_JSON:${JSON.stringify(out)}`);
process.exit(ok ? 0 : 1);
