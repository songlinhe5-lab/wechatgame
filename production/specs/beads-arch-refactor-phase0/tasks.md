# Tasks: 《千面拼豆》架构重构 Phase 0（全仓上下文审计、性能基线与拆单定案）

> 关联 Spec：[spec.md](./spec.md) ｜ Task ID：`WXG-T-1368`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-arch-refactor-phase0/`（WXG-T-1368）：
1. 完整阅读 `production/specs/beads-arch-refactor-phase0/{spec,tasks,checklist}.md` 及 `spec.md` 列出的权威来源（`production/plans/2026-12-21-beads-architecture-refactor-plan.md` v2.0 与 `K-045/046/172/181/183/184/189/218/224/243/266`）。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先修复再继续未完任务。
3. 严守 `spec.md §4` 硬白名单与 D1–D4=A：本单**零触碰** `games/beads/src/**`、`games/beads/tests/**`、`packages/framework/**`、`package.json`、`.ignore`、`.cursorignore`、`check-architecture.mjs`、`selftests.mjs`、`ctx/**`、`AGENTS.md` 及并发脏件（K-045）。发现任何业务 bug/漂移只记录进报告 §8，禁止顺手修。
4. 按依赖顺序完成 Task 1–5，每项跑通对应验证命令后再勾选 `[x]`；收尾确认 `estimateTokens(beads-refactor-baseline.md) <= 14500`、`git diff --name-only -- games/beads/src packages/framework` 为空，跑通 `pnpm run verify`，回填 `checklist.md §4` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 实现只读全仓分析与 `code-map` 原型脚本
  - [x] SubTask 1.1: 新建 `tools/scripts/analyze-beads-arch.mjs`
    - **目标文件**：`tools/scripts/analyze-beads-arch.mjs`
    - **具体改法**：按 `spec.md §3.1` 导出 `analyzeBeadsSources`、`extractTsSymbolsAndRegions`、`formatCodeMapMarkdown`、`formatBaselineSummaryMarkdown`；复用仓内 `typescript` Compiler API 与 `tools/scripts/lib/context-tokens.mjs::estimateTokens`；实现 `--json`、`--code-map`、`--commits=<N>`、`--src-dir=<path>`；`execFileSync` 显式 `maxBuffer: 16 * 1024 * 1024`（K-218）；不写磁盘文件、不提供 `--selftest` 标志（避 K-181/K-189）；严格实现 Token Bomb、同级切片互引与非法参数校验。
    - **验证命令**：`node tools/scripts/analyze-beads-arch.mjs --json > /tmp/beads-arch-report.json && node tools/scripts/analyze-beads-arch.mjs --code-map | head -n 40`

- [x] Task 2: 为分析脚本补齐 `node:test` 单元测试
  - [x] SubTask 2.1: 新建 `tools/scripts/analyze-beads-arch.test.mjs`
    - **目标文件**：`tools/scripts/analyze-beads-arch.test.mjs`
    - **具体改法**：使用临时夹具目录测试：① 正常提取顶层导出符号起止行号、`>100` 行函数与 `// #region` 区间；② 阳性检出 `cycles`（A→B→A）、`siblingSliceEdges`（同级 runtime 互引放行 `import type`）、`tokenBombs`（低行高 tok 炸弹）、`generatedPayloadDirectImports`；③ 边界空目录/0 符号 `.ts` 不抛错；④ `--commits=0` 与不存在 `--src-dir` 均非零退出。
    - **验证命令**：`node --test tools/scripts/analyze-beads-arch.test.mjs`

- [x] Task 3: 实现并运行 Node 端细分性能基线采样
  - [x] SubTask 3.1: 新建 `tools/scripts/bench-beads-phase0.mjs` 并实跑两组基准
    - **目标文件**：`tools/scripts/bench-beads-phase0.mjs`
    - **具体改法**：参照 `beads-ux03-bench.mjs`（不修改它），在 `L00016`（32×32）与 `L00029`（48×48）下用 `createRng(seed)`（禁 `Math.random`）分别采样稳态等待帧 `update`/`snapshot`、缩放平移 `refreshNavigation` 帧、以及高频操作序列的 `p50/p95/max`（ms）与堆变化，支持 `--json`，显式标注 `[N]`。
    - **验证命令**：`node --expose-gc --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs tools/scripts/bench-beads-phase0.mjs --json && pnpm run bench:beads:ux03 -- --json`

- [x] Task 4: 线索核验、脆性测试扫描与基线拆单报告落盘
  - [x] SubTask 4.1: 核验 `spec.md §3.3` 要求的既有线索与源码正则型单测
    - **目标文件**：仅只读检索 `games/beads/src/**` 与 `games/beads/tests/**`
    - **具体改法**：逐条对照 v2.0 `§1.4` 线索核实最新 HEAD 现状与行号（确认存在 / 已修复 / 另有新位置 / 误判）；扫描 `games/beads/tests/` 所有通过 `readFileSync` 对源码做文本/正则匹配的脆弱单测（含 `snapshot-shards.test.ts`）。
    - **验证命令**：`rg -n "readFileSync" games/beads/tests/`
  - [x] SubTask 4.2: 落盘 `production/plans/beads-refactor-baseline.md`（8 节完备，控量 `<= 14500` tok）
    - **目标文件**：`production/plans/beads-refactor-baseline.md`
    - **具体改法**：汇入 Task 1/3/4.1 全部实测数字（严禁手编估算），完整写出 `§1–§8`（含 Top 25 双维棘轮表、近 10 笔工作集与共变簇 Top 15、直引点全集、线索核验表、脆性测试表、`[N]` 性能表 + `[R]` 留白、`code-map` 体积与 Wave A 落盘建议、Wave A–E 正式拆单提案表）。
    - **验证命令**：`node --input-type=module -e "import { readFileSync } from 'node:fs'; import { estimateTokens } from './tools/scripts/lib/context-tokens.mjs'; const t = estimateTokens(readFileSync('production/plans/beads-refactor-baseline.md','utf8')); console.log({ tok: t, cap: 16000, target: 14500 }); if (t > 14500) process.exit(1);"`

- [x] Task 5: 全量门禁自验与交付回填
  - [x] SubTask 5.1: 核验白名单零越界、跑通全仓门禁并回填 `checklist.md §4`
    - **目标文件**：`production/specs/beads-arch-refactor-phase0/checklist.md`、`tasks.md`
    - **具体改法**：确认 `git diff --name-only -- games/beads/src packages/framework` 为空；跑全套门禁并逐行填入 `checklist.md §4`。
    - **验证命令**：`node --test tools/scripts/analyze-beads-arch.test.mjs && pnpm run check:arch && pnpm run check:links && pnpm run check:tasks && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 4 depends on Task 1, Task 3
- Task 5 depends on Task 2, Task 4

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [x] `T-Fix-01` **[P1]** `production/plans/beads-refactor-baseline.md:115` & `§8` — `control-map.ts::hitUi` 门控与参量漂移被误判为「已修复（对齐）」，且导致 `§8` 漏列对应 `bugfix` 子单
  - **目标文件**：`production/plans/beads-refactor-baseline.md`
  - **修改要求**：
    1. 将 `§4` 该行判定更正为「**确认存在（两处漂移均未修）**」，并精确记录源码行号实证：① `control-map.ts:124` 裸调 `hitLocateHintButton(x, y)` 缺失 `this._host.showLocateHint` 门控（对比 `hud-router.ts:80`）；② `control-map.ts:136` 调 `panel.hitTest(x, y, this._host.mode)` 缺失第 4 参 `assistAdUsable`（对比 `panel-router.ts:163`）。
    2. 在 `§8` Wave B 新增独立 `bugfix` 子单（精确白名单含 `control-map.ts` + 对应宿主接线 `beads-game.ts` + 单测），并在文末「Phase 0 发现但未修的缺陷/漂移登记」补录该项。
  - **验证命令**：`rg -n "showLocateHint|panel\.hitTest" games/beads/src/game/beads-game/control-map.ts games/beads/src/game/beads-game/hud-router.ts games/beads/src/game/beads-game/panel-router.ts`

- [x] `T-Fix-02` **[P1]** `tools/scripts/analyze-beads-arch.mjs:541` & `production/plans/beads-refactor-baseline.md:13` — `over500Tokens` 字段名与 `> 5000` 过滤条件自相矛盾，导致报告误写成 `` `>500tok` 51 件 ``
  - **目标文件**：`tools/scripts/analyze-beads-arch.mjs`、`tools/scripts/analyze-beads-arch.test.mjs`、`production/plans/beads-refactor-baseline.md`
  - **修改要求**：
    1. 将 `analyze-beads-arch.mjs:541` 的 `over500Tokens` 更名为 `over5000Tokens`（保持过滤条件 `f.estTokens > 5000`），并在 `analyze-beads-arch.test.mjs` 补断言校验 `summary.over5000Tokens` 精确计数。
    2. 将 `beads-refactor-baseline.md:13` 的 `` `>500tok` 51 件 `` 更正为 `` `>5000tok` 51 件 ``。
  - **验证命令**：`node --test tools/scripts/analyze-beads-arch.test.mjs && node tools/scripts/analyze-beads-arch.mjs --json | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); if (typeof d.summary.over5000Tokens !== 'number' || 'over500Tokens' in d.summary) process.exit(1); console.log('over5000Tokens=', d.summary.over5000Tokens);"`

- [x] `T-Fix-03` **[P1]** `production/plans/beads-refactor-baseline.md:174-191` — `§8` Wave A–E 正式拆单提案表遗漏 `game/state.ts` 必拆域、存在 R-5 目标混装/白名单漏宿主及无效测试命令
  - **目标文件**：`production/plans/beads-refactor-baseline.md`
  - **修改要求**：
    1. 在 Wave B 补齐 `game/state.ts`（1,314 行 / 16.6k tok / fan-in 26 / 共变簇 #1）按 `snapshot-shards.ts` 五分片拆分的独立 `pure-refactor` 子单（对齐 v2.0 规划 §2.2 支柱 A 与 §5 Wave B）。
    2. 对齐 A2 白名单与双收益口径：若 A2 白名单仅含 5 个 runtime 文件，收益须如实写为「runtime 直引 9→≤3」，并将 12 处 `type-only` 迁移至薄契约文件另列子单或补全精确白名单（不得白名单只含 5 文件却宣称 21→≤3）。
    3. 严守 R-5 单一目标与白名单闭环：将 B2 拆分为纯分配优化（`perf`）与 Host 写口收口（`pure-refactor`，白名单必须包含宿主 `game/beads-game.ts`），并将 B4 拆分为解环器迁出（`pure-refactor`）与定长池改造（`perf`）或归入 Wave D。
    4. 将 `§8` 中全部 `pnpm -r run test -- beads` / `pnpm -r run test -- config` 替换为本仓有效定向命令 `pnpm --filter @wxgame/beads exec vitest run tests/<对应测试>.test.ts`。
  - **验证命令**：`node --input-type=module -e "import { readFileSync } from 'node:fs'; import { estimateTokens } from './tools/scripts/lib/context-tokens.mjs'; const s = readFileSync('production/plans/beads-refactor-baseline.md','utf8'); const t = estimateTokens(s); if (t > 14500 || s.includes('pnpm -r run test -- ')) process.exit(1); console.log({ tok: t, ok: true });"`

- [x] `T-Fix-04` **[P2]** `production/plans/beads-refactor-baseline.md:97-101,118,167` — 修正两处实证笔误并补充同级互引分层说明
  - **目标文件**：`production/plans/beads-refactor-baseline.md`
  - **修改要求**：
    1. L118 将 `board-tap-router.ts` 直写 `boardSelected` 的行号 `L276/L332` 更正为实测行号 `L257/L317/L324`（L276 实为 `const ac = anchor.anchorCol;`）。
    2. L167 删去「`>100` 行函数」不实宣称（`formatCodeMapMarkdown` 仅输出导出符号起止行与 `// #region` 区间，未输出超长函数），保持与代码一致。
    3. `§3` 同级切片互引 36 条处补充定性说明：其中 `config/tuning` 25 条属配置子域基础依赖、`registry.ts` 7 条属合法聚合入口，真正需 Wave E 重点封禁的业务同级互引为 `game/beads-game/` 3 条 + `view/bead-styles/diagonal-facet→facet-4` 1 条。
  - **验证命令**：`node --test tools/scripts/analyze-beads-arch.test.mjs && pnpm run verify`
