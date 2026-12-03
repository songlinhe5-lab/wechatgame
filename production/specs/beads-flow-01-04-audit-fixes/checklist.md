# Checklist: Track A（FLOW-01~04）独立回溯盲审统一修复

> 关联：`production/specs/beads-flow-01-04-audit-fixes/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1154`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（未改写 `contracts/*.ts` 正文、`palette.ts`、`systems-index.md`、`ui-golden-scenes.ts`、`wxg-t-298-ui-golden.json`、`games/beads/package.json`、未追踪 `.meta` 及 `production/specs/beads-flow-06-onboarding/`）
  - ⚠ 缺口披露：`games/beads/tests/effects-dispatch.test.ts` 不在 §4 白名单，但 §6 Scenario 5 要求「批量落子第 0 帧零震动」直接推翻其 K-106 旧断言 ⇒ 已做最小修改（断言改负向 + 推进至触底帧），属 §4 遗漏而非越界。
- [x] `ADR-0042` 已落盘且 `packages/framework/contracts.lock.json` 已通过 `--freeze --approve-rfc=ADR-0042` 重锁（违例 2 → 0）
- [x] `spec.md §3` 全部 6×P0 + 11×P1 修法均已按契约落码

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`，`games/*/src` 无 `import 'cc'`（`check:arch` OK）
- [x] L4/L5：未使用 `Math.random()`；`buildRenderModel()` / `play-page.ts` / `bead-render.ts` 只读快照、不持有状态
- [x] Focus Dim 不进 `tintFx(base)` 键空间（图集唯一键数 ≤ `色数 × 2`）且删除热路径 `mixWith` 分配；`tintBlitOpts.alpha` 严格复位无跨格串味（`flow-audit-regressions.test.ts` S1 腿锁定）

## 3. 测试覆盖与自动化门禁
- [x] `spec.md §6` Scenario 1–10 全部覆盖且通过（含真实 `AudioScheduler` 五声音阶瀑布、取回零误音/零第 0 帧双震、槽位 `-1`/邻槽错藏、`UiScopeTree` 双臂层序、Sprint 清飞行池、相机退单指/屏外视口/弹窗优先级/点击格居中）——`flow-audit-regressions.test.ts` 24/24 + framework `ADR-0042` 段 5+3 + `flight-fx`/`board-camera`/`effects-dispatch` 口径修正腿
- [x] `node tools/scripts/check-core-contracts.mjs` 退出码 `0`（违例 2 → 0，116 冻结符号 / ADR-0042）
- [x] `pnpm run typecheck` 通过（beads 与 framework 各自 `npx tsc --noEmit` 均 0 错）
- [x] `pnpm run check:arch` 通过（仅既有 L1 编辑器产物 WARN）；`check:es5spread` = 既有基线 2 红（`difficulty.ts:222` / `meta-widgets.ts:178`，非本单引入）
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks`、`ctx:check` 通过
- [x] `pnpm --filter @wxgame/framework exec vitest run` 与 `pnpm --filter @wxgame/beads exec vitest run` 全绿（framework 699/0；beads 2055 passed / 7 skipped / 0 failed；`ui-golden.test.ts` 13/13 逐字节零漂移，夹具未动）
- [x] `pnpm run verify` 全量核验：23 PASS / 1 SKIP / 2 FAIL —— FAIL 均为既有基线（`check:es5spread` 2 处、`check:assets` 4 孤儿 `ui_menu_arrow_*`），SKIP `check:size` 既有未覆盖项；无本单新增红

## 4. 框架镜像同步
- [x] `pnpm run framework:sync` 已执行且 `pnpm run framework:sync:check` 与 `pnpm run cocos:check` 全绿（beads framework 128 + game 158、breakout 128 + 16 一致；cocos:check 检查 1 跳过 1 失败 0）

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] 独立盲审（2026-12-03，目标提交 `0baed7cb`）结论：**`PASS`**（`0 P0 / 0 P1 / 1 P2` 非阻断观察项；`effects-dispatch.test.ts` 白名单缺口透明披露备案放行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1154`（及 `WXG-T-1146~1149` 盲审收口状态）
- [x] `pnpm run kb:sync -- --task=WXG-T-1154` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
