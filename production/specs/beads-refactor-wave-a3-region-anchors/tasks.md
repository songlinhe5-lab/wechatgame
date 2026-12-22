# Tasks: Wave A3 — 9 大巨石文件 `#region` 结构锚点与模块地图修正

> 关联 Spec：`production/specs/beads-refactor-wave-a3-region-anchors/spec.md` ｜ Task ID：`WXG-T-1371` ｜ Base Commit：`22979eee6427ab2f6c01f68ae00990c09b62c751`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-a3-region-anchors/`（WXG-T-1371）：
1. 完整阅读 `production/specs/beads-refactor-wave-a3-region-anchors/{spec,tasks,checklist}.md`、`production/plans/beads-refactor-baseline.md` §1.2/§4/§8 A3 行，以及命中的 `K-045` / `K-224` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与纯注释原则：
   - 仅允许在 9 个巨石文件中添加成对 `// #region <kebab-id> <简述>` / `// #endregion`，以及在 `beads-game.ts` L27–46 模块地图补登记 `menu-projection.ts`。
   - ⛔ 零代码/import/函数签名/换行变化；注释禁含 `[...`、`[].concat(`、裸 `TODO`/`FIXME`/`HACK`；严禁触碰 `games/beads/package.json`（K-045）、A1/A2 文件、测试文件或 `.meta`。
4. 按顺序完成 `## Tasks`，运行 `analyze-beads-arch.mjs --json` `codeMapEntries` 校验、去注释字节等价脚本、`pnpm run framework:sync`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并回传工具调用报告表。
```

## Tasks

- [x] Task 1: 三大超巨石文件补 `#region` + `beads-game.ts` 模块地图修正
  - [x] SubTask 1.1: `game/beads-game.ts`（≥8 region + 模块地图补 `menu-projection.ts`）
    - **目标文件**：`games/beads/src/game/beads-game.ts`
    - **具体改法**：在 L27–46 模块地图列表补 1 行 `menu-projection.ts`；按真实语义块添加 ≥8 对闭合的 `// #region <kebab-id> <简述>` / `// #endregion`（参考 `spec.md §2`）。⛔ 不动 L64 长 import 或任何语句。
    - **验证命令**：`node tools/scripts/analyze-beads-arch.mjs --json | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); const e=d.codeMapEntries.find(x=>x.file==='game/beads-game.ts'); console.log(e.regions.length); if(e.regions.length<8) process.exit(1);"`
  - [x] SubTask 1.2: `view/play-page.ts`（≥8 region）与 `game/beads-shell.ts`（≥5 region）
    - **目标文件**：`games/beads/src/view/play-page.ts`、`games/beads/src/game/beads-shell.ts`
    - **具体改法**：参考 `play-page.ts` 既有 10 条分隔注释与 `beads-shell.ts` 主职责段落，分别补齐 ≥8 对与 ≥5 对闭合 `// #region` / `// #endregion`。
    - **验证命令**：`node tools/scripts/analyze-beads-arch.mjs --json | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); for(const [f,n] of [['view/play-page.ts',8],['game/beads-shell.ts',5]]){const e=d.codeMapEntries.find(x=>x.file===f); console.log(f,e.regions.length); if(e.regions.length<n) process.exit(1);}"`

- [x] Task 2: 其余 6 个巨石文件补 `#region`
  - [x] SubTask 2.1: `feedback-fx.ts`（≥4）、`meta-state.ts`（≥7）、`view-model.ts`（≥6）
    - **目标文件**：`games/beads/src/game/beads-game/feedback-fx.ts`、`games/beads/src/game/meta-state.ts`、`games/beads/src/view/view-model.ts`
    - **具体改法**：按 `spec.md §2` 语义块补齐成对闭合 `// #region` / `// #endregion`；`view-model.ts` 可直接对齐现有 9 条分隔注释。
    - **验证命令**：`node tools/scripts/analyze-beads-arch.mjs --json | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); for(const [f,n] of [['game/beads-game/feedback-fx.ts',4],['game/meta-state.ts',7],['view/view-model.ts',6]]){const e=d.codeMapEntries.find(x=>x.file===f); console.log(f,e.regions.length); if(e.regions.length<n) process.exit(1);}"`
  - [x] SubTask 2.2: `state.ts`（≥5）、`bead-render.ts`（≥4）、`cloud-sync.ts`（≥4）
    - **目标文件**：`games/beads/src/game/state.ts`、`games/beads/src/view/bead-render.ts`、`games/beads/src/game/cloud-sync.ts`
    - **具体改法**：按 `spec.md §2` 补齐成对闭合 `// #region` / `// #endregion`（`state.ts` 按 Play/Panel/Menu/Debug/Fx 五分片包裹，严禁改动任何导出/字段行以防破坏 `snapshot-shards.test.ts`）。
    - **验证命令**：`node tools/scripts/analyze-beads-arch.mjs --json | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); for(const [f,n] of [['game/state.ts',5],['view/bead-render.ts',4],['game/cloud-sync.ts',4]]){const e=d.codeMapEntries.find(x=>x.file===f); console.log(f,e.regions.length); if(e.regions.length<n) process.exit(1);}"`

- [x] Task 3: 镜像同步、字节等价校验与全量门禁
  - [x] SubTask 3.1: 同步 9 个 Cocos 镜像并跑字节等价校验 + 总 `#region >= 50` 断言
    - **目标文件**：`games/beads/cocos/assets/scripts/game/**`（自动同步）
    - **具体改法**：运行 `pnpm run framework:sync`；用 Node 临时单行脚本剥离 9 个文件的 `//` 整行注释（以及 `beads-game.ts` 头注新增的 `menu-projection.ts` 描述行）与纯空行，对比 `git show HEAD:<path>` 证明 9/9 逐字节相等；断言 `codeMapEntries` 中 9 文件合计 `regions.length >= 50` 且每条 `startLine < endLine <= entry.lines`；检查 `git diff` 新增行无 `[...`/`[].concat(`/裸 `TODO`/`FIXME`/`HACK`。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check`
  - [x] SubTask 3.2: 定向单测与全量门禁
    - **目标文件**：`production/specs/beads-refactor-wave-a3-region-anchors/checklist.md`
    - **具体改法**：跑通源码结构敏感测试、`ui-golden` 与 `verify`；确认无越界文件，更新 `checklist.md`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts tests/game-view-decoupling.test.ts tests/ui-golden.test.ts && pnpm run verify`
    - **实测**：定向 vitest 3 文件 31 测试全绿；`pnpm run verify` 用户终端复跑与一轮盲审非沙箱复验均实测 **PASS 27 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0**（AI 执行端侧曾因沙箱拒绝写临时目录 `dropped.key` 报 26/27，已彻底清障）。

## Task Dependencies

- Task 2 depends on Task 1（可独立编辑，合跑校验前需两步均完成）
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
