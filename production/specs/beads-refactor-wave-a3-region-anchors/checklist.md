# Checklist: Wave A3 — 9 大巨石文件 `#region` 结构锚点与模块地图修正

> 关联：`production/specs/beads-refactor-wave-a3-region-anchors/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1371`

## 1. 契约与白名单
- [x] 全部修改文件严格落在 `spec.md §4` 白名单内（9 个源巨石 + 9 个自动同步镜像 + `tasks.md`/`checklist.md`）
- [x] 未触碰、未暂存、未回滚并发脏件 `games/beads/package.json`（`K-045` / `K-224`）
- [x] 未触碰 A1/A2 任何文件、`games/beads/tests/**`、`packages/framework/**`
- [x] `games/beads/src/game/beads-game.ts` L27–46 模块地图已补登记 `menu-projection.ts`

## 2. 纯注释等价与工程红线
- [x] Node 去注释对比脚本证明 9/9 目标文件与 `HEAD` 逐字节相等（`beads-game.ts` 仅允许头注多 1 行 `menu-projection.ts` 描述）
- [x] `git diff` 新增行零 `[...`、零 `[].concat(`、零裸 `TODO` / `FIXME` / `HACK`（§15 / §18）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`（零新增 `.meta`）
- [x] 9 文件每个 `#region` 均成对闭合且 `startLine < endLine <= entry.lines`

## 3. 测试覆盖与自动化门禁
- [x] `analyze-beads-arch.mjs --json` `codeMapEntries` 验证 9 文件各达最低阈值且总 `#region >= 50`：
  - `beads-game.ts ≥8`、`play-page.ts ≥8`、`beads-shell.ts ≥5`、`feedback-fx.ts ≥4`、`meta-state.ts ≥7`、`view-model.ts ≥6`、`state.ts ≥5`、`bead-render.ts ≥4`、`cloud-sync.ts ≥4`
  - 实测：17 / 9 / 14 / 7 / 12 / 9 / 10 / 7 / 7，合计 92
- [x] `pnpm run framework:sync:check` 通过
- [x] 定向 `vitest` 全绿：`snapshot-shards`、`game-view-decoupling`、`ui-golden`（15/15 零漂移）
- [x] `pnpm run verify` 全量门禁通过
  - 复核记录：AI 侧首次运行因沙箱拦截临时目录 `dropped.key` 写入报 26/27；用户终端复跑实测 **PASS 27 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0**，全部执行且全部达标。

## 4. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1371` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1371` 已执行并记录沉淀统计（活跃 267 / 归档 0 / 新补号 0 / nextId 271）
- [x] 已 `commit` + `push`（先 `git fetch origin`，禁 `--no-verify` / 强推），完成 `git ls-remote` + `git reflog show origin/develop` 取证（`K-142` / `K-265`）
