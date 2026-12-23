# Checklist: Wave F4d · `view/scene-vfx.ts` 按四类表现包络切片

> 关联：`production/specs/beads-refactor-wave-f4d-scene-vfx-split/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1407`

## 1. 契约与白名单
- [ ] 全部新增与修改严格落在 `spec.md §4` 硬白名单内（4 子片 + 门面 + 镜像 `.ts` + `tasks/checklist.md`）
- [ ] **上下文读取预算声明**已列明（≈ 12.6k tok）
- [ ] **零修改 `games/beads/tests/**` 与任何调用方**；54 项导出（值 + 类型）经门面 100% 转出（填实测计数：____）
- [ ] 门面 ≤140L / ≤2,000 tok 且零逻辑；4 子片均 ≤ §3.1 上限（填实测：____）
- [ ] 4 子片零同级 runtime 互引、零反引门面、直连 `config/tuning/<subfile>.js`（零新增 barrel）；私有工具副本已在文件头注明
- [ ] `TIME_FLY_ARC_OFFSET` 与 `timeFlyPointInto` 同落 `ui-motion-and-hints.ts`

## 2. 工程红线（L1–L5 与热路径零分配）
- [ ] L1：未手工编辑、伪造或暂存 `.scene` / `.prefab` / `.meta`
- [ ] L3/L4：无 `import 'cc'`、无 `Math.random()`、无裸 hex
- [ ] 模块级输出槽单实例语义不变，零新增每帧分配

## 3. 测试覆盖与全仓门禁
- [ ] 定向 10 套件全绿，`ui-golden` 15/15 零漂移
- [ ] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run framework:sync:check` 通过
- [ ] `pnpm run verify` **27 PASS / 1 WARN / 0 SKIP / 0 FAIL** 且 `scene-vfx.ts` 退出 `check:split-candidates`
- [ ] 白名单外存量/环境红只报不修（`K-243`）

## 4. 提交纪律
- [ ] 未提前修改 `production/TASKS.md` 或 `production/TASKS-DETAIL.md`
- [ ] 提交前核对 `git diff --cached --stat`，仅含白名单文件 + 镜像 `.ts`（`K-045`，零他单文件）

## 5. 收尾闭环（盲审 PASS 后由盲审端执行，执行端请留空勿勾）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1407` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1407` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
