# Tasks: Wave B5 — `game/state.ts` 按五分片拆分瘦身

> 关联 Spec：`production/specs/beads-refactor-wave-b5-state-shards/spec.md` ｜ Task ID：`WXG-T-1375` ｜ Base Commit：`2cc1591f8e4d9e1bd1728442250d686d432ad17b`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-b5-state-shards/`（WXG-T-1375）：
1. 完整阅读 `production/specs/beads-refactor-wave-b5-state-shards/{spec,tasks,checklist}.md`、`production/plans/beads-refactor-baseline.md` §1.2/§8 B5 行，以及命中的 `K-045` / `K-224` / `K-255` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 白名单与三项防坑：
   - `bead-style-settings.test.ts` 仅允许在 `ALLOWED_SRC_FILES` 追加 `'game/state/menu.ts'`，禁改其他断言。
   - 子片间禁互引，引 `state.ts` 类型必须用 `import type`（`cycles === 0`）；零裸 hex/cc/Math.random。
   - ⛔ 严禁触碰 `snapshot-shards.ts`、`beads-game.ts`、`games/beads/package.json`（K-045）或任何 `.meta`（5 新 `.meta` 留 `[R]`，K-255）。
4. 按序拆分五分片并瘦身 `state.ts`，跑通 `framework:sync`、定向单测、`analyze-beads-arch.mjs --json` 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用报告表。
```

## Tasks

- [x] Task 1: 创建 5 个快照分片子文件
  - [x] SubTask 1.1: 新建 `game/state/{play,panel,menu,debug,fx}.ts`
    - **目标文件**：`games/beads/src/game/state/play.ts`、`panel.ts`、`menu.ts`、`debug.ts`、`fx.ts`
    - **具体改法**：严格按 `snapshot-shards.ts` 五清单拆分 `BeadsSnapshot` 字段声明为 `*SnapshotFields` 并迁入对应 `create*Shard` 初值工厂；对 `state.ts` 类型的引用一律 `import type`；子片之间零互引；零默认值/类型/注释口径变更。
    - **验证命令**：`pnpm run typecheck`

- [x] Task 2: 瘦身 `game/state.ts`、同步白名单与 Cocos 镜像
  - [x] SubTask 2.1: 重构 `games/beads/src/game/state.ts` 为聚合入口
    - **目标文件**：`games/beads/src/game/state.ts`
    - **具体改法**：保留基础类型、`PHASE_TRANSITIONS`、`SnapshotCell`、`SnapshotSlot`、`createSnapshot`、`bannerFor`；`BeadsSnapshot` 继承五分片接口并重导出 `*SnapshotFields` 类型。
    - **验证命令**：`pnpm run typecheck && wc -l games/beads/src/game/state.ts`
  - [x] SubTask 2.2: 更新 `bead-style-settings.test.ts` 的 `ALLOWED_SRC_FILES` 并同步镜像
    - **目标文件**：`games/beads/tests/bead-style-settings.test.ts`、`games/beads/cocos/assets/scripts/game/**`（自动同步）
    - **具体改法**：仅在 `ALLOWED_SRC_FILES` 数组新增 `'game/state/menu.ts'`；运行 `pnpm run framework:sync` 自动同步 6 个文件（5 新 `.meta` 留 `[R]`）。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check`

- [ ] Task 3: 全量校验与自验
  - [ ] SubTask 3.1: 校验零环、体量、定向单测与 `verify`
    - **目标文件**：`production/specs/beads-refactor-wave-b5-state-shards/checklist.md`
    - **具体改法**：跑通下方命令；核对无越界文件、无 `.meta` 变动，勾选 `checklist.md`。
    - **验证命令**：`node tools/scripts/analyze-beads-arch.mjs --json | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); const fs=d.files.filter(f=>f.file==='game/state.ts'||f.file.startsWith('game/state/')); console.log('cycles:',d.cycles.length,'shards:',fs.map(f=>f.file+':'+f.estTokens)); if(d.cycles.length!==0) process.exit(1);" && pnpm run check:arch && pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts tests/bead-style-settings.test.ts tests/vfx-theme-and-tray-skins.test.ts tests/ui-golden.test.ts && pnpm run verify`
    - **执行备注**：除 `pnpm run verify` 外全部通过；`verify` 实测 PASS 25 / FAIL 2（`selftest:fast` 的 `check:secrets:selftest` 被本机沙箱拦截临时目录写入；`test` 的 `tools/scripts/calibrate-level-timing.test.mjs` 因并发 B1 会话的 `config/tuning/gameplay.ts` 在制品解析失败），二者均非本单白名单文件，待并发收口/脱离沙箱复跑。

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
