/**
 * 「匠人订单」207 关全池 Bot 可达性核验（WXG-T-1231 · `production/specs/beads-phase2-artisan-orders/`）。
 * ─────────────────────────────────────────────────────────────────────────────
 * **判定口径 = 生产引擎原语，零复制判定逻辑**：`createBeadsHarness`（生产 `BeadsGame`）
 * + `createBotPolicy('greedy-acb')`（`bot-replay §2.2.3`：0 道具、12 槽不扩容、usePowerups=false）
 * + 生产 `artisanOrderForLevel` / `evaluateArtisanOrder`（`systems/clear-panel.ts`）。
 * 「有效用时」走 **BotDriver 生产步频**（`BOT_STEP_INTERVAL_MS = 450ms`，`bot-replay §2.2.4`
 * 演示/托管同一节拍）：仿真时钟 1:1 推进，通关当刻读 `snapshot.clearElapsed`（生产冻结口径）。
 *
 * 用法（仓内；`.js`→`.ts` 链路经 ts-js-resolve 钩子，判例 `ui-golden-capture`）：
 *   node --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs \
 *     tools/scripts/verify-artisan-orders.mjs [--levels=207] [--json]
 *
 * 输出：逐关 `ROW …` + 末行 `ARTISAN_VERIFY_JSON:{…}`（单测 spawn 断言用，判例
 * `beads-powerup-account.mjs`）；全可达 exit 0，任一不可达 exit 1（`speed-master`
 * 不可达关按 spec §6 Scenario 2 回填 `ARTISAN_SPEED_EXEMPT_UIDS` 后复跑）。
 */
import { createBeadsHarness } from '../../games/beads/tests/helpers.js';
import { LEVELS, levelIdOf } from '../../games/beads/src/config/levels.js';
import { BotDriver } from '../../games/beads/src/bot/driver.js';
import { createBotPolicy } from '../../games/beads/src/bot/registry.js';
import {
  ARTISAN_SPEED_EXEMPT_UIDS,
  artisanOrderForLevel,
  evaluateArtisanOrder,
} from '../../games/beads/src/systems/clear-panel.js';
import { BOT_STEP_INTERVAL_MS } from '../../games/beads/src/config/tuning.js';

const argv = process.argv.slice(2);
const arg = (name, dflt) => {
  const hit = argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : dflt;
};
const LEVEL_COUNT = Number(arg('levels', String(LEVELS.length)));
/** 仿真帧长：`450 = 3 × 150` 精整（bot 步频无取整漂移；`REPLAY_FIXED_DT_MS` 的 1/60 会把 450 步距膨胀到 600）。 */
const DT_MS = 150;

const rows = [];
for (let i = 0; i < LEVEL_COUNT && i < LEVELS.length; i++) {
  const lv = LEVELS[i];
  const uid = levelIdOf(lv);
  const h = createBeadsHarness({ seed: 'artisan-verify', levels: [lv] });
  h.game.goToLevel(0);
  const fillableTotal = h.game.grid.fillableTotal;
  const order = artisanOrderForLevel(uid, lv.time, lv.starTierK, fillableTotal);
  h.game.setAssist('bot');
  const driver = new BotDriver({ policy: createBotPolicy('greedy-acb') });
  let guard = 0;
  while (h.game.phase === 'playing' && guard++ < 100000) {
    h.advance(DT_MS / 1000, DT_MS / 1000);
    if (h.game.phase !== 'playing') break;
    const ev = driver.tick(DT_MS, h.game);
    if (ev === 'stuck' || ev === 'exhausted') break;
  }
  const cleared = h.game.phase === 'level-clear';
  const snap = h.game.snapshot;
  const used = h.game.powerups.usedThisLevel;
  // 判定走生产 `evaluateArtisanOrder`：`prevStars: 3` = 「满星后重玩」语境（可达性只证约束本身）。
  const ctx = {
    mode: 'normal',
    prevStars: 3,
    calmMode: false,
    revived: false,
    powerupsUsed: used.windowRestore + used.randomRestore + used.trayRestore,
    trayExpanded: snap.trayExpanded,
    clearElapsed: snap.clearElapsed,
    maxPlaceCombo: snap.clearMaxCombo,
  };
  const reachable = cleared && evaluateArtisanOrder(order, ctx);
  const row = {
    uid,
    id: lv.id,
    kind: order.kind,
    cleared,
    reachable,
    elapsed: Number(snap.clearElapsed.toFixed(1)),
    maxCombo: snap.clearMaxCombo,
    speedTarget: order.speedTargetSec,
    fillableTotal,
    exemptListed: ARTISAN_SPEED_EXEMPT_UIDS.has(uid),
  };
  rows.push(row);
  console.log(
    `ROW ${uid} kind=${order.kind} cleared=${cleared} reachable=${reachable} ` +
      `elapsed=${row.elapsed}s maxCombo=${row.maxCombo}` +
      (order.speedTargetSec !== undefined ? ` target=${order.speedTargetSec}s` : '') +
      (reachable ? '' : '  ⛔ UNREACHABLE'),
  );
}

const byKind = { 'no-powerup': 0, 'no-expand': 0, 'speed-master': 0, 'combo-flow': 0 };
for (const r of rows) byKind[r.kind] += 1;
const unreachable = rows.filter((r) => !r.reachable);
const unreachableSpeed = unreachable.filter((r) => r.kind === 'speed-master');
const summary = {
  total: rows.length,
  pass: unreachable.length === 0,
  unreachable: unreachable.map((r) => ({ uid: r.uid, kind: r.kind })),
  unreachableSpeedUids: unreachableSpeed.map((r) => r.uid),
  byKind,
  exemptListed: rows.filter((r) => r.exemptListed).map((r) => r.uid),
};
console.log(`ARTISAN_VERIFY_JSON:${JSON.stringify(summary)}`);
if (unreachable.length === 0) {
  console.log(`${rows.length}/${rows.length} PASS (0 unreachable)`);
} else {
  console.log(
    `${rows.length - unreachable.length}/${rows.length} PASS ` +
      `(${unreachable.length} unreachable; speed-master 须回填 ARTISAN_SPEED_EXEMPT_UIDS: ` +
      `${unreachableSpeed.map((r) => r.uid).join(', ') || '—'})`,
  );
  process.exitCode = 1;
}
