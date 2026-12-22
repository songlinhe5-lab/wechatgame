# Checklist: Wave B5 — `game/state.ts` 按五分片拆分瘦身

> 关联：`production/specs/beads-refactor-wave-b5-state-shards/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1375`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（5 新分片 + `state.ts` + 6 自动同步镜像 + `bead-style-settings.test.ts` 1 行 + `tasks.md`/`checklist.md`）
- [ ] 未触碰、未暂存、未回滚并发脏件 `games/beads/package.json`（`K-045` / `K-224`）
- [ ] 未触碰 `snapshot-shards.ts`、`snapshot-projection.ts`、`beads-game.ts`、`snapshot-shards.test.ts`
- [ ] `bead-style-settings.test.ts` 仅在 `ALLOWED_SRC_FILES` 新增 `'game/state/menu.ts'`

## 2. 工程红线与 Cocos 边界
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`（`K-255`）
- [ ] `[R]` 5 个新增 `games/beads/cocos/assets/scripts/game/game/state/{play,panel,menu,debug,fx}.ts.meta` 留待 Cocos Creator 3.8.8 GUI 打开工程时自动生成（禁止 AI 手造）
- [ ] 子片间零互引、`cycles.length === 0`；五片零裸 hex、零 `import 'cc'`、零 `Math.random()`

## 3. 测试覆盖与自动化门禁
- [ ] `analyze-beads-arch.mjs --json` 确认 `cycles === 0`、`state.ts` 与各分片瘦身达标（`state.ts ≤ 3,500 tok`，其余单分片 ≤ 3,500 tok，若 `play.ts` 因注释略超须 ≤ 5,500 tok 并注明）
- [ ] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run framework:sync:check` 通过
- [ ] 定向 `vitest` 全绿：`snapshot-shards`、`bead-style-settings`、`vfx-theme-and-tray-skins`、`ui-golden`（15/15 零漂移）
- [ ] `pnpm run verify` 全量门禁通过

## 4. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1375` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1375` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（先 `git fetch origin`，禁 `--no-verify` / 强推），完成 `git ls-remote` + `git reflog show origin/develop` 取证（`K-142` / `K-265`）
