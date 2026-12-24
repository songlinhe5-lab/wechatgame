/**
 * texture-parity-runtime.mjs — `check:texture-parity` 的运行期 blit 采集腿。
 *
 * 用与真机/Cocos 一致的「位图腿 + 珠面 tint 腿」开启态驱动真实 `createBeadsShell`
 * 跑完 13 个 UI 金样本态，收集每帧实际发出的 `blit.textureId`（含 `__vN` / `__tile` 派生 mask id），
 * 以 JSON 打到 stdout 供 `check-texture-parity.mjs` 与两端登记表对账。
 *
 * 跑法（仓根）：
 *   node --experimental-transform-types \
 *        --import=./tools/scripts/lib/ts-js-resolve.mjs \
 *        tools/scripts/lib/texture-parity-runtime.mjs
 */
import { setMenuBitmapResolver } from '../../../games/beads/src/view/bitmap-ready.ts';
import { setBeadTintRuntime, createWhitelistBeadTintRuntime } from '../../../games/beads/src/view/bead-render.ts';
import { runAllUiGoldenStates } from '../../../games/beads/tests/ui-golden-scenes.ts';
import { requiredTintMaskIds, extraStyleTintMaskIds } from '../../../games/beads/src/view/bead-tint-mask.ts';

setMenuBitmapResolver(() => true);
setBeadTintRuntime(createWhitelistBeadTintRuntime((id) => id));

const byState = {};
const all = new Set();
for (const { record, flow } of runAllUiGoldenStates()) {
  const ids = new Set();
  for (const line of flow) {
    if (!line.includes('"kind":"blit"')) continue;
    const cmd = JSON.parse(line);
    if (cmd.kind === 'blit' && typeof cmd.textureId === 'string') {
      ids.add(cmd.textureId);
      all.add(cmd.textureId);
    }
  }
  byState[record.id] = [...ids].sort();
}
console.log(JSON.stringify({
  states: Object.keys(byState).length,
  blitCommands: [...all].sort(),
  maskIds: [...requiredTintMaskIds(), ...extraStyleTintMaskIds()].sort(),
  byState,
}));
