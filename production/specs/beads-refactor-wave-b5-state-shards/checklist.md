# Checklist: Wave B5 — `game/state.ts` 按五分片拆分瘦身

> 关联：`production/specs/beads-refactor-wave-b5-state-shards/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1375`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（5 新分片 + `state.ts` + 6 自动同步镜像 + `bead-style-settings.test.ts` 1 行 + `tasks.md`/`checklist.md`）
- [x] 未触碰、未暂存、未回滚并发脏件 `games/beads/package.json`（`K-045` / `K-224`）
- [x] 未触碰 `snapshot-shards.ts`、`snapshot-projection.ts`、`beads-game.ts`、`snapshot-shards.test.ts`
- [x] `bead-style-settings.test.ts` 仅在 `ALLOWED_SRC_FILES` 新增 `'game/state/menu.ts'`

## 2. 工程红线与 Cocos 边界
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`（`K-255`）
- [ ] `[R]` 5 个新增 `games/beads/cocos/assets/scripts/game/game/state/{play,panel,menu,debug,fx}.ts.meta` 留待 Cocos Creator 3.8.8 GUI 打开工程时自动生成（禁止 AI 手造）
- [x] 子片间零互引、`cycles.length === 0`；五片零裸 hex、零 `import 'cc'`、零 `Math.random()`

## 3. 测试覆盖与自动化门禁
- [x] `analyze-beads-arch.mjs --json` 确认 `cycles === 0`、`state.ts` 与各分片瘦身达标（实测：`state.ts` 1,571 tok / 138 行；`play.ts` 4,164 tok（≤5,500 例外，因字段注释保留较长）；`panel.ts` 2,260；`fx.ts` 3,363；`menu.ts` 896；`debug.ts` 604；`fx.ts`/`panel.ts` 为达 ≤3,500 tok 已压缩注释措辞但保留契约口径与 `[WXG-T-*]` 标签）
- [x] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run framework:sync:check` 通过
- [x] 定向 `vitest` 全绿：`snapshot-shards`、`bead-style-settings`、`vfx-theme-and-tray-skins`、`ui-golden`（15/15 零漂移）
- [x] `pnpm run verify` 全量门禁通过 —— 一轮盲审非沙箱整合复验（B1+B2a+B3+B5+B6）：**PASS 27 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0**（已消除执行端遇到的并发 B1 瞬态红与沙箱拦截）。

## 4. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1375` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1375` 已执行并记录沉淀统计（活跃 267 / 归档 0 / 新补号 0 / nextId 271）
- [x] 已 `commit` + `push`（先 `git fetch origin`，禁 `--no-verify` / 强推），完成 `git ls-remote` + `git reflog show origin/develop` 取证（`K-142` / `K-265`）
