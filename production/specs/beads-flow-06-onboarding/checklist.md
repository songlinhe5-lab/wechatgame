# Checklist: TODO-FLOW-06 首关 15 秒零文字 3 步软引导

> 关联：`production/specs/beads-flow-06-onboarding/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1153`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（未修改 `L00001.json`、`settings-content.ts`、`palette.ts`、`ui-golden-scenes.ts`、`wxg-t-298-ui-golden.json`、`games/beads/package.json` 及未追踪 `.meta`）
  > 执行核验（2026-12-03 Trae）：`git status` 仅白名单 12 件 + 新增 onboarding.ts/.test.ts + sync 镜像产物；无越界。
- [x] 导出类型、函数签名、常量（`OnboardingStep`、`ONBOARDING_AUTONOMOUS_GROUPS`、`ONBOARDING_AUTONOMOUS_BEADS`、`resolveOnboardingGuide`、`isAutonomousOnboardingComplete`、`resetOnboarding`）与 `spec.md §3` 完全一致
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（无新冻结常量、`save-schema.ts` 未动、无设置弹窗行、无音频事件）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`（镜像 sync 仅写 `.ts`，`.meta` 由编辑器域）
- [x] L2/L3：`packages/framework/src/core/**` 与 `games/beads/src/**` 无 `cc`/DOM/`wx`/`window`/`document` 越界依赖（check:arch OK）
- [x] L4/L5：未使用 `Math.random()`；`buildRenderModel()` / `play-page.ts` 只读快照、不持有游戏状态
- [x] 性能与数据驱动：`resolveOnboardingGuide` 与 `projectPlayShard` 热路径零堆分配（模块级 `Int16Array(32)` + `_onboardingOut` scratch，测试含源码级守卫）；色值仅复用 `palette.hintBlue`；周期仅复用 `HINT_PULSE_MS`（600ms，≤3Hz）；0 新增教学文字气泡（渲染 diff 断言 text 数相等）

## 3. 测试覆盖与自动化门禁
- [x] `tests/onboarding.test.ts` 覆盖 `L00001` 3 步全闭环、起点优选、非锁死自由度、`3 组 + 6 颗` 退场阈值、BD-32 杀进程、`save = null` 零拦断、`resetOnboarding()`、0 文字与 `reduceMotion` 静态退化、空盘/全 void 边界（24 例全绿）
- [x] `tests/snapshot-shards.test.ts` 同构 / 纯度 / 写出面全绿（`projectPlayShard` 签名保持单行且行末 `{`，`onboardingStep` 直接写回）
- [x] `tests/ui-golden.test.ts` 13/13 逐字节零漂移（夹具未改未重抓）
- [x] `pnpm run typecheck` 通过（`cd games/beads && npx tsc --noEmit` 亦零错）
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过（es5spread 仅既有 2 红：difficulty.ts:222 / meta-widgets.ts:178，非本单）
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks`、`ctx:check` 通过（ctx 门实际脚本 = `check-context-budget.mjs`；links = `check-ide-links.mjs`）
- [x] `pnpm --filter @wxgame/beads exec vitest run` 全量通过（无新增失败或跳过）
  > 2031 passed / 0 failed / 7 skipped（基线 2006 + 新增 25；skipped 数与基线一致）。
- [x] `pnpm run verify` 全量门禁完成核对（若有仓内既有无关 FAIL，须核对并确认非本单引入）
  > verify-all：PASS 22 / SKIP 1（check:size 既有）/ FAIL 3 = 既有红（es5spread 2 处、assets 4 孤儿 ui_menu_arrow_*、contracts audio.ts/render.ts），无新增；首轮 selftest:fast 偶发超时红，复跑两轮均绿。

## 4. 视觉 / 金样本 / 框架镜像
- [x] 未改动 `packages/framework/src/**`（`framework:sync:check` 绿；镜像已同步 7 写入 + 1 新增）
- [x] 未改动任何 UI 金样本夹具（`ui-golden.test.ts` 零漂移）

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1153` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1153` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
