#!/usr/bin/env node
/**
 * selftests.mjs —— 装置自测的分档执行器（WXG-T-121 / 缺陷 BD-39 · BD-40）。
 *
 * 为什么要这么一层：仓库里的装置自测（`*-selftest.sh` 与 `--selftest` 模式）**一件都不在**
 * `verify` 的步骤表里，CI 里也是零命中 ⇒ 「守卫自己的测试」腐烂无人见。判例：
 *   · BD-39 —— `kb:selftest` 首跑即 4 FAIL（WXG-T-111 记录）
 *   · 本轮实测 —— `ctx:usage:selftest` 在 `3fa3be4` 与 `e9664da` 都是 **FAIL=63**（同一根因：
 *     桩只拷 `lib/` 里两件，而 `check-context-budget.mjs` 后来 import 了 `lib/memory-index.mjs`）
 *
 * 分档判据 = 实测耗时（2026-09-16 首测；fast 档不断加件，数字只增不减）：
 *   fast  约 6–8s（含一件**非自测**的 `ctx:check`）⇒ 挂进 `verify` 与 CI，代价可接受
 *   heavy 五件 ≈25s               ⇒ 只挂 CI（全挂进 verify 会让本地全量验证慢三倍，反而诱发绕开）
 *   ⛔ **不在此处抄件数与读数**（WXG-T-416）：抄了必漂（曾写「七件」而实为十一件、写「11/11」而实为十二件）。
 *      要当前真值就现场跑：`--list` 看件、`--tier=<x>` 看逐项耗时。
 *
 * 为什么 fast 档里混了一条**非自测**的 `ctx:check`（BD-40）：它与 BD-39 同属「有门、但本地 verify
 * 不跑」这一族，实测只 0.51s。把它并入 fast 档 ⇒ 将来 `verify` 只需往 `STEPS` 加 `selftest:fast`
 * **一项**，两条缺陷的本地半边一起闭合，不必再为 BD-40 单开一次改动。
 *
 * 三条硬规矩（都是判例换来的）：
 *   1. **逐项执行、永不短路**（K-036：短路后的 ✅ 不构成证据），末尾按汇总定退出码。
 *   2. 打 `STATUS: OK|SKIP|FAIL` 机读行 —— 这样 `verify-all.mjs` 只需往 `STEPS` 加一项
 *      `selftest:fast` 即可接入，不必知道档位里有哪些件。
 *   3. **完整性守卫**（四类线索，缺一类就有漏网）：
 *      · `tools/scripts/*-selftest.sh` 文件名；
 *      · `package.json` 里 `*:selftest` 入口名；
 *      · 脚本内的 `--selftest` 模式（WXG-T-416）：前两类看不见它，`check-secrets.mjs` 的
 *        18 条腿因此数年零执行（判例 K-181）。
 *      · **`verify` 步骤表 ⇔ `docs/agent/commands.md` 命令表**（WXG-T-1316 后续批）：步骤名从
 *        `verify-all.mjs --list` 现场取（⛔ 不在本文件复制一份 STEPS，否则对账的是副本），命令表
 *        里没有对应行的门禁项 ⇒ 红。动因同判例 K-264 那一族「协议写在文档、机械面无人守」：上一笔
 *        往 `STEPS` 加 `kb:check` 全靠人记得同步补文档一行，而实测本表竟有 15 项门禁零登记。
 *      任一未入档 ⇒ 当场报红（防「下一件装置自测又漏挂」）；确实挂不上的须写进 `AWAITING`
 *      （入口名）或 `AWAITING_SCRIPTS`（脚本名）并给理由，由它降为 SKIP（**SKIP 不是通过，
 *      是没测** —— BD-18 口径），`--strict` 下判失败。
 *
 * 用法：node tools/scripts/selftests.mjs [--tier=fast|heavy|all] [--strict] [--list]
 *       pnpm run selftest:fast ｜ pnpm run selftest:heavy
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const S = 'tools/scripts';
/** 档位项的脚本路径（node 可能带前置参数，如 `--experimental-transform-types`）。 */
const scriptTargetOf = (item) => item.argv.find((a) => !a.startsWith('-') && /\.(mjs|cjs|js|sh)$/.test(a)) ?? item.argv[1];

/** 档位表：pnpm 入口名 → 直接执行的 argv（走 node/bash 而非 `pnpm run`，省 11 次 pnpm 启动）。 */
export const TIERS = {
    fast: [
        // 直接 `node` 执行而非 `pnpm run`：CI 的 ctx job 已记「node_modules 缺失时 pnpm 以
        // 『did you mean to install?』拒绝执行并 exit 1」⇒ 档位项一律绕开包管理器。
        { script: 'ctx:check', argv: ['node', `${S}/check-context-budget.mjs`] },
        // WXG-T-185 P2 Task 4：sync 装配守卫负例（kind/pack/重复引用/孤儿/order/plate cells/尺寸/cellPos）+ 合法 plate 正例。
        { script: 'levels:sync:selftest', argv: ['node', `${S}/sync-levels-data-selftest.mjs`] },
        // WXG-T-293：第二跳速查表（hot-files）的控量与 D3 断言自测——正例（截断不算断链）+
        // 反例必红（行号说谎 / ROUTES 引用锚点被削 / 无退路声明 / 巨族孤锚）。
        // 它 import 的就是 `lib/context-index.mjs`（与门禁同一份逻辑），故紧跟 ctx:check。
        { script: 'ctx:hotfiles:selftest', argv: ['node', `${S}/context-hotfiles-selftest.mjs`] },
        // WXG-T-1160：索引器 git 权威源排除 .gitignore 目录的装置自测（S1–S7，tmp 合成 git 仓，
        // 零污染）——防「走盘链又把编辑器本地扩展 README 固化进 ctx/index.json」复发（K-058）。
        { script: 'ctx:ignore:selftest', argv: ['node', `${S}/context-ignore-selftest.mjs`] },
        { script: 'check:size:selftest', argv: ['node', `${S}/check-bundle-size.mjs`, '--selftest'] },
        // WXG-T-415：`check-secrets.mjs --selftest` 自 WXG-T-047 起就存在，但**既无
        // package.json 入口、也不在档位里** ⇒ 18 条腿从未在 CI 跑过（完整性守卫只枚举
        // `*:selftest` 入口与 `*-selftest.sh`，看不见裸 `--selftest` 模式，判例 K-181）。
        { script: 'check:secrets:selftest', argv: ['node', `${S}/check-secrets.mjs`, '--selftest'] },
        // WXG-T-416：第三类线索（裸 `--selftest`）报出的两件 —— 它们的自测一直存在却从没在
        // verify/CI 跑过（判例 K-181）。两件都是 6/6、各约 0.1s，挂 fast 档不增负担。
        { script: 'check:plugins:selftest', argv: ['node', `${S}/check-plugin-anchor.mjs`, '--selftest'] },
        { script: 'mcp:build:selftest', argv: ['node', `${S}/build-mcp-configs.mjs`, '--selftest'] },
        { script: 'memory:split:selftest', argv: ['bash', `${S}/split-memory-detail-selftest.sh`] },
        { script: 'memory:distill:selftest', argv: ['bash', `${S}/distill-memory-selftest.sh`] },
        { script: 'knowledge:split:selftest', argv: ['bash', `${S}/split-knowledge-lessons-selftest.sh`] },
        { script: 'tasks:archive:selftest', argv: ['bash', `${S}/archive-tasks-selftest.sh`] },
        { script: 'verify:selftest', argv: ['bash', `${S}/verify-all-selftest.sh`] },
        // WXG-T-160：原在 AWAITING（理由「被测脚本未入库」）已随 WXG-T-110 失效 ⇒ 并入 fast 档。
        { script: 'check:host-tests:selftest', argv: ['node', `${S}/check-host-behavior-tests.mjs`, '--selftest'] },
        // WXG-T-319：§20 UI 架构五条守则的负样本自测（每条规则必须咬得住）。
        { script: 'check:arch:selftest', argv: ['node', `${S}/check-architecture.mjs`, '--selftest'] },
        // WXG-T-375：金样本复取器的可复现锚守卫负样本（缺 WXG298_SOURCE_REV / rev ≠ HEAD
        // 必须拒写，且夹具字节不变）——让「capturedFrom 必须是真 HEAD」由门守而非人守。
        { script: 'ui-golden:capture:selftest', argv: ['bash', `${S}/ui-golden-capture-selftest.sh`] },
        // WXG-T-1145 收尾批：「先登记后重抓」机械门的合成自测（仅比 sha / 仅新增帧 / 三种登记行字形
        // 与两类不应误匹的反例）——纯内存合成、不碰 git，故进 fast 档。
        { script: 'check:golden-reg:selftest', argv: ['node', `${S}/check-golden-registration.mjs`, '--selftest'] },
        // WXG-T-456：三方对账门的合成语料自测（改代码值 / 改文档值 / 数组少一档必红，
        // 加粗与单位扰动 / 史证行 / 版本日志行不得误报）——合成语料为主、只读不写，故可进 fast 档。
        { script: 'check:frozen-values:selftest', argv: ['node', `${S}/check-frozen-values.mjs`, '--selftest'] },
        // ADR-0040：L0 冻结契约纯度与锁检验门禁自测。
        { script: 'check:contracts:selftest', argv: ['node', `${S}/check-core-contracts.mjs`, '--selftest'] },
        // 2026-12-24：纹理 / mask 登记对账门的 11 条内存变异自测（需前置 node 类型变换参数）。
        { script: 'check:texture-parity:selftest', argv: [
            'node', '--experimental-transform-types', '--import=./tools/scripts/lib/ts-js-resolve.mjs',
            `${S}/check-texture-parity.mjs`, '--selftest',
        ] },
    ],
    heavy: [
        { script: 'ci:review:selftest', argv: ['bash', `${S}/ci-pr-review-selftest.sh`] },
        { script: 'check:es5spread:selftest', argv: ['bash', `${S}/check-es5-spread-selftest.sh`] },
        { script: 'ctx:usage:selftest', argv: ['bash', `${S}/context-usage-selftest.sh`] },
        { script: 'ctx:selftest', argv: ['bash', `${S}/worktree-authoritative-selftest.sh`] },
        { script: 'kb:selftest', argv: ['bash', `${S}/knowledge-selftest.sh`] },
    ],
};

/**
 * 已知但**本轮不能入档**的装置自测：理由必须写在这里，否则就是第二个「腐烂无人见」。
 * 值为理由串；条目由守卫识别为 SKIP（不判绿）。
 */
/**
 * 已知但**本轮不能入档**的装置自测：理由必须写在这里，否则就是第二个「腐烂无人见」。
 * 值为理由串；条目由守卫识别为 SKIP（不判绿）。
 * 当前为空 —— 原 `check:host-tests:selftest`（理由：被测脚本未入库）已随 WXG-T-110 收口
 * （脚本已入库、`--selftest` 9/9 绿）于 WXG-T-160 并入 fast 档；机制保留给下一件挂不上的。
 */
const AWAITING = {};

/**
 * 第三类线索的豁免表（WXG-T-416）：键 = `tools/scripts/` 下的**脚本文件名**，值 = 理由。
 * 当前为空 —— 两件裸 `--selftest`（`build-mcp-configs.mjs` / `check-plugin-anchor.mjs`）
 * 已在本批挂上 fast 档。这里的条目会被计为 SKIP（不判绿）。
 */
const AWAITING_SCRIPTS = {};

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const tierArg = (args.find((a) => a.startsWith('--tier=')) ?? '').slice(7);
if (!['fast', 'heavy', 'all', ''].includes(tierArg)) {
    console.error(`❌ --tier 只能是 fast|heavy|all，收到「${tierArg}」`);
    process.exit(2);
}
const STRICT = flag('strict');
const tier = tierArg || 'all';

if (flag('list')) {
    for (const t of ['fast', 'heavy']) {
        console.log(`${t}:`);
        for (const i of TIERS[t]) console.log(`  ${i.script}`);
    }
    console.log('awaiting（未入档，理由见源码 AWAITING）:');
    for (const k of Object.keys(AWAITING)) console.log(`  ${k}`);
    for (const k of Object.keys(AWAITING_SCRIPTS)) console.log(`  ${k}`);
    process.exit(0);
}

/* ── 完整性守卫：磁盘上/入口表里的装置自测，必须要么入档、要么在 AWAITING ───── */
function guardCoverage() {
    const declared = new Set([...TIERS.fast, ...TIERS.heavy].map((i) => i.script));
    const problems = [];
    const shOnDisk = readdirSync(join(ROOT, S)).filter((f) => f.endsWith('-selftest.sh')).sort();
    const byTarget = new Map(
        [...TIERS.fast, ...TIERS.heavy].filter((i) => i.argv[0] === 'bash').map((i) => [i.argv[1].split('/').pop(), i.script]),
    );
    for (const f of shOnDisk) {
        if (!byTarget.has(f)) problems.push(`${S}/${f} 未入任何档位（既不在 TIERS，也没有 bash 目标）`);
    }
    const scripts = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts;
    for (const key of Object.keys(scripts)) {
        if (!key.endsWith(':selftest')) continue;
        if (declared.has(key) || key in AWAITING) continue;
        problems.push(`package.json 入口 ${key} 未入档 ⇒ 请加进 TIERS 或写明 AWAITING 理由`);
    }
    const orphanDeclared = [...declared].filter((k) => !(k in scripts));
    for (const k of orphanDeclared) problems.push(`档位项 ${k} 在 package.json 里不存在（改名脱钩）`);

    // 第三类线索（WXG-T-416 / 判例 K-181）：脚本内的 `--selftest` 模式。前两类只认入口名与
    // `*-selftest.sh` 文件名，看不见裸 `--selftest` ⇒ 自测可以数年零执行而无人知。
    // 覆盖判据（机械，不靠命名约定外的推理）：某档位项的 argv 目标就是该脚本，
    // 或按规定命名的包装器 `<脚本名去后缀>-selftest.sh` 在档位里。
    const argvBases = new Set([...TIERS.fast, ...TIERS.heavy].map((i) => (scriptTargetOf(i) ?? '').split('/').pop()));
    for (const f of readdirSync(join(ROOT, S)).filter((n) => n.endsWith('.mjs')).sort()) {
        const src = readFileSync(join(ROOT, S, f), 'utf8');
        if (!/includes\(['"]--selftest['"]\)/.test(src)) continue;
        if (argvBases.has(f) || argvBases.has(`${f.replace(/\.mjs$/, '')}-selftest.sh`)) continue;
        if (f in AWAITING_SCRIPTS) continue;
        problems.push(`${S}/${f} 自带 --selftest 模式但未入任何档位（也没挂 <名>-selftest.sh 包装器）`);
    }
    return problems;
}

/**
 * 第四类线索（WXG-T-1316 后续批）：`verify` 步骤表 ⇔ `docs/agent/commands.md` 命令表。
 * 成员开工前读的是命令表，不是 `STEPS` 源码；一扇只在源码里存在的门等于没被登记（同 K-264
 * 那一族）。步骤名靠 `verify-all.mjs --list` 现场取，避免本脚本养一份副本 STEPS。
 * 口径：只认**表格行首格**（正文里的提及不算登记），内收 `pnpm run <名>` 与同行并列的
 * 裸 `` `<名:…>` ``（现有体例如 `\`pnpm run harness:build\` / `harness:smoke\`）。捕获类**含大写**，
 * 否则 `check:assetsX` 会被截成 `check:assets` 而「误当已登记」（变异自测撞出来的）。
 */
function guardDocCoverage() {
    const proc = spawnSync('node', [`${S}/verify-all.mjs`, '--list'], { cwd: ROOT, encoding: 'utf8' });
    if ((proc.status ?? -1) !== 0) {
        return ['`verify-all.mjs --list` 未能取到步骤表 ⇒ 命令表无法对账'];
    }
    const steps = (proc.stdout ?? '').trim().split('\n').filter(Boolean);
    const documented = new Set();
    const doc = readFileSync(join(ROOT, 'docs/agent/commands.md'), 'utf8');
    for (const line of doc.split('\n')) {
        const cell = line.match(/^\|\s*([^|]+?)\s*\|/);
        if (!cell) continue;
        for (const m of cell[1].matchAll(/pnpm run ([A-Za-z0-9:_-]+)/g)) documented.add(m[1]);
        for (const m of cell[1].matchAll(/`([A-Za-z0-9]+:[A-Za-z0-9:_-]+)`/g)) documented.add(m[1]);
    }
    return steps
        .filter((s) => !documented.has(s))
        .map((s) => `${s} 在 verify 步骤表里，但 commands.md 无对应命令行 ⇒ 补一行 | \`pnpm run ${s}\` | … |`);
}

/**
 * 本地覆盖缺口提示（不判红）：`verify` 的步骤表里还没有 `selftest:fast` 时，BD-39 的
 * 「本地半边」就未闭合 —— 挂不上多半是因为该文件正被别的单在飞改动，故**每次运行都点名**，
 * 免得又变成一件「只有 CI 跑、本地腐烂无人见」的事。
 */
function noteVerifyCoverage() {
    const stepsSrc = readFileSync(join(ROOT, S, 'verify-all.mjs'), 'utf8');
    if (!/selftest:fast/.test(stepsSrc)) {
        console.log('  ⚠️ verify 步骤表尚未含 selftest:fast ⇒ BD-39 / BD-40 的本地半边未闭合（CI 侧已覆盖）');
    }
}

function run(items, label) {
    const rows = [];
    for (const item of items) {
        const target = scriptTargetOf(item);
        if (!existsSync(join(ROOT, target))) {
            rows.push({ name: item.script, status: 'FAIL', secs: 0, note: `被测脚本 ${target} 不存在` });
            console.log(`  ❌ ${item.script} —— 被测脚本 ${target} 不存在（入口指向未入库文件）`);
            continue;
        }
        const t0 = Date.now();
        const proc = spawnSync(item.argv[0], item.argv.slice(1), { cwd: ROOT, encoding: 'utf8' });
        const secs = (Date.now() - t0) / 1000;
        const out = `${proc.stdout ?? ''}${proc.stderr ?? ''}`;
        const m = out.match(/(?:结果[:：]\s*)?PASS=(\d+)\s+FAIL=(\d+)/);
        const rc = proc.status ?? -1;
        const status = rc === 0 ? 'PASS' : 'FAIL';
        const note = m ? `断言 ${m[1]}/${Number(m[1]) + Number(m[2])}` : `exit ${rc}`;
        rows.push({ name: item.script, status, secs, note });
        console.log(`  ${status === 'PASS' ? '✅' : '❌'} ${item.script.padEnd(28)} ${secs.toFixed(1)}s  ${note}`);
    }
    return { label, rows };
}

console.log(`selftests —— 档位=${tier}${STRICT ? ' strict' : ''}（逐项执行，不短路）`);

const groups = [];
for (const t of ['fast', 'heavy']) {
    if (tier === 'all' || tier === t) groups.push(run(TIERS[t], t));
}
const skipped = Object.keys(AWAITING).length;

let fail = 0;
let pass = 0;
for (const g of groups) {
    for (const r of g.rows) (r.status === 'PASS' ? (pass += 1) : (fail += 1));
}
const total = pass + fail;
console.log('────────────────────────────────────────────────────────────');
console.log(`装置自测汇总：PASS ${pass} ｜ FAIL ${fail} ｜ 共 ${total} 件` +
    ` ｜ 档位未覆盖（SKIP，不是通过）${skipped} 件：${Object.keys(AWAITING).join('、') || '—'}`);

noteVerifyCoverage();
const problems = [...guardCoverage(), ...guardDocCoverage()];
for (const p of problems) console.log(`  ❌ 完整性守卫：${p}`);
if (problems.length > 0) fail += 1;

if (fail > 0) {
    console.log('STATUS: FAIL');
    process.exit(1);
}
if (STRICT && skipped > 0) {
    console.log(`STATUS: FAIL —— --strict 下「档位未覆盖」判失败（${Object.keys(AWAITING).join('、')}）`);
    process.exit(1);
}
console.log('STATUS: OK');
process.exit(0);
