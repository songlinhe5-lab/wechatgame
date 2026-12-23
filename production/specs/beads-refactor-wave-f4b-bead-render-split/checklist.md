# Checklist: Wave F4b · `view/bead-render.ts` 按类型契约、基元、填充珠与空槽切片

> 关联：`production/specs/beads-refactor-wave-f4b-bead-render-split/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1405`

## 1. 契约与白名单
- [x] 全部新增与修改严格落在 `spec.md §4` 硬白名单内（4 个新子片 + `bead-render.ts` + `tasks/checklist.md`）
      （唯一例外经用户 2026-12-23 口头授权随单扩单：`tools/scripts/check-board-seam.mjs` C2 扫描目标随实现落位
      改扫 `bead-render/primitives.ts`、barrel 判据放宽为子件直连同源认可，守卫语义「外扩 + 常量同源」不变）
- [x] **上下文读取预算声明**已列明（`bead-render.ts` ≈ 23.3k tok）
- [x] **零修改 `games/beads/tests/**`**，全部 24 项既有导出与 L97/L108 re-export 100% 向后兼容
- [x] `bead-render.ts` ≤320L / ≤4,800 tok，4 个新子片均 ≤380L 且 ≤5,800 tok
      （实测：宿主 248L/3,008；types 301L/5,190；primitives 379L/4,690；filled-bead 326L/5,627；empty-socket 305L/4,485。
      注：types/primitives 超 §3.1 表内估算位（280/340L），未超 §6 验收硬限（380L/5,800 tok），
      超出部分为保留原裁定文档原文；`focusDimFx` 因零同级互引在 primitives/filled-bead 各留一份逐字同构私有副本，
      `lerpMix` 唯一调用方在 primitives ⇒ 随调用方落位（spec 表列 filled-bead 系笔误，已登记））
- [x] 4 个新子片零同级 runtime 互引（仅 `import type` 自 `./types.js`）、零反引宿主、直连 `../../config/tuning/<subfile>.js`（零新增 barrel 导入）

## 2. 工程红线（L1–L5 与热路径零分配）
- [x] L1：未手工编辑、伪造或暂存 `.scene` / `.prefab` / `.meta`
- [x] L3/L4：无 `import 'cc'`、无 `Math.random()`、无裸 hex 色值
- [x] `tintBlitOpts`/`styleInput`/`polyWorld`/`runtimeCtx` 模块级复用零每格分配

## 3. 测试覆盖与全仓门禁
- [x] 定向 8 套件全绿且 `ui-golden` 15/15、`bead-style-seal` 12/12 零漂移（149/149，2026-12-23）
- [x] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run framework:sync:check` 通过
      （注：全量 `typecheck` 首轮红源 = 并发会话 untracked `src/game/cloud-sync/` WIP，与本单无关；
      该会话补齐后 verify 内 `typecheck` 已 PASS；本单模块图定向 tsc 0 错误）
- [x] `pnpm run verify` 全绿（**27 PASS / 1 WARN / 0 SKIP / 0 FAIL**）且 `bead-render.ts` 退出 `check:split-candidates`
      （2026-12-23 复跑达成：首轮 2 FAIL 中 `test` 红随并发会话 cloud-sync 重锚 §8-22 自行消红（非本单文件）；
      `check:board-seam` C2 红 = 守卫硬编码宿主扫描，经用户授权随单最小改扫描目标后转绿，见 §1 例外登记）

## 4. 提交纪律
- [x] 未提前修改 `production/TASKS.md` 或 `production/TASKS-DETAIL.md`
- [x] 提交前核对 `git diff --cached --stat`，仅含白名单文件 + 镜像 `.ts`（`K-045`）
      （本单 13 件核对无误后入索引；但 9088602ba 落盘瞬间并发会话（WXG-T-1404 F4a cloud-sync）完成暂存，
      其 12 件（cloud-sync 拆分 src+镜像、save-schema §8-22 重锚、f4a tasks/checklist、ctx/index.json）
      被「提交 = 索引全集」语义夹带同笔推送——内容为其已验证终态、零丢失零 `.meta`，唯归属混笔。
      已推送不改写历史（K-142/禁强推），此注为 F4a 盲审端对账依据。）

## 5. 收尾闭环（盲审 PASS 后由盲审端执行，执行端请留空勿勾）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1405` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1405` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
