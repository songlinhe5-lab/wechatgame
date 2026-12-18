# Checklist: Beads Phase 3 Craft Stamps & Daily Prep (`P3-C3`)

> 关联：`production/specs/beads-phase3-stamps-and-daily-prep/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1333`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（零触碰 `src/view/**`、`src/ui/**`、`beads-shell.ts`、`systems-index.md §3`）
- [x] 未在 `games/beads/src/` 下新建任何 `.ts` 文件（避免 `.ts.meta` 债）
- [x] `CRAFT_STAMPS` 严格 16 枚（4 册 × 4 枚；逐条明细实测合计 525 豆，用户 2026-12-18 裁定以逐条明细为准，spec 汇总 515 为笔误）；`DAILY_PREP_TASK_POOL` 零付费/广告类任务
- [x] `META_SAVE_VERSION` 保持 `3` 不变，9 个新字段在 `normalizeBeadsMeta` 对老档兼容降级
- [x] `buildStampsViewData` / `buildDailyPrepViewData` 严格匹配 `P3-C1` 冻结接口
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`，`games/*/src` 无 `import 'cc'`
- [x] L4/L5：未使用 `Math.random()`（确定性 `fnv1a32`）；`AnalyticsFeature` 复用 `iaaParams` 无空值上报

## 3. 测试覆盖与自动化门禁
- [x] `tests/stamps-and-daily-prep.test.ts` 真实断言 `spec.md §6` 正常、边界、异常与 CRDT 云合并场景（未削弱既有断言）
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] 定向 `vitest`（`stamps-and-daily-prep` / `meta-state` / `cloud-sync` / `beads-shell` / `ui-golden`）全绿
- [x] `pnpm run test` 全仓全绿 & `pnpm run verify` 实质通过（framework 798/798、beads 3014 passed / 7 skipped、根工具 45/45；`verify` 26 PASS / 1 FAIL —— 仅 `check:assets` 报 8 项 P3-A3 四款珠面掩码孤儿，待 P3-C4 注册，非本包触碰；其余含 test / ui-golden 13/13 全绿）

## 4. 视觉 / 金样本 / 框架镜像
- [x] `ui-golden` 13/13 零漂移（纯逻辑与存档批零视觉变动）
- [x] `pnpm run framework:sync` 与 `pnpm run framework:sync:check` 通过（无 `.meta` 改动）

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1333` 完成状态与实测摘要（并解锁 `P3-C4`）
- [ ] `pnpm run kb:sync -- --task=WXG-T-1333` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
