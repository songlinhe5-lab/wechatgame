# Tasks: Focus Dim 退役（抬起不再压暗邻珠）

> 关联 Spec：`production/specs/beads-focus-dim-retire/spec.md` ｜ Task ID：`WXG-T-1176` ｜ Base：`684390a2`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-focus-dim-retire/`：
1. 完整阅读 `production/specs/beads-focus-dim-retire/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 K-110 / K-117 / K-046 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、色值进 palette、禁止 Math.random()）；不得触碰 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [ ] Task 1: 退役门先行（TDD 红证据 = 变异自证）
  - [ ] SubTask 1.1: flow-audit S1 两例改判「全帧零 dim」
    - **目标文件**：`games/beads/tests/flow-audit-regressions.test.ts`
    - **具体改法**：S1 describe 标题改「Focus Dim 退役：选中/斜坡/reduceMotion 全帧零 dim、零图集扩张（WXG-T-1176）」。例 1：满档帧断言反转为**所有** blit `fx.dim`/`fx.dimStop`/`alpha` 均 `undefined`（删 `dimmed > 0` 与中段 `0 < dim < MIX` 腿，中段帧改断言同样零 dim）；保留 base 色集不随斜坡变化、唯一键 ≤ 3×2+2 两条。例 2：reduceMotion 首帧改断言零 dim（删 `dimmed > 0`）；「无选中 ⇒ 全帧无 dim 无 alpha」腿逐字保留。`FOCUS_DIM_MIX` import 若不再消费则移除。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-audit-regressions.test.ts` ⇒ **S1 必红**（旧实现仍在乘暗），红输出记入 checklist §6 作变异自证；其余场景须绿。
  - [ ] SubTask 1.2: ux03 S1 断言反转
    - **目标文件**：`games/beads/tests/ux03-render-baseline.test.ts`
    - **具体改法**：仅 S1 describe（≈L234–289）：②③ 改「C1 全部 blit 零 `dim`/`dimStop`/`alpha`」（删 `dimmed.length > 0` 与 `dimmed < 全部` 腿）；① rect/blit 总数零漂移、④ base 色集 ⊆ C0、⑤ C0 零 alpha/dim 三条保留。C3 飞行例：`flight` 标记断言保留，末腿 `c3.some(非飞行且带 dim)` 反转为 `c3.every(b => b.fx?.dim === undefined)`。标题同步改判。⛔ S4/S5/S6 逐字不动。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ux03-render-baseline.test.ts` ⇒ **S1 必红**、S4/S5/S6 须绿，红输出记入 checklist。

- [ ] Task 2: 源头断流（转绿）
  - [ ] SubTask 2.1: play-page dimMix 恒 0
    - **目标文件**：`games/beads/src/view/play-page.ts`
    - **具体改法**：现 L977 `const dimMix = dimOn ? FOCUS_DIM_MIX * (snap.reduceMotion ? 1 : snap.focusDimProgress) : 0;` ⇒ `const dimMix = 0;`，注释「[WXG-T-1176] Focus Dim 退役（用户裁定 A）：抬起不再压暗邻珠，防大面积明暗闪烁；dim 基建休眠保留，恢复 = 还原本行旧表达式」。import 列表删 `FOCUS_DIM_MIX`（先 grep 确认本文件无其他消费点）。L967–972 桥注释补一句退役注记；`dimOn`/`focusInk`/三处 `dimMix` 赋值表达式/飞行 `dimMix = 0` 逐字不动。
    - **验证命令**：`pnpm run typecheck && pnpm --filter @wxgame/beads exec vitest run tests/flow-audit-regressions.test.ts tests/ux03-render-baseline.test.ts tests/selection-anchor.test.ts tests/idle-hint.test.ts` ⇒ 全绿（selection-anchor/idle-hint 零改动恒绿 = 状态斜坡与环门未伤）。
  - [ ] SubTask 2.2: motion.ts 退役注记
    - **目标文件**：`games/beads/src/config/tuning/motion.ts`
    - **具体改法**：仅 `FOCUS_DIM_MIX`（L605）上方注释追加「WXG-T-1176 起消费退役（play-page 恒 0），值保留作休眠基建真源」；`FOCUS_DIM_MS` 注释与两个值⛔不动。
    - **验证命令**：`pnpm run check:frozen-values && pnpm run typecheck`

- [ ] Task 3: 文档对齐（先改文档口径，代码已在 Task 2 落地，此处为划线留痕）
  - [ ] SubTask 3.1: ux-spec 措辞划线 + CHANGELOG 追加
    - **目标文件**：`games/beads/design/ux/ux-spec.md`、`games/beads/design/ux/CHANGELOG-ux-spec.md`
    - **具体改法**：ux-spec 过关演出条目（≈L398）「选区 / 状态环 / Focus Dim 于进相当帧清零」中 `Focus Dim` 按仓内惯例划线并注「[WXG-T-1176 退役：选中不再压暗，清零对象仅剩选区/状态环]」；头注版本号按现行惯例递增。CHANGELOG-ux-spec.md 按既有条目格式追加一条：用户裁定 A 原文、退役范围（仅消费断流，基建休眠）、Base Commit。⛔ 不改其他条目。
    - **验证命令**：`pnpm run check:links && pnpm run ctx:check`

- [ ] Task 4: 镜像同步与全量自验
  - [ ] SubTask 4.1: framework:sync 重写镜像
    - **目标文件**：`games/beads/cocos/assets/scripts/game/view/play-page.ts`、`games/beads/cocos/assets/scripts/game/config/tuning/motion.ts`（仅 sync 产物）
    - **具体改法**：`pnpm run framework:sync`（⛔ 手改镜像）；确认重写面仅上述两件（breakout 侧应零变）。
    - **验证命令**：`pnpm run framework:sync:check`
  - [ ] SubTask 4.2: 休眠基建恒绿 + 全量门禁
    - **目标文件**：无（只跑验证）
    - **具体改法**：确认 `blit-carrier-reuse.test.ts`、`canvas2d-renderer-tint.test.ts` 零改动恒绿；默认帧金样/封箱零漂移（若红 ⇒ 停下回报，⛔ 重抓）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/blit-carrier-reuse.test.ts && pnpm --filter @wxgame/framework exec vitest run tests/adapters/canvas2d-renderer-tint.test.ts && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1（先红后绿，红证据 = 变异自证）
- Task 3 depends on Task 2；Task 4 depends on Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
> 格式示例：
> - [ ] `T-Fix-01` **[P0]** `<file>:<line>` — <问题描述>
>   - **目标文件**：`<file>`
>   - **修改要求**：<具体修复要求>
>   - **验证命令**：`<command>`