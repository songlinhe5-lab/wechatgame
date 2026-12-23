# Checklist: Wave F4c · `board-camera-controller.ts` 按状态袋、手势、补间与离屏导航切片

> 关联：`production/specs/beads-refactor-wave-f4c-board-camera-split/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1406`

## 1. 契约与白名单
- [ ] 全部新增与修改严格落在 `spec.md §4` 硬白名单内（4 子片 + 宿主 + 镜像 `.ts` + `tasks/checklist.md`）
- [ ] **上下文读取预算声明**已列明（≈ 14k tok）
- [ ] **零修改 `games/beads/tests/**`**；5 项导出与全部公共成员签名 100% 向后兼容
- [ ] 宿主 ≤490L / ≤6,500 tok；`state` ≤200L/2,800、`gesture-ops` ≤420L/5,800、`tween-ops` ≤320L/4,200、`nav-search` ≤280L/3,600（填实测：____）
- [ ] `_armArrowAt` 留宿主，`const lr = LOCATE_HINT_RECT;` 与 `this._offscreenArrowY += lr.h + 12;` 逐字在宿主
- [ ] 4 子片仅 `import type` 自 `./state.js`、零反引宿主 / `beads-game.js`、直连 `config/tuning/<subfile>.js`（零新增 barrel）

## 2. 工程红线（L1–L5 与热路径零分配）
- [ ] L1：未手工编辑、伪造或暂存 `.scene` / `.prefab` / `.meta`
- [ ] L3/L4：无 `import 'cc'`、无 `Math.random()`、无裸 hex
- [ ] `step()` / `boardHeld()` 逐帧零新增分配；`ops` 与 `OffscreenArrowPick` 构造期一次性分配

## 3. 测试覆盖与全仓门禁
- [ ] 定向 10 套件全绿，`ui-golden` 15/15 零漂移
- [ ] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run framework:sync:check` 通过
- [ ] `pnpm run verify` **27 PASS / 1 WARN / 0 SKIP / 0 FAIL** 且宿主退出 `check:split-candidates`
- [ ] 白名单外存量/环境红只报不修（`K-243`）

## 4. 提交纪律
- [ ] 未提前修改 `production/TASKS.md` 或 `production/TASKS-DETAIL.md`
- [ ] 提交前核对 `git diff --cached --stat`，仅含白名单文件 + 镜像 `.ts`（`K-045`，零他单文件）

## 5. 收尾闭环（盲审 PASS 后由盲审端执行，执行端请留空勿勾）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1406` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1406` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
