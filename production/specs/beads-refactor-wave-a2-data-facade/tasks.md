# Tasks: Wave A2 — 生成数据载荷单点 Facade 收口

> 关联 Spec：`production/specs/beads-refactor-wave-a2-data-facade/spec.md` ｜ Task ID：`WXG-T-1370` ｜ Base Commit：`22979eee6427ab2f6c01f68ae00990c09b62c751`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-a2-data-facade/`（WXG-T-1370）：
1. 完整阅读 `production/specs/beads-refactor-wave-a2-data-facade/{spec,tasks,checklist}.md`、`production/plans/beads-refactor-baseline.md` §3/§8 A2 行，以及命中的 `K-045` / `K-224` / `K-255` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5）：
   - ⚠️ `games/beads/src/index.ts:12` 严禁写 `export * from './config/data-facade.js'`（会与 L44 `palette.js` 冲突），必须显式导出 `LEVELS_DATA, type BeadsLevelRaw, type LevelsData`。
   - ⛔ 严禁触碰 `games/beads/package.json`（并发脏件，K-045）、3 个生成载荷本体、12 个 type-only 引用方、或任何 `.meta` 文件（`data-facade.ts.meta` 留 `[R]`，K-255）。
4. 按依赖顺序完成 `## Tasks` 并运行 `pnpm run framework:sync`、定向单测、`analyze-beads-arch.mjs --json` 校验与 `pnpm run verify`；更新 `checklist.md` 并输出工具调用报告表。
```

## Tasks

- [x] Task 1: 新建 `config/data-facade.ts` 纯转发门面
  - [x] SubTask 1.1: 创建 `games/beads/src/config/data-facade.ts`（≤35 行）
    - **目标文件**：`games/beads/src/config/data-facade.ts`
    - **具体改法**：按 `spec.md §3` 原样转发 `LEVELS_DATA`/`BeadsLevelRaw`/`LevelsData`、`PALETTES`/`BRANDS`/`getBeadBrand`/`BeadsPaletteEntry`/`BeadBrand`、`AUDIO_ASSETS`/`AUDIO_ASSET_SIZES`/`AUDIO_ASSET_DURATIONS_MS`；附加简洁文件头注说明 `WXG-T-1370` 与「仅作生成载荷唯一 runtime 入口」职责，零业务逻辑。
    - **验证命令**：`wc -l games/beads/src/config/data-facade.ts && pnpm run typecheck`

- [x] Task 2: 改写 5 个 runtime 直引方与同步 Cocos 镜像
  - [x] SubTask 2.1: 修改 `audio-voices.ts`、`levels.ts`、`difficulty.ts`、`palette.ts`
    - **目标文件**：`games/beads/src/config/audio-voices.ts`、`games/beads/src/config/levels.ts`、`games/beads/src/game/difficulty.ts`、`games/beads/src/view/palette.ts`
    - **具体改法**：仅改 import/export 源路径为 `./data-facade.js` / `../config/data-facade.js`（`palette.ts:77` 维持 `export type { BeadBrand }`；符号列表与其余行零变更）。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 2.2: 修改 `games/beads/src/index.ts:12`（显式重导出）
    - **目标文件**：`games/beads/src/index.ts`
    - **具体改法**：将 L12 `export * from './config/levels-data.js';` 改为 `export { LEVELS_DATA, type BeadsLevelRaw, type LevelsData } from './config/data-facade.js';`（⛔ 禁 `export *`，防与 L44 `palette.js` 重复导出 `PALETTES`/`BRANDS`/`getBeadBrand`）。
    - **验证命令**：`pnpm run typecheck && node tools/scripts/analyze-beads-arch.mjs --json | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); const rt=d.generatedPayloadDirectImports.filter(e=>!e.typeOnly); console.log('rtCount:',rt.length,'files:',[...new Set(rt.map(e=>e.file))],'cycles:',d.cycles.length); if(rt.length!==3||rt.some(e=>e.file!=='config/data-facade.ts')||d.cycles.length!==0) process.exit(1);"`
  - [x] SubTask 2.3: 同步 Cocos 镜像（禁手造 `.meta`）
    - **目标文件**：`games/beads/cocos/assets/scripts/game/**`（自动同步）
    - **具体改法**：运行 `pnpm run framework:sync` 自动生成/更新 6 个对应镜像文件；确认零 `.meta` 被手工创建或改动（`data-facade.ts.meta` 在 `checklist.md` 保持 `[R]`）。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check`

- [x] Task 3: 定向测试与全量门禁验证
  - [x] SubTask 3.1: 跑通数据/音效/难度/金样定向测试与静态门禁
    - **目标文件**：`production/specs/beads-refactor-wave-a2-data-facade/checklist.md`
    - **具体改法**：执行下方测试与门禁；逐项核对 `git diff --name-only` 无越界文件、无 `.meta`、无 3 个载荷本体变动，并更新 `checklist.md`。
    - **验证命令**：`pnpm run levels:check && pnpm run palettes:check && pnpm run check:arch && pnpm --filter @wxgame/beads exec vitest run tests/levels.test.ts tests/palettes.test.ts tests/difficulty.test.ts tests/audio-asmr-assets.test.ts tests/ui-golden.test.ts && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
