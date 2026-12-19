# Tasks: Phase 4 P4-C 1 期 RC 统一真机验收总卡与提审 Runbook

> 关联 Spec：`production/specs/beads-phase4-rc-device-acceptance/spec.md` ｜ Task ID：`WXG-T-1339`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-phase4-rc-device-acceptance/`：
1. 完整阅读 `production/specs/beads-phase4-rc-device-acceptance/{spec,tasks,checklist}.md` 及 Spec 中列出的 4 份旧真机文档、`memory/MEMORY.md`（HDC 配方段）与 `K-035/K-044/K-111/K-243/K-250/K-251/K-259/K-260`。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 硬白名单与 Q4=甲（零代码改动、零 `.scene/.prefab/.meta`、绝不触碰 `games/beads/package.json` 与 `wxg-t-298-ui-golden.json`）；⛔ 严禁预填任何实测 `PASS` 或模拟读数。
4. 按依赖顺序完成 `## Tasks`，跑通验证命令后勾选 `[x]`；收尾运行 `pnpm run check:links`、`pnpm run check:tasks` 并核查字符体量，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [ ] Task 1: 编写《1 期 RC 统一真机验收总卡》
  - [ ] SubTask 1.1: 创建 `production/qa/beads/device/phase1-rc-master-acceptance.md`
    - **目标文件**：`production/qa/beads/device/phase1-rc-master-acceptance.md`
    - **具体改法**：严格按 `spec.md §3.1` 写齐 §0 发包前 5 门预检、§1 设备矩阵与鸿蒙 HDC base64 `.jpeg` 截图配方、§2 `RC-01..RC-10`（全 `[待实测]`）、§3 P0 阻断线 vs P1 观察线与缺陷登记模板、§4 最终封版/VPS 上传/提审 6 步 Runbook；严格控量 ≤ 6,500 tokens
    - **验证命令**：`node -e "const fs=require('fs');const s=fs.readFileSync('production/qa/beads/device/phase1-rc-master-acceptance.md','utf8');console.log('chars',s.length);"`

- [ ] Task 2: 在 3 份旧真机文档文首补充联动指针
  - [ ] SubTask 2.1: 最小改动添加指向总卡的文首指针（保留全部历史实测行）
    - **目标文件**：`production/release/beads/wechat-device-acceptance-runbook.md`、`production/qa/beads/phase2-juice-device-acceptance.md`、`production/qa/beads/device/2026-12-14/execution-card.md`
    - **具体改法**：每份文首增加 1–2 行汇总承接指针；在 `wechat-device-acceptance-runbook.md §0` 补注 `--scheme-a` 与 `10 激励 + 1 插屏` 说明（修正原 `9 激励 + 1 插屏` 滞后计数）
    - **验证命令**：`git diff production/release/beads/wechat-device-acceptance-runbook.md production/qa/beads/`

- [ ] Task 3: 零预填校核与门禁自验
  - [ ] SubTask 3.1: 核验总卡结果列无预填 `PASS`、体量 < 8,000 tok，且仓内链接与台账门禁全绿
    - **目标文件**：`production/specs/beads-phase4-rc-device-acceptance/{tasks,checklist}.md`
    - **具体改法**：逐项核验并勾选 `checklist.md`；不触碰工作树 2 处历史残留
    - **验证命令**：`pnpm run check:links && pnpm run check:tasks && git status -s`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
