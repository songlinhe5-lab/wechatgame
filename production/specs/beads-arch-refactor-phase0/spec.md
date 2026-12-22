# 《千面拼豆》代码架构重构 · Phase 0：全仓上下文审计、性能基线与拆单定案

- **Feature**: `beads-arch-refactor-phase0`
- **Task ID**: `WXG-T-1368`
- **Target**: `beads` / `tools`
- **Orchestration Mode**: `跨域编排子包 · Phase 0（全仓体检 + Vibe Coding 上下文审计 + 性能基线 + Wave A–E 拆单定案）`
- **Base Commit**: `71aa7f9b94e33ad9fe9e3a12e78addc0e539e220`
- **User Decisions**: `D1=A · D2=A · D3=A · D4=A`（2026-12-22）
- **Authoritative Sources**:
  - [2026-12-21-beads-architecture-refactor-plan.md](../../plans/2026-12-21-beads-architecture-refactor-plan.md)（v2.0：P1–P9 / R-1–R-8 / §4 Phase 0 规范）
  - [control-manifest.md](../../../docs/architecture/control-manifest.md)（L1–L6、§2 热路径零分配、§15 ES5 spread、§20 UI、§21 bot/replay）
  - [check-architecture.mjs](../../../tools/scripts/check-architecture.mjs)（既有架构守卫真源）
  - [context-tokens.mjs](../../../tools/scripts/lib/context-tokens.mjs)（仓内统一 token 估算公式 `estimateTokens`）
  - [beads-ux03-bench.mjs](../../../tools/scripts/beads-ux03-bench.mjs)（既有 `32×32`/`48×48` × C0–C4 基准脚本）
  - `knowledge/INDEX.md` 命中条目：`K-045`、`K-046`、`K-172`、`K-181`、`K-183`、`K-184`、`K-189`、`K-218`、`K-224`、`K-243`、`K-266`

## 1. Why

依据 v2.0 规划 **P1（先分析后拆单）**、**P8（AI 工作集最小化）** 与 **P9（代码侧读路由与数据隔离）**，在动手拆分任何业务代码之前，必须以最新 `HEAD` 的全仓实测数据建立「双维体量棘轮基线 + 近 10 笔工作集 Token 与共变簇矩阵 + 依赖/同级互引/生成载荷直引清单 + 既有缺陷线索核验 + Node 端细分性能基线 + Wave A–E 正式拆单提案」，并交付只读分析/`code-map` CLI 原型脚本，为后续 Wave A–E 提供零盲拆的硬证据。

- **D1=A**：纯 Phase 0 分析 + 只读原型脚本，零触碰 `games/beads/src/**`。
- **D2=A**：`code-map` 仅作只读 CLI 原型输出，暂不落盘 `ctx/code-map.md` 入库（遵循 `K-266` 控历史体积）。
- **D3=A**：复用既有 `pnpm run bench:beads:ux03` + 新增轻量 Node 细分采样 `bench-beads-phase0.mjs`（标 `[N]`，真机标 `[R]`，不臆造真机读数）。
- **D4=A**：总规划文档已同步回填 `WXG-T-1368` 与最新基线。

## 2. What Changes

- `tools/scripts/analyze-beads-arch.mjs`（新增）：纯只读 ESM 分析与 `code-map` 原型 CLI 脚本（附纯函数导出供单测）。
- `tools/scripts/analyze-beads-arch.test.mjs`（新增）：`node --test` 单测，覆盖正常分析与环/同级互引/Token 炸弹/空文件/越界参数阳性与边界用例。
- `tools/scripts/bench-beads-phase0.mjs`（新增）：纯只读 Node 细分性能采样脚本（不改既有 `beads-ux03-bench.mjs`）。
- `production/plans/beads-refactor-baseline.md`（新增）：Phase 0 实证基线与 Wave A–E 正式拆单提案报告（`ledger` 档，严格 `estimateTokens <= 14500`，守 `ctx:check` B 项 `<= 16000`）。
- `production/specs/beads-arch-refactor-phase0/{tasks,checklist}.md`（更新）：执行进度与实测回填。

## 3. 接口、数据与数值契约

### 3.1 `tools/scripts/analyze-beads-arch.mjs`

- **技术约束**：纯只读 ESM Node 脚本（不写磁盘文件，除调用方自行重定向 stdout）；使用 `node:fs` / `node:child_process` + 仓内已安装 `typescript`（5.6 Compiler API）+ `tools/scripts/lib/context-tokens.mjs::estimateTokens`；`execFileSync` 显式传 `maxBuffer: 16 * 1024 * 1024`（`K-218`）；**禁用 `--selftest` 标志**（避 `K-181`/`K-189` 牵连 `selftests.mjs`，测试统一走 `analyze-beads-arch.test.mjs`）。
- **导出纯函数签名**：
  - `analyzeBeadsSources({ rootDir, srcDir, testsDir, recentCommits })` → `{ generatedAt, headCommit, summary, files, topByTokens, topByLines, tokenBombs, fanInTop, fanOutTop, longFunctions, cycles, layerViolations, siblingSliceEdges, generatedPayloadDirectImports, tuningBarrelFanIn, coChangeClusters, codeMapEntries }`
  - `extractTsSymbolsAndRegions(sourceText)` → 基于 TS AST 提取顶层导出符号（`class`/`function`/`interface`/`type`/`const`）起止行号、`>100` 行超长函数列表、以及 `// #region ...` 区块行号区间
  - `formatCodeMapMarkdown(report)` → 输出轻量 `code-map` Markdown 预览文本
  - `formatBaselineSummaryMarkdown(report)` → 输出摘要统计 Markdown 文本
- **CLI 参数**：
  - `--json`：stdout 仅输出合法 JSON（无多余日志）
  - `--code-map`：stdout 输出按文件组织的轻量 `code-map` Markdown 预览，并在末尾或摘要注释给出总行数与 `estimateTokens` 估算值（供 Wave A 决策入库 vs `.gitignore`）
  - `--commits=<N>`（默认 `10`）：统计最近 N 笔触及 `games/beads/src/` 的提交的工作集 Token 与共变文件簇；非正整数或 `NaN` 时报错非零退出
  - `--src-dir=<path>`（可选）：覆盖默认 `games/beads/src`（供测试夹具注入）；目录不存在时报错非零退出
- **Token Bomb 判定口径（锁定）**：满足任一即入 `tokenBombs`：
  1. `lines <= 200 && estTokens >= 8000`
  2. `estTokens / Math.max(lines, 1) >= 80`
  3. 生成数据载荷文件（`levels-data.ts` / `audioAssets.ts` / `palettes-data.ts` / `*.generated.ts`）且 `estTokens >= 50000`
- **同级切片互引判定（`siblingSliceEdges`）**：扫描同名切片子目录（如 `game/beads-game/`、`game/beads-shell/`、`game/meta-state/`、`view/play-page/`、`features/`）下同级文件间的相对 runtime import（不含 `import type`）。

### 3.2 `tools/scripts/bench-beads-phase0.mjs`

- **运行方式**（与 `beads-ux03-bench.mjs` 同款，零新增 `package.json` 脚本）：
  `node --expose-gc --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs tools/scripts/bench-beads-phase0.mjs [--warmup=20] [--frames=120] [--json]`
- **测量矩阵**（代表性真关 `L00016` `32×32` 与 `L00029` `48×48`）：
  1. **稳态等待帧**：`game.update(1/60)` 与 `game.snapshot`（含 `projectSnapshot`）的 `p50 / p95 / max`（ms）与单帧 `heapUsed` 均值变化；
  2. **相机导航帧**：缩放/平移触发 `refreshNavigation` 帧的 `p50 / p95`（ms）；
  3. **高频操作序列**：由 `createRng(seed)`（严禁 `Math.random`，L4）驱动连续「选中 → 落子/取回 → 道具触发」的耗时尖峰与堆分配读数。
- **输出约束**：首尾显式附 `[N]` Node 口径声明（真机归 `[R]`）；支持 `--json` 输出。

### 3.3 `production/plans/beads-refactor-baseline.md`

- **体积上限**：严格 `estimateTokens <= 14500`（`production/plans/` 属 `ledger` 档，hard cap `16000` tok）。
- **必含 8 节**：
  1. `§1 基线元信息与双维体量全景`：`HEAD` 哈希、总文件/总行/总估算 tok、`>500`/`>1000` 占比、Top 25 双维棘轮基线表（当前行 / 当前 tok / 建议棘轮天花板）、Token 炸弹清单、`>1000` 行巨型测试清单；
  2. `§2 近 10 笔 WXG 提交工作集 Token 与共变簇审计`：每笔改动文件数、总行、总 tok、Top 3 占比 + 高频共变文件对 Top 15；
  3. `§3 依赖拓扑与代码隔离缺口`：跨层矩阵、环检测结果、同级切片互引明细、`levels-data`/`audioAssets`/`palettes-data` 直引点全集、`config/tuning.ts` 扇入与超长子文件盘点；
  4. `§4 v2.0 既有缺陷/分配线索逐条核验表`：逐条给出「确认存在 / 已修复 / 另有新位置 / 误判」+ 最新行号（覆盖 `control-map.ts::hitUi`、`SolverFxQueue`、`feedback-fx.ts`、`board-tap-router.ts`、`crash-snapshot-io.ts`、`snapshot-projection.ts`、`board-camera-controller.ts`、长行 `tuning.js` import、`beads-game.ts` 滞后注释）；
  5. `§5 工具链与静态源码正则脆性测试清单`：汇总 `package.json` 真实门禁 + 扫出 `games/beads/tests/` 中全部用 `readFileSync` 对源码做文本/正则匹配的测试文件及敏感点（含 `snapshot-shards.test.ts`）；
  6. `§6 性能基线实测（[N] Node 端 · [R] 真机留白）`：实贴 `pnpm run bench:beads:ux03` 汇总 + `bench-beads-phase0.mjs` 细分数据 + 区分耗时大头与 `[R]` 阻塞声明；
  7. `§7 code-map 原型实测与 Wave A 落盘评估`：实测 `--code-map` 行数与 `estimateTokens`，结合 `K-266` 给出 Wave A「入库 vs 本地按需生成 `.gitignore`」量化建议；
  8. `§8 Wave A–E 正式拆单提案表（待人工评审签发）`：每单写明建议代号、波次、单一类型（`context-infra`/`bugfix`/`pure-refactor`/`perf`/`guardrail`）、精确文件白名单、前置依赖、预期双收益（工作集 tok 降幅 + 工程/性能收益）、验证命令与回滚策略。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `tools/scripts/analyze-beads-arch.mjs`
- `tools/scripts/analyze-beads-arch.test.mjs`
- `tools/scripts/bench-beads-phase0.mjs`
- `production/plans/beads-refactor-baseline.md`

### 允许修改
- `production/specs/beads-arch-refactor-phase0/tasks.md`
- `production/specs/beads-arch-refactor-phase0/checklist.md`

### 明确禁止触碰
- ⛔ `games/beads/src/**`、`games/beads/tests/**`、`packages/framework/**`、`games/breakout/**`
- ⛔ `games/beads/design/gdd/systems-index.md`、`package.json`、`.ignore`、`.cursorignore`
- ⛔ `tools/scripts/check-architecture.mjs`、`tools/scripts/selftests.mjs`、`tools/scripts/build-context-index.mjs`、`tools/scripts/beads-ux03-bench.mjs`
- ⛔ `ctx/**`、`AGENTS.md`、任何 `.scene` / `.prefab` / `.meta`（L1）
- ⛔ 并发工作树脏件（`K-045`/`K-224`）：`tools/scripts/build-cocos.mjs`、`production/qa/beads/device/v4.6-progression-wave-device-acceptance.md`（若仍未提交）

## 5. Out of Scope（明确不做）

- ❌ 不修改任何业务源码或测试文件（零功能/零重构落码）
- ❌ 不往巨石文件补 `#region` 注释、不改 `.ignore`/`.cursorignore`（归 Wave A）
- ❌ 不修改 `check-architecture.mjs` 或注册新 CI 阻断门（归 Wave E）
- ❌ 不生成或入库 `ctx/code-map.md` / `ctx/code-index.json`（D2=A）
- ❌ 不顺手修复 Phase 0 核验发现的业务 bug 或性能热点（一律登记到 `beads-refactor-baseline.md §8`）

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径
- **WHEN** 运行 `node tools/scripts/analyze-beads-arch.mjs --json`、`--code-map` 与 `bench-beads-phase0.mjs`
- **THEN** 均 exit 0；JSON 含完整 16 个顶层字段；`--code-map` 输出有效符号与 `#region` 区间并附总行数/估算 tok；性能脚本输出 `L00016`/`L00029` 三段 `[N]` 指标；`beads-refactor-baseline.md` 8 节齐备且 `estimateTokens <= 14500`。

### Scenario: 边界 / 空状态 / 阳性检测
- **WHEN** 单测注入临时夹具（空目录、0 符号 `.ts`、合成环 A→B→A、合成同级切片互引、低行高 tok 炸弹）
- **THEN** `analyzeBeadsSources` 不抛错、正确返回空集或精准检出 `cycles` / `siblingSliceEdges` / `tokenBombs`；`--commits=0` 或非法参数时非零退出。

### Scenario: 异常 / 禁改边界
- **WHEN** `--src-dir` 指向不存在目录，或核查 `git diff --name-only -- games/beads/src packages/framework`
- **THEN** 脚本报错非零退出；业务源码与框架目录 diff 严格为空。
