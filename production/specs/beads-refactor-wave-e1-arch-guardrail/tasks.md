# Tasks: Wave E1 · 双维体量棘轮与切片/载荷隔离门禁固化

> 关联 Spec：`production/specs/beads-refactor-wave-e1-arch-guardrail/spec.md` ｜ Task ID：`WXG-T-1399`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-e1-arch-guardrail/`：
1. 完整阅读 `spec.md`、`tasks.md`、`checklist.md` 及 Spec 所列权威来源与 `K-003`、`K-089`、`K-106`、`K-144`、`K-045`。
2. 优先检查文末 `## Review Fix Queue`：若有未勾选 `T-Fix-*`，先完成修复再继续。
3. 严守 `spec.md §4` 硬白名单（**仅允许新增 `tools/scripts/arch-baseline.json` 与修改 `tools/scripts/check-architecture.mjs`**；**严禁触碰 `games/**` / `packages/**` / `TASKS.md` / `TASKS-DETAIL.md`**，也**严禁在盲审 PASS 前提前执行 `checklist §5` 收尾或 `kb:sync`**！）。
4. 按序完成 `## Tasks`，跑通 `pnpm run check:arch`、`pnpm run check:arch -- --json`、`pnpm run check:arch:selftest`、`pnpm run selftest:fast` 与 `pnpm run verify`，勾选 `checklist.md §1–§4`（§5 留空交盲审端收口），提交仅含白名单文件的独立 commit 并输出工具调用清单。
```

## Tasks

- [ ] Task 1: 生成并固化 `tools/scripts/arch-baseline.json`
  - [ ] SubTask 1.1: 基于当前 `HEAD` 实仓扫描生成唯一棘轮基线 JSON
    - **目标文件**：`tools/scripts/arch-baseline.json`（新增）
    - **具体改法**：按 `spec.md §3.1` 锁定 `version: 1`、`generatedFromCommit`、`newFileLimits: { maxLines: 500, maxTokens: 7500 }`、`generatedPayloads`（3 文件 / 1 门面）、`legacySiblingEdges`（恰好 7 条）、`legacyBackwardEdges`（恰好 10 条）与字典序排列的 `fileRatchets`（恰好 42 个超标非生成文件，`Math.ceil(val * 1.03)`，严禁混入 3 个生成载荷或未超标文件）。口径统一使用 `tools/scripts/lib/context-tokens.mjs::estimateTokens` 与 `lines = src === '' ? 0 : src.replace(/\r\n/g, '\n').split('\n').length`。
    - **验证命令**：`node -e "const b=require('./tools/scripts/arch-baseline.json'); console.log({ver:b.version,gen:b.generatedPayloads.files.length,sib:b.legacySiblingEdges.length,back:b.legacyBackwardEdges.length,ratchets:Object.keys(b.fileRatchets).length});"`

- [ ] Task 2: 升级 `tools/scripts/check-architecture.mjs` 固化 5 条严格规则码
  - [ ] SubTask 2.1: 引入 `estimateTokens` 并实现 4 个纯函数（`generatedPayloadViolations`、`sliceBoundaryViolations`、`backwardLayerViolations`、`sizeRatchetViolations`）
    - **目标文件**：`tools/scripts/check-architecture.mjs`
    - **具体改法**：严格按 `spec.md §3.2` 实现 `R-8-generated-payload`、`R-1-child-to-host`、`R-1-slice-isolation`、`R-1-backward`、`R-7-size-ratchet`；在 `beads` 实仓扫描主流程中加载 `tools/scripts/arch-baseline.json`，输出陈旧 legacy 边 `WARN`；非 JSON 模式打印覆盖计数 `beads guardrails: <N> files (<M> ratcheted, <K> generated-exempt)`（`K-106`）；保持 `--json` 输出 `{ violations, warnings, sceneFiles }` 兼容。
    - **验证命令**：`pnpm run check:arch && node tools/scripts/check-architecture.mjs --json | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log({violations:d.violations.length,warnings:d.warnings.length});"`

- [ ] Task 3: 扩充 `--selftest` 与全仓门禁自验
  - [ ] SubTask 3.1: 在 `runSelftest()` 中新增 ≥16 条正/负用例与基线结构自检
    - **目标文件**：`tools/scripts/check-architecture.mjs`
    - **具体改法**：按 `spec.md §3.4` 覆盖全部 5 条新规的负样本（必红）与正样本/豁免（必绿），并自检 `arch-baseline.json`（`newFileLimits` 为 `500/7500`、与 `generatedPayloads.files` 零交集、全部 42 棘轮键在磁盘真实存在）。
    - **验证命令**：`pnpm run check:arch:selftest && pnpm run selftest:fast && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
