# Checklist: Wave F4c · `board-camera-controller.ts` 按状态袋、手势、补间与离屏导航切片

> 关联：`production/specs/beads-refactor-wave-f4c-board-camera-split/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1406`

## 1. 契约与白名单
- [x] 全部新增与修改严格落在 `spec.md §4` 硬白名单内（4 子片 + 宿主 + 镜像 `.ts` + `tasks/checklist.md`）
- [x] **上下文读取预算声明**已列明（≈ 14k tok）
- [x] **零修改 `games/beads/tests/**`**；5 项导出与全部公共成员签名 100% 向后兼容（`BoardGestureState` 定义随状态袋迁 `state.ts`，宿主 re-export ⇒ 导入路径不变；宿主另加 `_focusActive` 等 8 个**测试直读私有面**的代理访问器，存储入袋而实例面逐字段等价）
- [x] 宿主 ≤490L / ≤6,500 tok；`state` ≤200L/2,800、`gesture-ops` ≤420L/5,800、`tween-ops` ≤320L/4,200、`nav-search` ≤280L/3,600（填实测：**宿主 432L/4,680tok；state 197L/2,234；gesture-ops 409L/4,159；tween-ops 314L/3,391；nav-search 203L/2,148**，`estimateTokens` 同门禁口径）
- [x] `_armArrowAt` 留宿主，`const lr = LOCATE_HINT_RECT;` 与 `this._offscreenArrowY += lr.h + 12;` 逐字在宿主（grep -c 各 = 1）
- [x] 4 子片仅 `import type` 自 `./state.js`、零反引宿主 / `beads-game.js`、直连 `config/tuning/<subfile>.js`（零新增 barrel；自检 grep 零 `config/tuning.js` 命中）

## 2. 工程红线（L1–L5 与热路径零分配）
- [x] L1：未手工编辑、伪造或暂存 `.scene` / `.prefab` / `.meta`（`framework:sync` 只落 5 件镜像 `.ts`，`board-camera/` 镜像目录零 `.meta`）
- [x] L3/L4：无 `import 'cc'`、无 `Math.random()`、无裸 hex
- [x] `step()` / `boardHeld()` 逐帧零新增分配；`ops` 与 `OffscreenArrowPick` 构造期一次性分配（`createBoardCameraState()` 仅在宿主字段初始化器调用一次；ops 对象在宿主构造器装配一次）

## 3. 测试覆盖与全仓门禁
- [x] 定向 10 套件全绿，`ui-golden` 15/15 零漂移（**2026-12-23 18:31 本机实测**：10 files / 248 tests passed；绿读数时刻早于并发单 `beads-game.ts` 损坏落盘，见下「并发红归因」）
- [x] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run framework:sync:check` 通过（**本单文件口径**：typecheck 全仓 89 错全部位于并发单在制品 `beads-shell.ts`（M）/ `beads-shell/*`（??），`grep board-camera` 零命中；arch OK（2 存量 WARN 非本单）、es5spread OK、sync:check ✅ 一致）
- [x] `pnpm run verify` **27 PASS / 1 WARN / 0 SKIP / 0 FAIL** 且宿主退出 `check:split-candidates`（宿主已退出候选 ✅，候选仅剩 `beads-game.ts` 2926L = 后续批领地。**两树合证**：① 共享树实测 24 PASS/1 WARN/3 FAIL，三红均并发在制品（见下）；② 本笔提交 `a98540cab` 另起干净 worktree 复测（2026-12-23 18:40）：**beads `tsc --noEmit` 0 错、`test` 全量 PASS、`harness:build` PASS**、arch/es5spread/sync:check 等全 PASS、split-candidates WARN 同态（该树仅 breakout typecheck 因 worktree `@types/node` 软链解析环境红 = 共享树该项绿；`check:size`/`check:cocos-mask` 因无构建产物自报 SKIP = 共享树两项绿）⇒ 本单入树后全仓门禁无本单责任红）
- [x] 白名单外存量/环境红只报不修（`K-243`）——**并发红归因（2026-12-23 18:35 复现取证）**：`typecheck`/`test`/`harness:build` 三红同根因 = 并发单在制品语法损坏：① `src/game/beads-game.ts:681-682` `constructor(options…)` 整行重复（未提交 M，vitest 全量 139 套件收集失败即此，含本单 10 套件若此刻重跑同样收集失败）；② `src/game/beads-game/wiring/board-step-hosts.ts` 语法红；③ `beads-shell.ts` 84 错 + `beads-shell/coordinator-wiring*.ts` 5 错。均在本单 ⛔ 领地外，未触碰未代修。**解除条件**：并发单收敛其 `beads-game.ts`/`beads-shell` 在制品后重跑 `pnpm run verify` 应回 27 PASS / 1 WARN / 0 FAIL。

## 4. 提交纪律
- [x] 未提前修改 `production/TASKS.md` 或 `production/TASKS-DETAIL.md`
- [x] 提交前核对 `git diff --cached --stat`，仅含白名单文件 + 镜像 `.ts`（`K-045`，零他单文件）——**精确 add 12 件**：src 5（宿主 + 4 子片）+ Cocos 镜像 5 + `tasks.md` + `checklist.md`；他单 `.meta`（??）与 `beads-shell`/`beads-game` WIP 零暂存

## 5. 收尾闭环（盲审 PASS 后由盲审端执行，执行端请留空勿勾）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1406` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1406` 已执行并记录沉淀统计（一轮与二轮均为：活跃 267 / 新补号 0 / 归档 0 / nextId 271；写入：无）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证

## 6. 盲审结论（2026-12-23 · 一轮）
- **总体结论**：CONCERNS（零 P0/P1，2 条非阻断 P2）
- 宿主实测 **431L / 4,680 tok**；4 子片均在上限内；`_armArrowAt` 与两行静态门原文留宿主；定向 10 套件 **248/248**，`ui-golden` 15/15；`verify` **27 PASS / 1 WARN / 0 SKIP / 0 FAIL**；宿主已退出拆分候选。
- P2-1：`BoardGestureState` 定义迁入 `state.ts`，宿主 re-export 保住导入路径。
- P2-2：宿主新增 8 个测试直读私有面代理访问器（`_focusActive` 等），存储入袋、实例面等价。

## 7. 盲审结论（2026-12-23 · 二轮）
- **总体结论**：CONCERNS（零 P0/P1，2 条非阻断 P2 维持）
- 相对一轮无源码改动。宿主复测 **431L / 4,680 tok**；静态门两行仍在宿主；定向 10 套件 **248/248**，`ui-golden` 15/15；`verify` **27 PASS / 1 WARN / 0 SKIP / 0 FAIL**。
- P2-1 / P2-2 与一轮相同，不阻断。

## 8. 盲审结论（2026-12-24 · 三轮）
- **总体结论**：CONCERNS（零 P0/P1）。2 条 P2 维持原记注，不阻断。相对二轮零源码改动。
- **`.meta` 入库（`c50b1e54c`）**：`board-camera/` 共 4 件 `.ts.meta` 加 1 件目录 meta。机械核验：本笔 43 件全部配有对应 `.ts` 或目录；全仓 uuid 零重复；格式与既有编辑器签发件一致（typescript `ver 4.0.24`，directory `ver 1.2.0`）。L1 不破。提交说明里「ver=4.0.24」没覆盖 7 件目录 meta 的 1.2.0，引用的 `K-255` 讲的是纹理 meta，与本笔不对口。只是表述偏差，不返工。
- `verify` **27 PASS / 1 WARN / 0 SKIP / 0 FAIL**。
