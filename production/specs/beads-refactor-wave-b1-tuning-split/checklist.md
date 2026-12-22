# Checklist: Wave B1 — 超长 `config/tuning` 四子文件分片拆分

> 关联：`production/specs/beads-refactor-wave-b1-tuning-split/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1372`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（`tuning/{menu,motion,gameplay,board}` 及其新子片 + 自动同步镜像 + `tasks.md`/`checklist.md`）
- [ ] 未触碰、未暂存、未回滚并发脏件 `games/beads/package.json`（`K-045` / `K-224`）
- [ ] 未触碰 `config/tuning.ts`、`games/beads/tests/**`、其他业务源码与 `packages/framework/**`
- [ ] `config/tuning/gameplay.ts` 本体内原样保留 `DIFFICULTY = Object.freeze(...)`
- [ ] 原 4 文件公开导出全集与数值 100% 不变

## 2. 工程红线与 Cocos 边界
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`（`K-255`）
- [ ] `[R]` 全部新增 `games/beads/cocos/assets/scripts/game/config/tuning/{menu,motion,gameplay,board}-*.ts.meta` 留待 Cocos Creator 3.8.8 GUI 打开工程时自动生成（禁止 AI 手造）
- [ ] 无新增裸 hex、无 `Math.random()`、无 `import 'cc'`

## 3. 测试覆盖与自动化门禁
- [ ] `analyze-beads-arch.mjs --json` 实证新增子片全部 `estTokens <= 5500` 且 `cycles.length === 0`
- [ ] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:frozen-values`、`pnpm run framework:sync:check` 通过
- [ ] 定向 `vitest` 全绿：`difficulty`、`meta-menu-wall`、`thumb-outline`、`phase3-final-assembly`、`ui-golden`（15/15 零漂移）
- [ ] `pnpm run verify` 全量门禁通过

## 4. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1372` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1372` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（先 `git fetch origin`，禁 `--no-verify` / 强推），完成 `git ls-remote` + `git reflog show origin/develop` 取证（`K-142` / `K-265`）
