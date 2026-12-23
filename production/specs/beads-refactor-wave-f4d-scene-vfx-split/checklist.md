# Checklist: Wave F4d · `view/scene-vfx.ts` 按四类表现包络切片

> 关联：`production/specs/beads-refactor-wave-f4d-scene-vfx-split/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1407`

## 1. 契约与白名单
- [x] 全部新增与修改严格落在 `spec.md §4` 硬白名单内（4 子片 + 门面 + 镜像 `.ts` + `tasks/checklist.md`）
- [x] **上下文读取预算声明**已列明（≈ 12.6k tok）
- [x] **零修改 `games/beads/tests/**` 与任何调用方**；54 项导出（值 + 类型）经门面 100% 转出（填实测计数：**54/54，脚本差分 missing=0 / extra=0**）
- [x] 门面 ≤140L / ≤2,000 tok 且零逻辑；4 子片均 ≤ §3.1 上限（填实测：**门面 100L/~1.0k tok；board-and-wave 277L/~3.6k；finale-and-confetti 304L/~3.5k；impact-and-powerups 315L/~3.6k；ui-motion-and-hints 280L/~3.6k**）
- [x] 4 子片零同级 runtime 互引、零反引门面、直连 `config/tuning/<subfile>.js`（零新增 barrel）；私有工具副本已在文件头注明（**grep 实测：仅 8 条 import，全部直连 tuning 子件 + `config/bead-material-feedback.js`**）
- [x] `TIME_FLY_ARC_OFFSET` 与 `timeFlyPointInto` 同落 `ui-motion-and-hints.ts`

## 2. 工程红线（L1–L5 与热路径零分配）
- [x] L1：未手工编辑、伪造或暂存 `.scene` / `.prefab` / `.meta`（`framework:sync` 自报「`.meta` 永不触碰」；镜像目录仅 4 个 `.ts`）
- [x] L3/L4：无 `import 'cc'`、无 `Math.random()`、无裸 hex（grep 命中仅注释内「零 RNG」声明）
- [x] 模块级输出槽单实例语义不变，零新增每帧分配（`_sandwichWidths`/`_urgentClock` 随唯一写函数落 `ui-motion-and-hints.ts`，逐字搬迁）

## 3. 测试覆盖与全仓门禁
- [x] 定向 10 套件全绿，`ui-golden` 15/15 零漂移（**10 files / 211 tests passed，ui-golden 15/15**）
- [x] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run framework:sync:check` 通过
- [x] `pnpm run verify` **27 PASS / 1 WARN / 0 SKIP / 0 FAIL** 且 `scene-vfx.ts` 退出 `check:split-candidates`（WARN 项 = split-candidates 观察门，剩余候选不含本宿主）
- [x] 白名单外存量/环境红只报不修（`K-243`）——本批工作树存在他单未跟踪件（`beads-shell/view-data.ts` + 多件 `.ts.meta`，属并行包 F4c/F5a/F5b），只报不修、不暂存

## 4. 提交纪律
- [x] 未提前修改 `production/TASKS.md` 或 `production/TASKS-DETAIL.md`
- [x] 提交前核对 `git diff --cached --stat`，仅含白名单文件 + 镜像 `.ts`（`K-045`，零他单文件）

## 5. 收尾闭环（盲审 PASS 后由盲审端执行，执行端请留空勿勾）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1407` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1407` 已执行并记录沉淀统计（一轮与二轮均为：活跃 267 / 新补号 0 / 归档 0 / nextId 271；写入：无）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证

## 6. 盲审结论（2026-12-23 · 一轮）
- **总体结论**：PASS（零缺陷）
- 门面实测 **100L / 991 tok**，纯 re-export；4 子片均在上限内；导出 **54/54** 零缺漏；`TIME_FLY_ARC_OFFSET` 与 `timeFlyPointInto` 同落 `ui-motion-and-hints.ts`；定向 10 套件 **211/211**，`ui-golden` 15/15；`verify` **27 PASS / 1 WARN / 0 SKIP / 0 FAIL**；门面已退出拆分候选。

## 7. 盲审结论（2026-12-23 · 二轮）
- **总体结论**：PASS（零缺陷）
- 相对一轮无源码改动。门面复测 **100L / 991 tok**；导出 **54/54**；定向 10 套件 **211/211**，`ui-golden` 15/15；`verify` **27 PASS / 1 WARN / 0 SKIP / 0 FAIL**。
