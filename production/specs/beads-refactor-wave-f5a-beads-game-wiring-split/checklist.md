# Checklist: Wave F5a · `game/beads-game.ts` 构造装配体迁出 `wiring/` 装配器

> 关联：`production/specs/beads-refactor-wave-f5a-beads-game-wiring-split/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1408`

## 1. 契约与白名单
- [ ] 全部新增与修改严格落在 `spec.md §4` 硬白名单内（7 装配器 + 宿主 + 镜像 `.ts` + `tasks/checklist.md`）
- [ ] **上下文读取预算声明**已列明（≈ 28k tok，分段读构造区）
- [ ] **零修改 `games/beads/tests/**`**；`BeadsGame` 公共成员与构造签名 100% 向后兼容
- [ ] 宿主 ≤2,120L / ≤35,000 tok；构造函数 ≤120L（填实测：____）；未把 `<1,000L` 当作本单门禁
- [ ] 7 装配器均 ≤ §3.1 上限（填实测：____）；超限细分已登记理由
- [ ] 各装配器自声明窄接口；构造内唯一新增 `as unknown as`；既有 `_emit` 擦除未改
- [ ] 装配器只返回对象、零互引、零反引宿主、零新增 barrel、零 view runtime 边
- [ ] §3.3 静态门字符串仍只在宿主原位置

## 2. 工程红线（L1–L5 与热路径零分配）
- [ ] L1：未手工编辑、伪造或暂存 `.scene` / `.prefab` / `.meta`
- [ ] L3/L4：无 `import 'cc'`、无 `Math.random()`、无裸 hex
- [ ] 构造期一次性分配；零每帧分配变化

## 3. 测试覆盖与全仓门禁
- [ ] 定向 10 套件全绿，`ui-golden` 15/15 零漂移
- [ ] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run framework:sync:check` 通过
- [ ] `pnpm run verify` **27 PASS / 1 WARN / 0 SKIP / 0 FAIL**；`BeadsGame.constructor` 退出 `R-7-long-function` 汇总
- [ ] 白名单外存量/环境红只报不修（`K-243`）

## 4. 提交纪律
- [ ] 未提前修改 `production/TASKS.md` 或 `production/TASKS-DETAIL.md`
- [ ] 提交前核对 `git diff --cached --stat`，仅含白名单文件 + 镜像 `.ts`（`K-045`，零他单文件）

## 5. 收尾闭环（盲审 PASS 后由盲审端执行，执行端请留空勿勾）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1408` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1408` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
