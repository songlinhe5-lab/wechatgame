# Tasks: Phase 4 P4-B 发布文书刷新、方案 A 预检门与路线图对账

> 关联 Spec：`production/specs/beads-phase4-release-docs-and-preflight/spec.md` ｜ Task ID：`WXG-T-1338`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-phase4-release-docs-and-preflight/`：
1. 完整阅读 `production/specs/beads-phase4-release-docs-and-preflight/{spec,tasks,checklist}.md` 及 Spec 中列出的权威来源与 `K-035/K-053/K-111/K-142/K-174/K-243`。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 硬白名单与 Q4=甲（禁止触碰 `games/beads/package.json`、`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`、任何 `src/` 代码及 `.scene/.prefab/.meta`）。
4. 按依赖顺序逐项完成 `## Tasks`，跑通每项验证命令后再勾选 `[x]`；收尾运行定向 vitest、`pnpm run preflight:wechat -- --strict --scheme-a`、`pnpm run check:tasks`、`pnpm run check:links`、`pnpm run check:secrets`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 实现 `preflight:wechat --scheme-a` 开关与 Vitest 覆盖
  - [x] SubTask 1.1: 在 `tools/scripts/check-wechat-launch-preflight.mjs` 增加 `schemeA` 选项与 `--scheme-a` CLI 开关
    - **目标文件**：`tools/scripts/check-wechat-launch-preflight.mjs`
    - **具体改法**：严格按 `spec.md §3.1` 扩展 `runWechatLaunchPreflight` 签名与返回值 `schemeA`；全空或 `{}` 放行 `PASS`（附注 1.1 须撤 `--scheme-a`），非空对象/非法 JSON/数组仍判 `FAIL`；`allowed.length === 0` 仍恒 `FAIL`；不传 `--scheme-a` 原逻辑零变化
    - **验证命令**：`node tools/scripts/check-wechat-launch-preflight.mjs --strict --scheme-a`
  - [x] SubTask 1.2: 在 `packages/framework/tests/core/wechat-launch-preflight.test.ts` 补充 `--scheme-a` 单测
    - **目标文件**：`packages/framework/tests/core/wechat-launch-preflight.test.ts`
    - **具体改法**：保留既有全部断言，新增用例覆盖：① `strict + schemeA` 全空 PASS；② `{}` 空对象 PASS；③ 非空键/占位/非法 JSON/数组 FAIL；④ `allowed.length===0` 仍 FAIL；⑤ 默认 `strict` 省略 `schemeA` 仍 BLOCKED；⑥ 零原文密钥泄漏
    - **验证命令**：`pnpm --filter @wxgame/framework exec vitest run tests/core/wechat-launch-preflight.test.ts`

- [x] Task 2: 刷新发布四件套与 Q1 简介统一
  - [x] SubTask 2.1: 统一 `production/release/beads/mini-program-intro.md` 至 `launch-prerequisites.md §1.5` 真源（Q1=甲）
    - **目标文件**：`production/release/beads/mini-program-intro.md`
    - **具体改法**：采用版严格 ≤ 60 字，以「同色整组归位」+「暖木工坊/珠面台垫装扮/咪豆陪伴」为准，统一用「豆子/豆币」，清除「金币/一颗一颗/写死款数」；旧文案移至文末留档标注作废（K-053）
    - **验证命令**：核对字符数 ≤ 60 且全文无误导口径
  - [x] SubTask 2.2: 刷新 `release-checklist.md`、`self-audit-report-draft.md` 与 `launch-prerequisites.md`
    - **目标文件**：`production/release/beads/{release-checklist,self-audit-report-draft,launch-prerequisites}.md`
    - **具体改法**：按 `spec.md §3.3` 更新现包实测（主包 `3165.4 KB` / 总包 `6132.1 KB` / `check:assets` 94/94）、阶段 3 自审依据表、`WXG-T-1131` P-1..P-5 结案与正式号/云开发/插件/VPS 现状；保持 `NO-GO` 直至真机与软著齐备（K-035）；控量远离 B 门
    - **验证命令**：`pnpm run check:links`

- [x] Task 3: 新增 3 份首发底稿
  - [x] SubTask 3.1: 新增 `privacy-guide-draft.md`、`changelog.md`、`rollback-plan.md`
    - **目标文件**：`production/release/beads/{privacy-guide-draft,changelog,rollback-plan}.md`
    - **具体改法**：按 `spec.md §3.3` 逐份落盘（每份清晰精炼，远低于 8,000 tok；不编造未核实的审核规则，官方入口均标注「以官方为准」；回滚卡对齐 `META_SAVE_VERSION=3` 与 `remoteConfig.cloudSync` Kill Switch）
    - **验证命令**：`pnpm run check:links`

- [x] Task 4: 总控路线图 / `BACKLOG.md` 对账与门禁自验
  - [x] SubTask 4.1: 更新 `2026-12-14-beads-phase1-launch-roadmap.md` 勾选项并从 `BACKLOG.md` 移除 9 条阶段 3 已收编项
    - **目标文件**：`production/plans/2026-12-14-beads-phase1-launch-roadmap.md`、`production/BACKLOG.md`
    - **具体改法**：勾选 `2.8`、`3.1–3.6` 标注单号 `WXG-T-1329..1337` 并刷新顶部基线；移除 `BACKLOG.md` 中 `WXG-T-1224..1227`、`1234..1237`、`1243` 共 9 行（确保无重号、无孤儿、最大号不回退）
    - **验证命令**：`pnpm run check:tasks`
  - [x] SubTask 4.2: 跑齐定向验证与仓内静态门禁
    - **目标文件**：`production/specs/beads-phase4-release-docs-and-preflight/{tasks,checklist}.md`
    - **具体改法**：确认所有门禁绿灯并逐项勾选 `checklist.md`；不碰工作树 2 处历史残留
    - **验证命令**：`pnpm --filter @wxgame/framework exec vitest run tests/core/wechat-launch-preflight.test.ts && pnpm run preflight:wechat -- --strict --scheme-a && pnpm run check:tasks && pnpm run check:links && pnpm run check:secrets`

## Task Dependencies

- Task 2, Task 3 can run in parallel with Task 1
- Task 4 depends on Task 1, Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
