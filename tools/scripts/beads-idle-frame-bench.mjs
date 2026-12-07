#!/usr/bin/env node
/**
 * beads-idle-frame-bench.mjs — arch-review TODO-16 **菜单静止帧 build+hash 成本量化**。
 *
 * 问题（`production/plans/2026-10-26-arch-review-weapp-framework-and-beads.md` §TODO-16）：
 *   框架 dirtyGate（`app.ts` `_render`）只省 **draw 重放**；`buildRenderModel` +
 *   `signature()`（hash）每帧仍全量跑。若菜单静止时这两段成本可观，才值得给
 *   `Game` 加可选 `wantsFrame()` 门跳过整帧构建；否则挂起。
 *
 * 口径：
 *   · 夹具 = `BeadsShell` 菜单态（gallery 测试同款 rig：NodePlatform + 默认 save/meta）；
 *   · 时钟 = `platform.now()` 真实推进 ⇒ 走马灯/呼吸动画按生产节奏跑；
 *   · 每帧 = `shell.update(1/60)` → `builder.begin/buildRenderModel/end/signature`，
 *     与框架 `_fixedUpdate`+`_render` 的建模腿一致（draw 由脏帧门拦，不在本测范围）；
 *   · 同时统计 signature 变化率 ⇒ 复现/证伪「≈146/150 帧跳绘」前提。
 *
 * 用法：
 *   node --experimental-transform-types \
 *        --import=./tools/scripts/lib/ts-js-resolve.mjs \
 *        tools/scripts/beads-idle-frame-bench.mjs [--warmup=60] [--frames=600] [--json]
 */
import {
    EventBus,
    InputManager,
    AudioScheduler,
    NullAudioBackend,
    NullAssetProvider,
    RenderModelBuilder,
    Viewport,
    createRng,
} from '../../packages/framework/src/index.js';
import { NodePlatform } from '../../packages/framework/src/platform/node.js';
import { BeadsShell } from '../../games/beads/src/game/beads-shell.js';
import { defaultBeadsSave } from '../../games/beads/src/game/save-schema.js';
import { defaultBeadsMeta } from '../../games/beads/src/game/meta-save-schema.js';

const arg = (k, d) => {
    const hit = process.argv.find((a) => a.startsWith(`--${k}=`));
    return hit ? Number(hit.split('=')[1]) : d;
};
const AS_JSON = process.argv.includes('--json');
const WARMUP = arg('warmup', 60);
const FRAMES = arg('frames', 600);
const STEP = 1 / 60;

const SAVE = 'bench.idle.save';
const META = 'bench.idle.meta';

const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
const storage = platform.createStorage();
storage.set(SAVE, JSON.stringify(defaultBeadsSave()));
storage.set(META, JSON.stringify(defaultBeadsMeta()));

const shell = new BeadsShell({
    clock: () => platform.now(),
    initialScreen: 'menu',
    metaKey: META,
    play: { saveKey: SAVE },
});
shell.init({
    events: new EventBus(),
    input: new InputManager(),
    storage,
    audio: new AudioScheduler(new NullAudioBackend()),
    rng: createRng('idle-bench'),
    viewport: new Viewport(750, 1334),
    assets: new NullAssetProvider(),
    platform: platform.info,
    rewardedAd: platform.createRewardedAdProvider(),
});

const builder = new RenderModelBuilder();
const updateMs = [];
const buildMs = [];
const hashMs = [];
let sigChanges = 0;
let lastSig = null;
let lastCmds = 0;
const nowNs = () => Number(process.hrtime.bigint()) / 1e6;

function oneFrame() {
    const t0 = nowNs();
    shell.update(STEP);
    const t1 = nowNs();
    builder.begin();
    shell.buildRenderModel(builder);
    const model = builder.end();
    const t2 = nowNs();
    const sig = builder.signature();
    const t3 = nowNs();
    lastCmds = model.commands.length;
    if (lastSig !== null && sig !== lastSig) sigChanges += 1;
    lastSig = sig;
    updateMs.push(t1 - t0);
    buildMs.push(t2 - t1);
    hashMs.push(t3 - t2);
}

for (let i = 0; i < WARMUP; i++) oneFrame();
for (let i = 0; i < FRAMES; i++) oneFrame();

const stats = (arr) => {
    const s = [...arr].sort((a, b) => a - b);
    const mean = s.reduce((x, y) => x + y, 0) / s.length;
    return { mean: +mean.toFixed(3), p50: s[s.length >> 1], p95: s[Math.floor(s.length * 0.95)], max: s[s.length - 1] };
};
const u = stats(updateMs);
const b = stats(buildMs);
const h = stats(hashMs);
// 静止帧可省 = build+hash（wantsFrame 门跳过建模）；按「sig 未变化帧占比」折算。
const stableRatio = (FRAMES - sigChanges) / FRAMES;
const idleSaveMean = (b.mean + h.mean) * stableRatio;

if (AS_JSON) {
    console.log(JSON.stringify({ warmup: WARMUP, frames: FRAMES, commands: lastCmds, update: u, build: b, hash: h, sigChanges, stableRatio: +stableRatio.toFixed(4), idleSaveMeanMs: +idleSaveMean.toFixed(3) }));
} else {
    console.log(`菜单静止帧量化（warmup=${WARMUP}, frames=${FRAMES}，时钟真实推进，hrtime 采样）`);
    console.log(`  菜单模型命令数 ${lastCmds}`);
    console.log(`  update      mean=${u.mean}ms p50=${u.p50} p95=${u.p95} max=${u.max}`);
    console.log(`  buildModel  mean=${b.mean}ms p50=${b.p50} p95=${b.p95} max=${b.max}`);
    console.log(`  signature   mean=${h.mean}ms p50=${h.p50} p95=${h.p95} max=${h.max}`);
    console.log(`  sig 变化帧 ${sigChanges}/${FRAMES}（静止占比 ${(stableRatio * 100).toFixed(1)}%）`);
    console.log(`  wantsFrame 均值可省 ≈${idleSaveMean.toFixed(3)}ms/帧（静止帧跳过 build+hash）`);
}
