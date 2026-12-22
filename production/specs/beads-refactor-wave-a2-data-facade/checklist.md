# Checklist: Wave A2 — 生成数据载荷单点 Facade 收口

> 关联：`production/specs/beads-refactor-wave-a2-data-facade/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1370`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（含自动同步的 6 个 Cocos 镜像文件）
- [x] 未触碰、未暂存、未回滚并发脏件 `games/beads/package.json`（`K-045` / `K-224`）
- [x] 未触碰 3 个生成载荷本体、12 个 type-only 引用方（Wave B `B7`）、A1/A3 文件、`games/beads/tests/**`、`packages/framework/**`
- [x] `games/beads/src/config/data-facade.ts` 行数 ≤35 行，导出集合与 `spec.md §3` 完全一致
- [x] `games/beads/src/index.ts:12` 使用显式具名重导出（未写 `export *`）

## 2. 工程红线与 Cocos 边界
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`（`K-255`）
- [x] L2/L3/L4/L5：无新增 `cc`/`DOM`/`Math.random()`；零运行时逻辑变更
- [ ] `[R]` `games/beads/cocos/assets/scripts/game/config/data-facade.ts.meta` 留待 Cocos Creator 3.8.8 GUI 打开工程时自动生成（禁止 AI 手造）

## 3. 测试覆盖与自动化门禁
- [x] `analyze-beads-arch.mjs --json` 实证 `runtime` 生成载荷直引边 = **3** 且全部位于 `config/data-facade.ts`、`cycles.length === 0`
- [x] `pnpm run typecheck` 通过（无 TS2308 重复导出）
- [x] `pnpm run levels:check` 与 `pnpm run palettes:check` 通过
- [x] `pnpm run check:arch` 与 `pnpm run framework:sync:check` 通过
- [x] 定向 `vitest` 全绿：`levels`、`palettes`、`difficulty`、`audio-asmr-assets`、`ui-golden`（15/15 零漂移）
- [x] `pnpm run verify` 全量门禁通过

## 4. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1370` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1370` 已执行并记录沉淀统计（活跃 267 / 归档 0 / 新补号 0 / nextId 271）
- [x] 已 `commit` + `push`（先 `git fetch origin`，禁 `--no-verify` / 强推），完成 `git ls-remote` + `git reflog show origin/develop` 取证（`K-142` / `K-265`）
