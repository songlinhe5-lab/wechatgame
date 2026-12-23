# Checklist: Wave F4a · `game/cloud-sync.ts` 按公告策略、CRDT 合并与同步会话切片

> 关联：`production/specs/beads-refactor-wave-f4a-cloud-sync-split/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1404`

## 1. 契约与白名单
- [x] 全部新增与修改严格落在 `spec.md §4` 硬白名单内（3 个新子片 + `cloud-sync.ts` + `tasks/checklist.md`）
- [x] **上下文读取预算声明**已列明（`cloud-sync.ts` ≈ 16.2k tok）
- [x] **零修改 `games/beads/tests/**`**（例外：`save-schema.test.ts` §8-22① 一行路径重锚，用户 2026-12-23 拍板授权，登记见 `tasks.md` 缺口裁定；断言本体未放宽），全部 18 项既有导出 100% 向后兼容
- [x] `cloud-sync.ts` ≤500L / ≤6,200 tok，3 个新子片均 ≤480L 且 ≤6,200 tok（实测：宿主 455L/4,614 tok；announcements 237L/2,437 tok；crdt-merge 460L/5,019 tok；sync-ops 466L/5,702 tok）
- [x] 3 个新子片零同级 runtime 互引、零反引宿主、零新增 `config/tuning.js` barrel 导入

## 2. 工程红线（L1–L5）
- [x] L1：未手工编辑、伪造或暂存 `.scene` / `.prefab` / `.meta`（编辑器自动签发的 `cloud-sync.meta` 未入本单暂存面，留待 GUI 签发批回填）
- [x] L3/L4：无 `import 'cc'`、无 `Math.random()`、无裸 hex 色值

## 3. 测试覆盖与全仓门禁
- [x] 定向 10 套件全绿（246 tests passed）
- [x] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run framework:sync:check` 通过
- [x] `pnpm run verify` 全绿（**27 PASS / 1 WARN / 0 SKIP / 0 FAIL**）且 `cloud-sync.ts` 退出 `check:split-candidates`（WARN 项为其余存量巨石：beads-game/beads-shell/board-camera/scene-vfx）

## 4. 提交纪律
- [x] 未提前修改 `production/TASKS.md` 或 `production/TASKS-DETAIL.md`
- [x] 提交前核对 `git diff --cached --stat`，仅含白名单文件 + 镜像 `.ts`（`K-045`）+ 授权重锚的 `save-schema.test.ts` 一行

## 5. 收尾闭环（盲审 PASS 后由盲审端执行，执行端请留空勿勾）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1404` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1404` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
