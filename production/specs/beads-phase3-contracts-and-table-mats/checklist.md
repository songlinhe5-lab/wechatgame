# Checklist: Beads Phase 3 Contracts & Table Mats

> 关联：`production/specs/beads-phase3-contracts-and-table-mats/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1330`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（零改动 `views` 渲染、`beads-shell.ts`、`meta-state.ts` 与其他目录）
- [ ] 未在 `games/beads/src/` 下新建任何 `.ts` 文件（避免 `.ts.meta` 债）
- [ ] `meta-types.ts` 新增类型与 `spec.md §3.1` 逐字一致，未改 `MetaViewData` 必填字段
- [ ] 5 款新台面垫 ID、标签、色值、注册顺序（索引 2..6）与 `SKIN_PRICES_COINS` 定价同 `spec.md §3.2` 完全一致
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`，`games/*/src` 无 `import 'cc'`
- [ ] L4/L5：未使用 `Math.random()`；所有台面垫实例与 `tokens` 均为模块级 `Object.freeze`
- [ ] 饱和度门禁：5 款新台面垫与 `cool-violet` 的全部 9 枚静底键满足 `S_hsv <= 0.12` 且 `V >= 0.80`

## 3. 测试覆盖与自动化门禁
- [ ] `tests/table-mats.test.ts` 真实断言正常路径、HSV 机械门禁（含负样本）、越界/余额不足/重复买断与云合并（未削弱既有断言）
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] 定向 `vitest`（`table-mats` / `skin-system` / `meta-state` / `beads-shell` / `cloud-sync` / `ui-golden`）全绿
- [ ] `pnpm run verify` 全量门禁通过

## 4. 视觉 / 金样本 / 框架镜像
- [ ] `ui-golden` 13/13 零漂移（本单零视觉修改，未重抓金样本）
- [ ] `pnpm run framework:sync:check` 通过（未改动 `packages/framework/src/**`）

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1330` 完成状态与实测摘要（并解锁 `P3-C2` / `P3-B1`）
- [ ] `pnpm run kb:sync -- --task=WXG-T-1330` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
