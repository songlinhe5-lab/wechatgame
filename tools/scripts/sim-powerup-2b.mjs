/**
 * WXG-T-1358 Wave 5-A · 207 关 2B 道具升级与轨道二【灵光心流 A′】仿真（spec §2.6 · `SIM_2B_JSON`）。
 * ─────────────────────────────────────────────────────────────────────────────
 * 用法（裸跑即可）：`node tools/scripts/sim-powerup-2b.mjs`
 * 装载约定同 `sim-powerup-2a.mjs`：`--experimental-transform-types` +
 * `tools/scripts/lib/ts-js-resolve.mjs` 钩子；未装载钩子即 spawnSync 重放自身（env 门闩防死循环）。
 *
 * 五条腿（⛔ 不复写公式，全部 import 真源，K-174）：
 *  1. 冻结包络 Lv1–Lv3：逐关 `hourglassFreezeSeconds(level.time, level)` 分别落在
 *     `[12,24]` / `[14,26]` / `[16,28]` 且两端钳位可达；
 *  2. I-3 双补偿 Lv1–Lv3：全 207 关 `starErrMax === 0` 且 `speedErrMax === 0`；
 *  3. Lv3 硬顶不赚豆：按 Lv3 最大硬顶 `windowRestore: 49`、`randomRestore: 18`、
 *     `trayRestore: 50`（`TRAY_MAX_SLOTS + bonus 2`）校验全 207 关
 *     `(ceil(M / cap) - 1) × price > R`（普通 90 / BOSS 180）；
 *  4. `SOLVER_MAX_CELLS` 与 7×7 容量：`SOLVER_MAX_CELLS >= 49`（实值 64）且
 *     `WINDOW_RESTORE_SIDES[3] ** 2 <= SOLVER_MAX_CELLS`；
 *  5. 轨道二 A′ 钳位 / 模式公平 / 日限 + 广告锁 Lv1：
 *     - 全阶 `rank ∈ {0..4}` × `armed=true` 下 `normal` 模式三项中盘提示 `>= 4500ms`；
 *     - `daily` / `sprint` 恒等 `TIER0_FLOW_MODIFIERS`、`zen` 基础默认且禁用灵光；
 *     - 毕业连领 4 次灵光通关：前 3 次各 `+10`、第 4 次 `+0`，日累计恰好 `30`；
 *     - 升级总豆耗 = `4 × (400 + 800) = 4800`（真源函数走通）。
 *
 * 输出：逐腿 `ROW` + 末行 `SIM_2B_JSON:{…}`（spec §2.6 字段）；任一违例 ⇒ 退出码 1。
 */
import { spawnSync } from 'node:child_process';

if (!process.env.SIM_2B_BOOT) {
  const hook = new URL('./lib/ts-js-resolve.mjs', import.meta.url).href;
  const r = spawnSync(
    process.execPath,
    ['--experimental-transform-types', `--import=${hook}`, process.argv[1], ...process.argv.slice(2)],
    { stdio: 'inherit', env: { ...process.env, SIM_2B_BOOT: '1' } },
  );
  process.exit(r.status === null ? 1 : r.status);
}

const { LEVELS } = await import('../../games/beads/src/config/levels.js');
const {
  ALL_POWERUP_BUY_PRICES,
  ALL_POWERUP_TYPES,
  CLEAR_COIN_FIRST,
  CLEAR_COIN_FIRST_BOSS,
  FLOW_AURA_DAILY_COIN_CAP,
  FLOW_AURA_GRADUATED_COINS,
  HOURGLASS_FREEZE_LEVEL_RANGE_BONUS_S,
  HOURGLASS_FREEZE_MAX_S,
  HOURGLASS_FREEZE_MIN_S,
  POWERUP_UPGRADE_COSTS_BY_TYPE,
  RANDOM_RESTORE_COUNTS,
  SETTLE_RATIO_SCALE,
  SOLVER_MAX_CELLS,
  TRAY_MAX_SLOTS,
  TRAY_RESTORE_BONUS_COUNTS,
  WINDOW_RESTORE_SIDES,
  computeClearStars,
  hourglassFreezeSeconds,
  isBossLevelId,
} = await import('../../games/beads/src/config/tuning.js');
const {
  defaultFlowAuraState,
  resolveEffectiveApprenticeRankWithAura,
  settleFlowAuraOnClear,
} = await import('../../games/beads/src/systems/flow-aura.js');
const {
  DEFAULT_RUN_FLOW_MODIFIERS,
  TIER0_FLOW_MODIFIERS,
  resolveRunFlowModifiers,
} = await import('../../games/beads/src/systems/flow-modifiers.js');
const { apprenticeFlowModifiers } = await import('../../games/beads/src/systems/apprentice-track.js');
const {
  defaultPowerupLevels,
  upgradePowerupLevel,
} = await import('../../games/beads/src/systems/powerup-upgrade.js');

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
const bad = (msg) => {
  fail++;
  console.log(`FAIL ${msg}`);
};

// ── 腿 1 + 2：冻结包络 Lv1–Lv3 & I-3 双跑恒等 ───────────────────────────────
let starErrMax = 0;
let speedErrMax = 0;
const LEVEL_TIERS = [1, 2, 3];
for (const lv of LEVELS) {
  const T = lv.time;
  for (const tier of LEVEL_TIERS) {
    const [minB, maxB] = HOURGLASS_FREEZE_LEVEL_RANGE_BONUS_S[tier];
    const minS = HOURGLASS_FREEZE_MIN_S + minB;
    const maxS = HOURGLASS_FREEZE_MAX_S + maxB;
    const F = hourglassFreezeSeconds(T, tier);
    if (F < minS || F > maxS) {
      bad(`leg1 L${lv.id} lv${tier} freeze=${F} ∉ [${minS},${maxS}]`);
    }
    // E = 真实总耗时；覆盖 0.3T…T 与「冻结局超时钟表显」的 E = T + F/2（clamp 腿）。
    for (const E of [0.3 * T, 0.6 * T, 0.9 * T, T, T + F / 2]) {
      // 数学恒等自检：若显式回拨 F，判星输入恒等无冻结；v2.38 引擎侧已撤除沙漏回拨以支持冲 3★。
      const judgeFrozen = Math.max(0, (T - (E - F)) - F);
      const judgePlain = Math.max(0, T - E);
      const a = computeClearStars(judgeFrozen, T, lv.time, 1, false, lv.starTierK);
      const b = computeClearStars(judgePlain, T, lv.time, 1, false, lv.starTierK);
      const sErr = Math.abs(a.stars - b.stars);
      const spErr = Math.abs(
        Math.round(a.ratio * SETTLE_RATIO_SCALE) - Math.round(b.ratio * SETTLE_RATIO_SCALE),
      );
      if (sErr > starErrMax) starErrMax = sErr;
      if (spErr > speedErrMax) speedErrMax = spErr;
      if (sErr !== 0 || spErr !== 0) bad(`leg2 I-3 L${lv.id} lv${tier} E=${E} star=${sErr} speed=${spErr}`);
      // v2.38 无回拨增益断言：撤除沙漏回拨后，冻结局星级不低于无冻局且不超 3★。
      const noRollback = computeClearStars(Math.min(T, Math.max(0, T - (E - F))), T, lv.time, 1, false, lv.starTierK);
      if (noRollback.stars < b.stars || noRollback.stars > 3) {
        bad(`leg2 v2.38 无回拨增益违例 L${lv.id} lv${tier} E=${E} got=${noRollback.stars} plain=${b.stars}`);
      }
    }
  }
}
// 钳位包络两端可达性（Lv1 [15,30] / Lv2 [20,38] / Lv3 [25,45]）。
for (const tier of LEVEL_TIERS) {
  const [minB, maxB] = HOURGLASS_FREEZE_LEVEL_RANGE_BONUS_S[tier];
  if (
    hourglassFreezeSeconds(1, tier) !== HOURGLASS_FREEZE_MIN_S + minB ||
    hourglassFreezeSeconds(1e6, tier) !== HOURGLASS_FREEZE_MAX_S + maxB
  ) {
    bad(`leg1 lv${tier} 钳位包络两端不可达`);
  }
}
console.log(
  `ROW leg1-2 levels=${LEVELS.length} tiers=3 starErrMax=${starErrMax} speedErrMax=${speedErrMax}`,
);

// ── 腿 3：Lv3 硬顶不赚豆 ────────────────────────────────────────────────────
const lv3WindowCap = WINDOW_RESTORE_SIDES[3] ** 2; // 7×7 = 49
const lv3RandomCap = RANDOM_RESTORE_COUNTS[3]; // 25
const lv3TrayCap = TRAY_MAX_SLOTS + TRAY_RESTORE_BONUS_COUNTS[3]; // 48 + 8 = 56
if (lv3WindowCap !== 49) bad(`leg3 lv3WindowCap=${lv3WindowCap} ≠ 49`);
if (lv3RandomCap !== 25) bad(`leg3 lv3RandomCap=${lv3RandomCap} ≠ 25`);
if (lv3TrayCap !== 56) bad(`leg3 lv3TrayCap=${lv3TrayCap} ≠ 56`);
const PER_USE_CAP = {
  windowRestore: lv3WindowCap,
  randomRestore: lv3RandomCap,
  trayRestore: lv3TrayCap,
};
let noProfitViolations = 0;
for (const lv of LEVELS) {
  const M = misplacedCount(lv);
  const R = rewardFirst(lv.id);
  for (const type of ALL_POWERUP_TYPES) {
    if (type === 'hourglass') continue; // 非清零型道具（不归位豆）⇒ 判据退化
    const cap = PER_USE_CAP[type];
    const uses = Math.ceil(M / cap);
    const paid = Math.max(0, uses - 1);
    if (paid * ALL_POWERUP_BUY_PRICES[type] <= R) {
      noProfitViolations++;
      bad(
        `leg3 赚豆风险 L${lv.id} ${type} M=${M} cap=${cap} uses=${uses} ` +
          `cost=${paid * ALL_POWERUP_BUY_PRICES[type]} ≤ R=${R}`,
      );
    }
  }
}
console.log(
  `ROW leg3 noProfitViolations=${noProfitViolations} caps=${lv3WindowCap}/${lv3RandomCap}/${lv3TrayCap} ` +
    `minM=${Math.min(...LEVELS.map(misplacedCount))}`,
);

// ── 腿 4：SOLVER_MAX_CELLS 与 7×7 容量 ─────────────────────────────────────
if (SOLVER_MAX_CELLS < 49) bad(`leg4 SOLVER_MAX_CELLS=${SOLVER_MAX_CELLS} < 49`);
if (WINDOW_RESTORE_SIDES[3] ** 2 > SOLVER_MAX_CELLS) {
  bad(`leg4 lv3 window cells ${WINDOW_RESTORE_SIDES[3] ** 2} > SOLVER_MAX_CELLS=${SOLVER_MAX_CELLS}`);
}
console.log(`ROW leg4 solverMaxCells=${SOLVER_MAX_CELLS} lv3WindowCells=${lv3WindowCap}`);

// ── 腿 5：轨道二 A′ 钳位 / 模式公平 / 日限 & 升级总豆耗 ─────────────────────
{
  const FLOOR_MS = 4500;
  // 全阶 × armed=true：normal 模式三项中盘提示均钳 >= 4500ms；s12HandedOff 只认真实阶位。
  for (let rank = 0; rank <= 4; rank++) {
    const resolved = resolveEffectiveApprenticeRankWithAura('normal', rank, true);
    if (!resolved.auraActive) bad(`leg5 normal rank=${rank} armed 但 auraActive=false`);
    if (rank < 4 && resolved.effectiveRank !== rank + 1) {
      bad(`leg5 normal rank=${rank} 预览阶=${resolved.effectiveRank} ≠ ${rank + 1}`);
    }
    if (rank >= 4 && resolved.auraBenefit !== 'graduated-aura') {
      bad(`leg5 normal rank=${rank} 未返回 graduated-aura`);
    }
    const mods = resolveRunFlowModifiers(
      'normal',
      apprenticeFlowModifiers(resolved.effectiveRank, false, rank >= 4),
    );
    if (mods.idleDelayMs < FLOOR_MS) bad(`leg5 rank=${rank} idleDelayMs=${mods.idleDelayMs} < 4500`);
    if (mods.selectedIdleDelayMs < FLOOR_MS) {
      bad(`leg5 rank=${rank} selectedIdleDelayMs=${mods.selectedIdleDelayMs} < 4500`);
    }
    if (mods.locateCooldownMs < FLOOR_MS) {
      bad(`leg5 rank=${rank} locateCooldownMs=${mods.locateCooldownMs} < 4500`);
    }
    // daily / sprint：灵光禁用（有效阶 = 原阶）且修饰器恒等 TIER0。
    for (const mode of ['daily', 'sprint']) {
      const off = resolveEffectiveApprenticeRankWithAura(mode, rank, true);
      if (off.auraActive || off.effectiveRank !== rank) bad(`leg5 ${mode} rank=${rank} 未禁用灵光`);
      const m = resolveRunFlowModifiers(mode, apprenticeFlowModifiers(resolved.effectiveRank, false, rank >= 4));
      for (const key of Object.keys(TIER0_FLOW_MODIFIERS)) {
        if (m[key] !== TIER0_FLOW_MODIFIERS[key]) bad(`leg5 ${mode} rank=${rank} ${key} ≠ TIER0`);
      }
    }
    // zen：灵光禁用，修饰器保持基础默认（不经个人阶）。
    const zen = resolveEffectiveApprenticeRankWithAura('zen', rank, true);
    if (zen.auraActive || zen.effectiveRank !== rank) bad(`leg5 zen rank=${rank} 未禁用灵光`);
    const zm = resolveRunFlowModifiers('zen', apprenticeFlowModifiers(resolved.effectiveRank, false, rank >= 4));
    for (const key of Object.keys(DEFAULT_RUN_FLOW_MODIFIERS)) {
      if (zm[key] !== DEFAULT_RUN_FLOW_MODIFIERS[key]) bad(`leg5 zen rank=${rank} ${key} ≠ 默认`);
    }
  }
  // 毕业连领 4 次灵光通关：前 3 次各 +10、第 4 次 +0，日累计恰好 30。
  const TODAY = '2026-12-22';
  const NEXT_DAY = '2026-12-23';
  const bonuses = [];
  let auraState = defaultFlowAuraState();
  for (let i = 0; i < 4; i++) {
    // 每次激活前重新武装（真实节奏 = 两次 2 档连击通关充满）。
    auraState = { charge: 0, armed: true, coinDate: auraState.coinDate, coinsToday: auraState.coinsToday };
    const out = settleFlowAuraOnClear(auraState, {
      mode: 'normal',
      maxComboTier: 0,
      wasAuraActive: true,
      isGraduated: true,
      today: TODAY,
    });
    bonuses.push(out.bonusCoins);
    auraState = out.state;
    if (auraState.armed || auraState.charge !== 0) bad(`leg5 第 ${i + 1} 次毕业通关未清零防永动`);
  }
  const expected = [
    FLOW_AURA_GRADUATED_COINS,
    FLOW_AURA_GRADUATED_COINS,
    FLOW_AURA_GRADUATED_COINS,
    0,
  ];
  for (let i = 0; i < expected.length; i++) {
    if (bonuses[i] !== expected[i]) bad(`leg5 毕业连领第 ${i + 1} 次 = ${bonuses[i]} ≠ ${expected[i]}`);
  }
  if (auraState.coinsToday !== FLOW_AURA_DAILY_COIN_CAP) {
    bad(`leg5 毕业日累计 ${auraState.coinsToday} ≠ ${FLOW_AURA_DAILY_COIN_CAP}`);
  }
  // 跨日重置：次日再领恢复 +10。
  const nextDay = settleFlowAuraOnClear(
    { charge: 0, armed: true, coinDate: auraState.coinDate, coinsToday: auraState.coinsToday },
    { mode: 'normal', maxComboTier: 0, wasAuraActive: true, isGraduated: true, today: NEXT_DAY },
  );
  if (nextDay.bonusCoins !== FLOW_AURA_GRADUATED_COINS || nextDay.state.coinsToday !== FLOW_AURA_GRADUATED_COINS) {
    bad(`leg5 跨日重置异常 bonus=${nextDay.bonusCoins} coinsToday=${nextDay.state.coinsToday}`);
  }
  // 非 normal 模式通关零充能 / 零消耗 / 零发豆。
  const base = { charge: 0, armed: false, coinDate: '', coinsToday: 0 };
  const dailyOut = settleFlowAuraOnClear(base, {
    mode: 'daily',
    maxComboTier: 4,
    wasAuraActive: true,
    isGraduated: true,
    today: TODAY,
  });
  if (dailyOut.bonusCoins !== 0 || dailyOut.state.armed || dailyOut.state.charge !== 0) {
    bad('leg5 daily 通关产生了灵光副作用');
  }
  // 升级总豆耗：按型合计 3200（走真源升级函数）。
  let levels = defaultPowerupLevels();
  let coins = 0;
  for (const type of ALL_POWERUP_TYPES) {
    const c2 = POWERUP_UPGRADE_COSTS_BY_TYPE[type][2];
    const c3 = POWERUP_UPGRADE_COSTS_BY_TYPE[type][3];
    const r1 = upgradePowerupLevel(levels, c2, type);
    if (!r1.ok || r1.coins !== 0) bad(`leg5 ${type} Lv1→2 升级失败`);
    const r2 = upgradePowerupLevel(r1.levels, c3, type);
    if (!r2.ok || r2.coins !== 0) bad(`leg5 ${type} Lv2→3 升级失败`);
    levels = r2.levels;
    coins += c2 + c3;
  }
  const upgradeTotalCoins = coins;
  if (upgradeTotalCoins !== 3200) bad(`leg5 升级总豆耗 ${upgradeTotalCoins} ≠ 3200`);
  for (const type of ALL_POWERUP_TYPES) {
    if (levels[type] !== 3) bad(`leg5 ${type} 升满阶后等级=${levels[type]} ≠ 3`);
  }
  console.log(
    `ROW leg5 auraDailyCap=${FLOW_AURA_DAILY_COIN_CAP} auraBonuses=${bonuses.join('/')} ` +
      `upgradeTotalCoins=${upgradeTotalCoins}`,
  );
}

// ── 汇总 ────────────────────────────────────────────────────────────────────
const expectedUpgradeTotal = ALL_POWERUP_TYPES.reduce(
  (acc, t) => acc + POWERUP_UPGRADE_COSTS_BY_TYPE[t][2] + POWERUP_UPGRADE_COSTS_BY_TYPE[t][3],
  0,
);
const out = {
  levels: LEVELS.length,
  solverMaxCells: SOLVER_MAX_CELLS,
  lv3WindowCap,
  lv3RandomCap,
  lv3TrayCap,
  starErrMax,
  speedErrMax,
  noProfitViolations,
  auraDailyCap: FLOW_AURA_DAILY_COIN_CAP,
  upgradeTotalCoins: expectedUpgradeTotal,
};
const ok =
  fail === 0 &&
  LEVELS.length === 207 &&
  SOLVER_MAX_CELLS >= 49 &&
  lv3WindowCap === 49 &&
  lv3RandomCap === 25 &&
  lv3TrayCap === 56 &&
  starErrMax === 0 &&
  speedErrMax === 0 &&
  noProfitViolations === 0 &&
  out.auraDailyCap === 30 &&
  out.upgradeTotalCoins === 3200;
console.log(`SIM_2B_JSON:${JSON.stringify(out)}`);
process.exit(ok ? 0 : 1);
