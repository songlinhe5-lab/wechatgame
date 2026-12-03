# Checklist: TODO-FLOW-06 首关 15 秒零文字 3 步软引导

> 关联：`production/specs/beads-flow-06-onboarding/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1153`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（未修改 `L00001.json`、`settings-content.ts`、`palette.ts`、`ui-golden-scenes.ts`、`wxg-t-298-ui-golden.json`、`games/beads/package.json` 及未追踪 `.meta`）
- [ ] 导出类型、函数签名、常量（`OnboardingStep`、`ONBOARDING_AUTONOMOUS_GROUPS`、`ONBOARDING_AUTONOMOUS_BEADS`、`resolveOnboardingGuide`、`isAutonomousOnboardingComplete`、`resetOnboarding`）与 `spec.md §3` 完全一致
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`packages/framework/src/core/**` 与 `games/beads/src/**` 无 `cc`/DOM/`wx`/`window`/`document` 越界依赖
- [ ] L4/L5：未使用 `Math.random()`；`buildRenderModel()` / `play-page.ts` 只读快照、不持有游戏状态
- [ ] 性能与数据驱动：`resolveOnboardingGuide` 与 `projectPlayShard` 热路径零堆分配；色值仅复用 `palette.hintBlue`；周期仅复用 `HINT_PULSE_MS`（600ms，≤3Hz）；0 新增教学文字气泡

## 3. 测试覆盖与自动化门禁
- [ ] `tests/onboarding.test.ts` 覆盖 `L00001` 3 步全闭环、起点优选、非锁死自由度、`3 组 + 6 颗` 退场阈值、BD-32 杀进程、`save = null` 零拦断、`resetOnboarding()`、0 文字与 `reduceMotion` 静态退化、空盘/全 void 边界
- [ ] `tests/snapshot-shards.test.ts` 同构 / 纯度 / 写出面全绿（`projectPlayShard` 签名保持单行且行末 `{`，`onboardingStep` 直接写回）
- [ ] `tests/ui-golden.test.ts` 13/13 逐字节零漂移
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks`、`ctx:check` 通过
- [ ] `pnpm --filter @wxgame/beads exec vitest run` 全量通过（无新增失败或跳过）
- [ ] `pnpm run verify` 全量门禁完成核对（若有仓内既有无关 FAIL，须核对并确认非本单引入）

## 4. 视觉 / 金样本 / 框架镜像
- [ ] 未改动 `packages/framework/src/**`（`framework:sync:check` 绿）
- [ ] 未改动任何 UI 金样本夹具（`ui-golden.test.ts` 零漂移）

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1153` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1153` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
