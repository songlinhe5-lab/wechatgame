# Checklist: Wave B1 — 超长 `config/tuning` 四子文件分片拆分

> 关联：`production/specs/beads-refactor-wave-b1-tuning-split/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1372`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（`tuning/{menu,motion,gameplay,board}` 及其新子片 + 自动同步镜像 + `tasks.md`/`checklist.md`）
- [x] 未触碰、未暂存、未回滚并发脏件 `games/beads/package.json`（`K-045` / `K-224`）
- [x] 未触碰 `config/tuning.ts`、`games/beads/tests/**`、其他业务源码与 `packages/framework/**`
- [x] `config/tuning/gameplay.ts` 本体内原样保留 `DIFFICULTY = Object.freeze(...)`；另因 `tools/scripts/calibrate-level-timing.test.mjs:176,185` 正则直读 `tuning/gameplay.ts`，本文件原位保留 `LEVEL_TIME_MAX` / `SEC_PER_TAP_BY_TIER` / `STAR_TIER_K` 及依赖它们的 4 个派生函数（`levelTimeFor` / `tierSecondsFor` / `calmSecondsFor` / `computeClearStars`），避免薄桶↔子片循环依赖；原 `gameplay-stars.ts` 余片并入 `gameplay-scoring.ts`（各子片保持 150–400L / ≤5.5k tok）
- [x] 原 4 文件公开导出全集与数值 100% 不变（导出符号集合对账：menu 179/179、motion 263/263、gameplay 163/163、board 89/89；`check:frozen-values` 三方零不一致）

## 2. 工程红线与 Cocos 边界
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`（`K-255`）
- [x] `[R]` 全部新增 `games/beads/cocos/assets/scripts/game/config/tuning/{menu,motion,gameplay,board}-*.ts.meta` 留待 Cocos Creator 3.8.8 GUI 打开工程时自动生成（禁止 AI 手造）
- [x] 无新增裸 hex、无 `Math.random()`、无 `import 'cc'`

## 3. 测试覆盖与自动化门禁
- [x] `analyze-beads-arch.mjs --json` 实证新增子片全部 `estTokens <= 5500` 且 `cycles.length === 0`（18 个 `{menu,motion,gameplay,board}-*.ts`：最大 `menu-wall.ts` 5389 tok；行数 152–352L）
- [x] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:frozen-values`、`pnpm run framework:sync:check` 通过（另 `check:board-seam` / `check:cocos-mask` / `check:es5spread` 均通过）
- [x] 定向 `vitest` 全绿：`difficulty`（32）、`meta-menu-wall`（32）、`thumb-outline`（16）、`phase3-final-assembly`（11）、`ui-golden`（15/15 零漂移），另 `bead-style-settings` 40/40 ⇒ 6 文件 146/146
- [ ] `pnpm run verify` 全量门禁通过 —— ⚠️ 实测 26/27 PASS；唯一 FAIL 为 `selftest:fast → check:secrets:selftest`：宿主机沙箱拒绝写系统临时目录 `.../T/wxg-secrets-selftest-*/dropped.key`（`CODEBUDDY_BROKER_DENY`，`decision: prompt`），与本单零关联；本单相关的 `test`（含 `calibrate-level-timing.test.mjs` 15/15）已 PASS。解除沙箱或本机终端重跑即可确认 27/27

## 4. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1372` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1372` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（先 `git fetch origin`，禁 `--no-verify` / 强推），完成 `git ls-remote` + `git reflog show origin/develop` 取证（`K-142` / `K-265`）
