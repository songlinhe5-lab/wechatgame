# Tasks: TODO-FLOW-06 首关 15 秒零文字 3 步软引导

> 关联 Spec：`production/specs/beads-flow-06-onboarding/spec.md` ｜ Task ID：`WXG-T-1153`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-flow-06-onboarding/`：
1. 完整阅读 `production/specs/beads-flow-06-onboarding/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-051/K-053/K-144/K-152` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、色值进 palette、禁止 Math.random()）；不得触碰 `§5 Out of Scope`（严禁改 `L00001.json`、`settings-content.ts`、`palette.ts`、`ui-golden-scenes.ts`、`wxg-t-298-ui-golden.json`、`games/beads/package.json` 及未追踪 `.meta`）；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values`、`pnpm --filter @wxgame/beads exec vitest run` 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 纯函数 3 步软引导解析器与自主退场判据
  - [x] SubTask 1.1: 实现 `resolveOnboardingGuide` 与 `isAutonomousOnboardingComplete`
    - **目标文件**：`games/beads/src/systems/onboarding.ts`
    - **具体改法**：按 `spec.md §3` 导出 `OnboardingStep`、`ONBOARDING_AUTONOMOUS_GROUPS = 3`、`ONBOARDING_AUTONOMOUS_BEADS = 6`、`OnboardingGuideResult`、`OnboardingGuideInput`、`resolveOnboardingGuide`、`isAutonomousOnboardingComplete`；采用静态复用 `Int16Array(32)` 确保热路径零堆分配；Step 0 优先选「取回后可露盘内他色直填洞」且尽量适配托盘空槽数的小块错位珠，大盘回落行主序首个闭环起点；Step 1 指向最前空槽；Step 2 覆盖盘内已有洞找同色错位珠及已选珠找切比雪夫最近同色洞。
    - **验证命令**：`pnpm --filter @wxgame/beads exec tsc --noEmit`
    > 执行备注（Trae 2026-12-03）：`MISPLACED_COLOR_COUNTS = new Int16Array(32)` 模块级复用；
    > 判定优先级 2b→2a→1→0→兜底→retire 逐字实现；tsc 绿。

- [x] Task 2: 快照分片扩展与 `BeadsGame` 软引导激活 / 退场门闭环
  - [x] SubTask 2.1: 快照契约与分片清单新增 `onboardingStep`
    - **目标文件**：`games/beads/src/game/state.ts`、`games/beads/src/game/snapshot-shards.ts`
    - **具体改法**：`BeadsSnapshot` 与 `createPlayShard()` 新增 `onboardingStep: OnboardingStep`（初值 `-1`）；`PLAY_SHARD_FIELDS` 紧邻 `'onboarding'` 注册 `'onboardingStep'`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts`
    > 执行备注：`BeadsSnapshot.onboardingStep: OnboardingStep` + `createPlayShard` 初值 `-1`；
    > `PLAY_SHARD_FIELDS` 紧邻 `'onboarding'` 注册；snapshot-shards 静态守卫绿。
  - [x] SubTask 2.2: 接入 `snapshot-projection.ts` 首关引导投影（兼顾载体④与 2C 优先级）
    - **目标文件**：`games/beads/src/game/beads-game/snapshot-projection.ts`
    - **具体改法**：`SnapshotSource` 新增 `readonly onboardingLevelEligible: boolean;`；`projectPlayShard` 保持单行签名且行末 `{`，使用模块级复用 scratch 调用 `resolveOnboardingGuide` 后直接在函数体内写入 `s.onboardingStep` / `s.hintRow` / `s.hintCol` / `s.guideSlot`；激活门同时校验 `src.onboardingEnabled && src.onboardingLevelEligible && src.mode === 'normal' && src.machine.current === 'playing' && !src.onboardDone`；保留既有 `trayFullRejected` 与 `directFillHint` 覆写优先级。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts tests/snapshot-projection.test.ts tests/smart-cadence.test.ts`
    > 执行备注：模块级 `_onboardingOut` scratch；四字段在 `projectPlayShard` 体内直写；
    > 载体④/2C 覆写链顺序未动；snapshot-projection + smart-cadence 全绿。
  - [x] SubTask 2.3: 接线直填回调与 `BeadsGame` 状态机 / 退场门 / `resetOnboarding()`
    - **目标文件**：`games/beads/src/game/beads-game/board-tap-router.ts`、`games/beads/src/game/beads-game.ts`
    - **具体改法**：`BoardTapRouterHost` 新增 `onDirectFillCompleted(placedCount: number): void` 并在 `tryDirectFill` 成功且守恒核验后回调；`BeadsGame` 将 `ONBOARDING_ENABLED` 恢复为 `true`，接线 `onboardingLevelEligible`（`levelIndex === 0 && levels[0]?.id === 1`），移除 `_placeSelected` 内首次单珠置 `onboarded` 旧腿，改为「首次盘内直填」或「自主落子累计 ≥ 3 组且 ≥ 6 颗」或「普通模式过关 `_persistProgress` 兜底」时写 `onboarded: true`；实现公开 `resetOnboarding(): void`；保持 `save = null` 时 `_onboardDone = true`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec tsc --noEmit`
    > 执行备注：`onDirectFillCompleted` 挂在守恒核验之后；`_placeSelected` 旧「首颗即写」腿
    > 移除、改双门计数（`_setupLevel` 复位）；`_persistProgress` 以 `...(cond ? {onboarded:true} : {})`
    > 并入同一次 patch（结算帧零额外 save()）；tsc 绿。

- [x] Task 3: `play-page.ts` 零文字 3 步脉冲示意环与 `ux-spec.md` 回写
  - [x] SubTask 3.1: 在 `play-page.ts` 补齐有珠格 / 空格 / 托盘空槽零文字视觉引导
    - **目标文件**：`games/beads/src/view/play-page.ts`
    - **具体改法**：新增局部函数 `drawOnboardingTapRipple`（仅用 `palette.hintBlue` 与 `HINT_PULSE_MS`，`reduceMotion` 退化为静态环，禁止 `builder.text`）；空格（`step === 2`）、有珠（`hintRow/hintCol`）、托盘空槽（`!dashed && guideSlot`）挂入渲染；`!snap.onboarding` 时零新增图元。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/play-page.test.ts tests/ui-golden.test.ts`
    > 执行备注：三挂点全部 `snap.onboarding` 门控；ui-golden 13 帧逐字节不变、play-page 绿。
  - [x] SubTask 3.2: 按 K-053 回写 `ux-spec.md` §1 / §6.1 / §6.3（严禁修改任何 `##` / `###` 标题）
    - **目标文件**：`games/beads/design/ux/ux-spec.md`
    - **具体改法**：更新 §1（循环依赖已由 `TODO-FLOW-06` 解除）、§6.1（3 步软引导 + 退场门）、§6.3（首关 `levelIndex===0 && id===1` + `save!==null` + `resetOnboarding()` 预留）；旧表述用删除线留档；不修改任何标题锚点。
    - **验证命令**：`node tools/scripts/ctx-check.mjs`
    > 执行备注：§1 循环依赖段、§6.1 时间轴两行 + 永不重现条、§6.3 首玩行均已删除线留档 + 新裁定；
    > 标题零改动；验证命令按交接包说明改用 `node tools/scripts/check-context-budget.mjs`（ctx-check.mjs 不存在）→ OK。

- [x] Task 4: 新增单测、迁移受影响测试并执行全量门禁
  - [x] SubTask 4.1: 新建 `tests/onboarding.test.ts` 覆盖 `spec.md §6` 全 8 条场景
    - **目标文件**：`games/beads/tests/onboarding.test.ts`
    - **具体改法**：验证 `L00001` 真实首关 3 步全闭环、算法小块优先与大块回落、非锁死操作与 `3 组 + 6 颗` 精确边界、BD-32 杀进程回归、`save = null` / 非首关 / 冲刺模式零激活、`resetOnboarding()`、0 文字气泡与 `reduceMotion` 静态渲染、空盘/全 void/满槽边界。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/onboarding.test.ts`
    > 执行备注：24 例全绿（8 场景 × 多腿）；渲染断言用同构快照开/关 diff（K-051）；
    > 边界断言按系统规则写（K-152）；另含热路径零分配源码守卫与 out 复写引用守卫。
  - [x] SubTask 4.2: 迁移既有 4 份受影响测试并跑全量门禁
    - **目标文件**：`games/beads/tests/onboarded.test.ts`、`games/beads/tests/feedback-vfx.test.ts`、`games/beads/tests/in-level-snapshot.test.ts`、`games/beads/tests/save-identity-boot.test.ts`
    - **具体改法**：按新启用口径更新 `onboarded.test.ts` 与 `feedback-vfx.test.ts` 中带「恢复后改回」注释的 `ONBOARDING_ENABLED=false` 屏蔽腿（使用 `id: 1` 首关触发引导并测新退场门）；在 `in-level-snapshot.test.ts` 与 `save-identity-boot.test.ts` 中调整「首次写 `onboarded`」基线到实际触发条件或预置已引导（不削弱后续零增量写档守护）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run check:frozen-values && pnpm run verify`
    > 执行备注：onboarded 第 4 腿改为双门边界负例 + 正例（5 颗不落盘 / 6 颗落盘）；feedback-vfx
    > 两屏蔽腿改写为「非首关守卫」+ 新增首关激活正例 + D1 腿按留注复原 α 断言；
    > in-level-snapshot 基线消耗 4 颗达门；save-identity-boot 预置 `onboarded: true`。
    > 全量：2031 passed / 0 failed / 7 skipped；typecheck OK；check:arch OK；es5spread 仅既有 2 红；
    > frozen-values OK；framework:sync --check OK；cocos:check OK；ctx:check OK；
    > verify-all 除既有 3 红（es5spread/assets/contracts）外无新增 FAIL。

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 2
- Task 4 depends on Task 1, Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
