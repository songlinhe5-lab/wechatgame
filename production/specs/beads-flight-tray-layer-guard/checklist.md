# Checklist: beads-flight-tray-layer-guard

## 1. 契约一致性
- [x] M3 守卫断言与 spec §3 逐条一致（矢量臂 + tint 臂层序）
- [x] M2 仅标题修正，断言逐字节未动（diff 仅 `it(...)` 标题行「之后」→「之前」）
- [x] 业务代码（`src/view/**` / cocos 镜像）零改动（`framework:sync:check` ✅ 佐证）

## 2. 工程红线 L1–L5
- [x] 无 `.scene` / `.prefab` / `.meta` 触碰
- [x] 测试文件无 `import 'cc'`、无 `Math.random()`
- [x] 白名单核验：`git diff --name-only` 100% 落 spec §4（仅 `flight-fx.test.ts` + 本包 tasks/checklist；并发脏文件 `games/beads/package.json`、`games/breakout/.../information.json` 未入暂存，K-045）

## 3. 测试真实性
- [x] 变异 B（toTray 挪到 drawTray 前）必红 ≥1 例，记录红例数与还原取证（M3 红 1 例：`expected 236 to be greater than 335`；`git checkout` 还原，worktree 已删）
- [x] 变异 A（toGrid 挪到 drawTray 后）M2 仍必红（红 1 例，M3 保持绿）
- [x] 既有断言零删除 / 零放宽；金样夹具零改动（ui-golden 13 态零漂移）

## 4. 门禁
- [x] 定向 5 文件 vitest 全绿（**94/94** = 基线 93 + M3）
- [x] `pnpm run typecheck` / `check:arch` / `check:es5spread` / `check:frozen-values` / `framework:sync:check`（arch 1 既有 warning，与盲审基线一致）
- [x] `pnpm run verify` 26 PASS / 0 SKIP / 0 FAIL；`check:links` / `check:tasks`

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1169` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1169` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证

## 6. 盲审记录

### 第 1 轮（2026-12-05，Neon，回溯盲审 range `06ece900..449d0089`）
- **结论**：**FAIL（需返工）** — P0×0 / P1×1（T-Fix-01）/ P2×1（M2 标题陈旧，随单修）
- **门禁实测（主树 HEAD `4bcd99c7`）**：定向 5 文件 **93/93**；typecheck ✅；check:arch OK（1 既有 warning）；check:es5spread OK（303 文件）；check:frozen-values OK；framework:sync:check ✅（beads framework 128 + game 160）；check:links OK（agents=7 skills=56）；check:tasks OK；`verify` **26 PASS / 0 WARN / 0 SKIP / 0 FAIL**。
- **变异实证（隔离 worktree `temp/review-1169` @`4bcd99c7`）**：变异 A（toGrid 挪到 drawTray 后）⇒ M2 必红 1 例 ✓；变异 B（toTray 挪到 drawTray 前）⇒ 定向 3 文件 70/70、5 文件 93/93、**beads 全量 161 文件 2259 passed / 0 failed / 7 skipped 均全绿** ⇒ toTray 层序零守卫，P1 坐实。两变异均已还原。
- **白名单核验**：无 spec 三件套，按台账 §1169 改法/测试契约核对——12 文件（src×2 + 镜像×2 + tests×3 + 台账×2 + ctx 钩子产物×3）全部在契约描述范围内，零越界。镜像与源码 diff 仅 import `.js` 后缀（framework:sync 正常形态）。
- **并发隔离警示（K-045）**：工作树存在并发脏文件 `games/beads/package.json`（version 1.0.157→1.0.164）、`games/breakout/cocos/settings/v2/packages/information.json` 及未追踪目录（`.trae/documents/`、`BACKUP_STUDIO_OLD_BASE/`、`extensions/`）——⛔ 混入本单提交。
- **闭环**：T-Fix-01 已入 `tasks.md` Review Fix Queue；本包按 1154 先例创建（1169 无原始三件套）。